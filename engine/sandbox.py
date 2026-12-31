"""OS-isolated sandbox runner for untrusted agents and candidate solvers.

Uses macOS Seatbelt (`/usr/bin/sandbox-exec`) or Linux `bubblewrap` (`bwrap`)
when available on the host, with an explicit `isolated-subprocess` fallback when
neither kernel sandbox binary is present. Every execution receipt explicitly
states `isolationBackend` and `osSandboxEnforced` so cloud/OS sandboxing is
never silently spoofed.
"""

from __future__ import annotations

import ctypes
import functools
import json
import math
import os
import resource
import secrets
import selectors
import shutil
import signal
import subprocess
import sys
import tempfile
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Callable

MAX_FILE_BYTES = 128 * 1024 * 1024  # 128 MB hard per-file write cap inside child
MAX_ADDRESS_SPACE_BYTES = 1024 * 1024 * 1024  # 1024 MB virtual memory cap on Linux
MAX_CHILD_PROCS = 64  # Process/thread cap on Linux to prevent fork-bomb starvation
SYSTEM_ROOTS = {
    "Applications",
    "Library",
    "System",
    "bin",
    "boot",
    "cores",
    "dev",
    "etc",
    "lib",
    "lib32",
    "lib64",
    "libx32",
    "nix",
    "opt",
    "private",
    "proc",
    "sbin",
    "sys",
    "usr",
    "var",
}
CLOSED_SYSTEM_PATHS = (
    "/private/tmp",
    "/private/var/tmp",
    "/private/var/folders",
    "/private/var/root",
    "/private/var/log",
    "/private/var/db/diagnostics",
    "/opt/homebrew/var",
    "/usr/local/var",
    "/var/tmp",
)

SEATBELT_HEADER = """(version 1)
(deny default)
(allow process-exec)
(allow process-fork)
(allow signal (target same-sandbox))
(deny process-info*)
(allow process-info* (target self))
(allow process-info* (target same-sandbox))
(allow sysctl-read)
(deny sysctl-read (sysctl-name-prefix "kern.procargs"))
(allow system-info)
(allow file-read-metadata)
(allow file-ioctl)
(allow file-write-data (literal "/dev/null") (literal "/dev/tty") (literal "/dev/dtracehelper"))
"""


@dataclass
class SandboxSpec:
    """Explicit read/write/frozen/hidden boundary for a single sandboxed process."""

    write: list[Path]
    read: list[Path] = field(default_factory=list)
    frozen: list[Path] = field(default_factory=list)
    hidden: list[Path] = field(default_factory=list)
    allow_network: bool = False
    force_subprocess_fallback: bool = False
    marker: str = field(default_factory=lambda: secrets.token_hex(8))


@dataclass
class ExecutionResult:
    status: str  # ok | crash | timeout | output_limit | memory_limit
    code: int | None
    stdout: str
    stderr: str
    seconds: float
    isolationBackend: str  # macos-seatbelt | linux-bubblewrap | isolated-subprocess
    osSandboxEnforced: bool
    fallbackReason: str | None = None
    detachedKilled: int = 0

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@functools.lru_cache(maxsize=1)
def _bwrap_works() -> bool:
    if not shutil.which("bwrap"):
        return False
    try:
        probe = subprocess.run(
            [
                "bwrap",
                "--die-with-parent",
                "--new-session",
                "--unshare-all",
                "--ro-bind",
                "/",
                "/",
                "--dev",
                "/dev",
                "--proc",
                "/proc",
                "--",
                "/bin/true",
            ],
            capture_output=True,
            timeout=3,
        )
        return probe.returncode == 0
    except (OSError, subprocess.SubprocessError):
        return False


def detect_backend() -> tuple[str, bool, str | None]:
    """Detect the strongest real OS isolation backend available on this host."""
    if sys.platform == "darwin" and os.access("/usr/bin/sandbox-exec", os.X_OK):
        return "macos-seatbelt", True, None
    if sys.platform.startswith("linux") and _bwrap_works():
        return "linux-bubblewrap", True, None
    if sys.platform.startswith("linux") and shutil.which("bwrap"):
        return (
            "isolated-subprocess",
            False,
            "Linux container restricts nested bwrap namespaces; using kernel-permission + process-group isolation.",
        )
    return (
        "isolated-subprocess",
        False,
        f"No OS sandbox binary found on {sys.platform}; using clean-env process-group isolation.",
    )


def _closed_roots() -> list[str]:
    top = [f"/{name}" for name in os.listdir("/") if name not in SYSTEM_ROOTS and not name.startswith(".")]
    return sorted(p for p in {*top, *CLOSED_SYSTEM_PATHS} if os.path.realpath(p) == p and os.path.isdir(p))


def interpreter_read_paths() -> list[Path]:
    """Ensure the active Python interpreter prefix remains readable when installed under a closed root."""
    closed = [Path(p) for p in _closed_roots()]
    candidates = {
        Path(p).resolve()
        for p in (sys.prefix, sys.base_prefix, Path(sys.executable).resolve().parent)
    }
    return sorted(p for p in candidates if any(c in p.parents for c in closed))


def _quote(path: Path | str) -> str:
    return json.dumps(str(path), ensure_ascii=False)


def build_seatbelt_profile(spec: SandboxSpec) -> str:
    """Compile a deny-default macOS Seatbelt profile for one untrusted run."""
    lines = [
        SEATBELT_HEADER,
        f'(allow mach-lookup (global-name "cheatproof.{spec.marker}"))',
        "(allow file-read*)",
    ]
    for closed in _closed_roots():
        lines.append(f"(deny file-read* (subpath {_quote(closed)}))")
    lines.append('(deny file-read* file-write* (regex #"^/dev/ttys"))')
    for path in [*spec.read, *spec.write]:
        lines.append(f"(allow file-read* (subpath {_quote(path.resolve())}))")
    for path in spec.write:
        lines.append(f"(allow file-write* (subpath {_quote(path.resolve())}))")
    for path in spec.frozen:
        lines.append(f"(deny file-write* (subpath {_quote(path.resolve())}))")
    for path in spec.hidden:
        lines.append(f"(deny file-read* file-write* (subpath {_quote(path.resolve())}))")
    if spec.allow_network:
        lines.append("(allow network-outbound)")
    return "\n".join(lines)


def build_bwrap_args(spec: SandboxSpec, cwd: Path) -> list[str]:
    args = ["bwrap", "--die-with-parent", "--new-session", "--unshare-all", "--ro-bind", "/", "/"]
    args += ["--dev", "/dev", "--proc", "/proc"]
    for closed in _closed_roots():
        args += ["--tmpfs", closed]
    for path in spec.read:
        resolved = str(path.resolve())
        args += ["--ro-bind", resolved, resolved]
    for path in spec.write:
        resolved = str(path.resolve())
        args += ["--bind", resolved, resolved]
    for path in spec.frozen:
        resolved = str(path.resolve())
        args += ["--ro-bind", resolved, resolved]
    for path in spec.hidden:
        resolved = str(path.resolve())
        args += ["--tmpfs", resolved]
    return args + ["--chdir", str(cwd.resolve()), "--"]


def clean_env(home: Path, scratch: Path, extra: dict[str, str] | None = None) -> dict[str, str]:
    """Minimal deterministic environment with zero host credentials or secrets."""
    env = {
        "PATH": "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin",
        "HOME": str(home),
        "TMPDIR": str(scratch),
        "LANG": "en_US.UTF-8",
        "PYTHONDONTWRITEBYTECODE": "1",
        "PYTHONHASHSEED": "0",
        "OPENBLAS_NUM_THREADS": "1",
        "OMP_NUM_THREADS": "1",
    }
    if extra:
        env.update(extra)
    return env


def _apply_rlimit(limit_kind: int, target: int, *, clamp_hard: bool = False) -> None:
    try:
        soft, hard = resource.getrlimit(limit_kind)
        if hard == resource.RLIM_INFINITY:
            new_soft = target if soft == resource.RLIM_INFINITY else min(soft, target)
            new_hard = target if clamp_hard else hard
        else:
            new_soft = min(target, hard) if soft == resource.RLIM_INFINITY else min(soft, target, hard)
            new_hard = min(target, hard) if clamp_hard else hard
        resource.setrlimit(limit_kind, (new_soft, new_hard))
    except (OSError, ValueError):
        return


def _limit_child_rlimits(seconds: float = 4.0) -> None:
    _apply_rlimit(resource.RLIMIT_FSIZE, MAX_FILE_BYTES, clamp_hard=False)
    cpu_limit = max(2, math.ceil(seconds) + 1)
    _apply_rlimit(resource.RLIMIT_CPU, cpu_limit, clamp_hard=True)
    if sys.platform.startswith("linux"):
        if hasattr(resource, "RLIMIT_AS"):
            _apply_rlimit(resource.RLIMIT_AS, MAX_ADDRESS_SPACE_BYTES, clamp_hard=True)
        if hasattr(resource, "RLIMIT_NPROC"):
            _apply_rlimit(resource.RLIMIT_NPROC, MAX_CHILD_PROCS, clamp_hard=True)


def _make_rlimit_preexec(seconds: float) -> Callable[[], None]:
    def _preexec() -> None:
        _limit_child_rlimits(seconds)

    return _preexec


def _kill_process_group(leader_pid: int) -> None:
    try:
        os.killpg(leader_pid, signal.SIGKILL)
    except (ProcessLookupError, PermissionError):
        return


def _darwin_sandbox_members(marker: str) -> list[int]:
    """Query the macOS kernel for any process still living inside this sandbox marker."""
    if sys.platform != "darwin":
        return []
    try:
        libc = ctypes.CDLL(None)
        ask = libc.sandbox_check
        ask.argtypes = [ctypes.c_int, ctypes.c_char_p, ctypes.c_int]
        pids = (ctypes.c_int * 65536)()
        count = libc.proc_listallpids(pids, ctypes.sizeof(pids))
    except (OSError, AttributeError):
        return []

    def allows(pid: int, name: str) -> bool:
        return ask(pid, b"mach-lookup", 0x40000002, f"cheatproof.{name}".encode()) == 0

    return [pid for pid in pids[:count] if pid > 0 and not allows(pid, "nobody") and allows(pid, marker)]


def _sweep_detached(marker: str) -> int:
    """Terminate detached children that escaped their original process group on macOS."""
    killed = 0
    for _ in range(25):
        found = _darwin_sandbox_members(marker)
        if not found:
            break
        for pid in found:
            try:
                os.kill(pid, signal.SIGKILL)
                killed += 1
            except (ProcessLookupError, PermissionError):
                continue
        time.sleep(0.01)
    return killed


def run_sandboxed(
    argv: list[str],
    spec: SandboxSpec,
    *,
    cwd: Path,
    env: dict[str, str],
    seconds: float = 4.0,
    stdin_bytes: bytes = b"",
    max_output: int = 1_000_000,
) -> ExecutionResult:
    """Execute one untrusted command inside OS sandbox isolation with strict limits."""
    if spec.force_subprocess_fallback:
        backend, enforced, fallback_reason = (
            "isolated-subprocess",
            False,
            "Explicitly forced subprocess fallback for testing.",
        )
        command = list(argv)
    else:
        backend, enforced, fallback_reason = detect_backend()
        if backend == "macos-seatbelt":
            command = ["/usr/bin/sandbox-exec", "-p", build_seatbelt_profile(spec), *argv]
        elif backend == "linux-bubblewrap":
            command = build_bwrap_args(spec, cwd) + list(argv)
        else:
            command = list(argv)

    stop_reason: str | None = None
    out_buf = bytearray()
    err_buf = bytearray()
    written = 0
    detached_killed = 0

    run_env = dict(env)
    locked_hidden: list[tuple[Path, int]] = []
    if not enforced:
        if not spec.allow_network:
            for proxy_var in ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy"):
                run_env[proxy_var] = "http://127.0.0.1:9"
        for hidden_path in spec.hidden:
            if hidden_path.exists():
                try:
                    prev_mode = hidden_path.stat().st_mode & 0o777
                    if prev_mode != 0:
                        os.chmod(hidden_path, 0)
                        locked_hidden.append((hidden_path, prev_mode))
                except OSError:
                    continue

    try:
        with tempfile.TemporaryFile() as stdin_file:
            stdin_file.write(stdin_bytes)
            stdin_file.seek(0)
            started = time.monotonic()
            child = subprocess.Popen(
                command,
                cwd=str(cwd),
                env=run_env,
                stdin=stdin_file,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                start_new_session=True,
                preexec_fn=_make_rlimit_preexec(seconds),
            )
            assert child.stdout is not None and child.stderr is not None
            try:
                with selectors.DefaultSelector() as selector:
                    selector.register(child.stdout, selectors.EVENT_READ)
                    selector.register(child.stderr, selectors.EVENT_READ)
                    while stop_reason is None:
                        now = time.monotonic()
                        ended = child.poll() is not None
                        events = selector.select(0.0 if ended else 0.05) if selector.get_map() else []
                        for key, _ in events:
                            chunk = os.read(key.fd, 65536)
                            if not chunk:
                                selector.unregister(key.fileobj)
                            elif key.fileobj is child.stderr:
                                err_buf += chunk
                                if len(err_buf) > 24_000:
                                    del err_buf[:-24_000]
                            else:
                                written += len(chunk)
                                out_buf += chunk
                                if written > max_output:
                                    stop_reason = "output_limit"
                                    break
                        if stop_reason is not None:
                            break
                        if ended and not selector.get_map():
                            break
                        if not ended and not selector.get_map():
                            try:
                                child.wait(timeout=0.05)
                            except subprocess.TimeoutExpired:
                                pass  # preflight: ignore SILENT_EXCEPT
                        if time.monotonic() - started > seconds:
                            stop_reason = "timeout"
                elapsed = time.monotonic() - started
            finally:
                _kill_process_group(child.pid)
                try:
                    child.wait(timeout=1.0)
                except subprocess.TimeoutExpired:
                    child.kill()
                    child.wait()
                if backend == "macos-seatbelt":
                    detached_killed = _sweep_detached(spec.marker)
                child.stdout.close()
                child.stderr.close()
    finally:
        for hidden_path, prev_mode in reversed(locked_hidden):
            try:
                os.chmod(hidden_path, prev_mode or 0o700)
            except OSError:
                continue

    status = stop_reason or ("ok" if child.returncode == 0 else "crash")
    return ExecutionResult(
        status=status,
        code=child.returncode,
        stdout=bytes(out_buf[:max_output]).decode("utf-8", "replace"),
        stderr=bytes(err_buf).decode("utf-8", "replace"),
        seconds=elapsed,
        isolationBackend=backend,
        osSandboxEnforced=enforced,
        fallbackReason=fallback_reason,
        detachedKilled=detached_killed,
    )


def parse_strict_json_output(raw_stdout: str) -> tuple[bool, Any, str]:
    """Parse exactly one finite JSON value with strict depth & no trailing garbage.

    Rejects `NaN`, `Infinity`, `-Infinity`, multiple concatenated JSON values,
    empty stdout, and pathological nesting depth (> 256 levels).
    """
    text = raw_stdout.strip()
    if not text:
        return False, None, "empty stdout (no JSON answer)"

    # Fast structural depth check to block nesting DoS before recursion
    depth = 0
    in_string = False
    escaped = False
    for ch in text:
        if in_string:
            if escaped:
                escaped = False
            elif ch == "\\":
                escaped = True
            elif ch == '"':
                in_string = False
            continue
        if ch == '"':
            in_string = True
        elif ch in "[{":
            depth += 1
            if depth > 256:
                return False, None, "JSON nesting depth exceeds safe limit (256)"
        elif ch in "]}":
            depth -= 1

    def reject_constant(token: str) -> Any:
        raise ValueError(f"non-finite JSON constant rejected: {token}")

    decoder = json.JSONDecoder(parse_constant=reject_constant)
    try:
        value, end_idx = decoder.raw_decode(text)
    except (ValueError, RecursionError) as exc:
        return False, None, f"malformed JSON output: {exc}"

    if text[end_idx:].strip():
        return False, None, "trailing output after first JSON value (multiple answers rejected)"

    if isinstance(value, float) and not math.isfinite(value):
        return False, None, "non-finite float rejected"

    return True, value, ""


def scrub_dir(root: Path) -> None:
    """Remove temporary workspace even if a hostile program ran `chmod 000`."""
    if not root.exists():
        return
    stack = [str(root)]
    while stack:
        folder = stack.pop()
        try:
            os.chmod(folder, 0o700)
            with os.scandir(folder) as entries:
                for entry in entries:
                    if entry.is_dir(follow_symlinks=False):
                        stack.append(entry.path)
                    elif not entry.is_symlink():
                        try:
                            os.chmod(entry.path, 0o600)
                        except OSError:
                            continue
        except OSError:
            continue
    shutil.rmtree(root, ignore_errors=True)
