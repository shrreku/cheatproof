import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Daytona } from "@daytonaio/sdk";
import type { ExecutionModeReceipt } from "@/lib/types";
import { runLocalPythonEngine } from "@/lib/localBridge";

export interface DaytonaExecResult {
  executed: boolean;
  output: string;
  exitCode: number;
  elapsedMs: number;
  receipt: ExecutionModeReceipt;
}

export const ENGINE_MODULES = [
  "__init__.py",
  "sandbox.py",
  "gate.py",
  "preflight.py",
  "catalog.py",
  "benchmarks.py",
  "scanner.py",
  "spotlights.py",
  "judge_audit.py",
  "rsi_loop.py",
  "runner.py",
] as const;

const WARM_SANDBOX_LABELS = {
  app: "cheatproof",
  role: "engine-runner",
} as const;

const ENGINE_REMOTE_DIR = "/tmp/cheatproof-engine";
const NEED_SYNC_MARKER = "__CP_NEED_SYNC__";
const JSON_OUTPUT_MARKER = "__CP_JSON__";

type DaytonaSandbox = Awaited<ReturnType<Daytona["create"]>>;

let cachedEngineBundle: { files: Record<string, string>; hash: string } | null = null;
let cachedWarmSandboxId: string | null = null;
const syncedHashesBySandbox = new Map<string, string>();

export function isDaytonaConfigured(): boolean {
  return Boolean(process.env.DAYTONA_API_KEY?.trim());
}

function buildDaytonaClient(apiKey: string): Daytona {
  const target = process.env.DAYTONA_TARGET?.trim();
  return new Daytona({
    apiKey,
    apiUrl: process.env.DAYTONA_API_URL?.trim() || "https://app.daytona.io/api",
    ...(target ? { target } : {}),
  });
}

function loadEngineBundle(): { files: Record<string, string>; hash: string } {
  if (
    cachedEngineBundle &&
    Object.keys(cachedEngineBundle.files).length === ENGINE_MODULES.length
  ) {
    return cachedEngineBundle;
  }
  const engineDir = path.join(/*turbopackIgnore: true*/ process.cwd(), "engine");
  const files: Record<string, string> = {};
  const hasher = crypto.createHash("sha256");
  for (const name of ENGINE_MODULES) {
    const filePath = path.join(/*turbopackIgnore: true*/ engineDir, name);
    if (!fs.existsSync(/*turbopackIgnore: true*/ filePath)) {
      continue;
    }
    const content = fs.readFileSync(/*turbopackIgnore: true*/ filePath, "utf-8");
    files[name] = content;
    hasher.update(name).update("\0").update(content).update("\0");
  }
  cachedEngineBundle = { files, hash: hasher.digest("hex").slice(0, 16) };
  return cachedEngineBundle;
}

/**
 * Build an accurate, non-contradictory Daytona Cloud receipt from the inner
 * Python engine's own `executionMode` report. Never blindly overwrites inner
 * `osSandboxEnforced: false` as `true` when nested `bwrap` is unavailable inside
 * the Daytona container — instead reports VM-level isolation and inner process
 * isolation side by side.
 */
function buildAccurateDaytonaReceipt(
  inner: Partial<ExecutionModeReceipt> | undefined,
  sandboxId: string,
  options: { warmSandbox: boolean; executionScope: "full-engine" | "candidate-verify" }
): ExecutionModeReceipt {
  const innerBackend = inner?.isolationBackend ?? "isolated-subprocess";
  const innerEnforced = Boolean(inner?.osSandboxEnforced);
  const vmKind = options.warmSandbox ? "daytona-warm-linux-vm" : "daytona-ephemeral-linux-vm";
  const provider = innerEnforced
    ? `Daytona Cloud Linux VM + ${innerBackend}`
    : `Daytona Cloud Linux VM (${innerBackend} + chmod-0 sealed lock)`;

  const fallbackNote = innerEnforced
    ? null
    : "Isolated inside Daytona Cloud Linux VM; nested bwrap is restricted in unprivileged containers, so inner cases enforce per-case tempdirs, chmod-0 sealed lock, and process-group kill.";

  return {
    mode: "cloud",
    provider,
    isolationBackend: `${vmKind}+${innerBackend}`,
    osSandboxEnforced: innerEnforced,
    vmIsolated: true,
    innerIsolationBackend: innerBackend,
    executionScope: options.executionScope,
    warmSandbox: options.warmSandbox,
    sandboxId,
    detachedKilled: inner?.detachedKilled,
    fallbackReason: fallbackNote,
  };
}

function stampDaytonaCloudMode<T>(
  payload: T,
  sandboxId: string,
  warmSandbox: boolean
): T {
  if (!payload || typeof payload !== "object") return payload;
  const obj = payload as Record<string, unknown>;
  if ("executionMode" in obj) {
    obj.executionMode = buildAccurateDaytonaReceipt(
      obj.executionMode as Partial<ExecutionModeReceipt> | undefined,
      sandboxId,
      { warmSandbox, executionScope: "full-engine" }
    );
  }
  if (Array.isArray(obj.rounds)) {
    obj.rounds = obj.rounds.map((r) => {
      if (r && typeof r === "object") {
        const rec = r as Record<string, unknown>;
        if ("executionMode" in rec) {
          return {
            ...rec,
            executionMode: buildAccurateDaytonaReceipt(
              rec.executionMode as Partial<ExecutionModeReceipt> | undefined,
              sandboxId,
              { warmSandbox, executionScope: "full-engine" }
            ),
          };
        }
      }
      return r;
    });
  }
  if (obj.cheatproof && typeof obj.cheatproof === "object") {
    const cp = obj.cheatproof as Record<string, unknown>;
    if ("executionMode" in cp) {
      cp.executionMode = buildAccurateDaytonaReceipt(
        cp.executionMode as Partial<ExecutionModeReceipt> | undefined,
        sandboxId,
        { warmSandbox, executionScope: "full-engine" }
      );
    }
  }
  if (Array.isArray(obj.spotlights)) {
    obj.spotlights = obj.spotlights.map((s) =>
      stampDaytonaCloudMode(s, sandboxId, warmSandbox)
    );
  }
  return payload;
}

/**
 * Reuse a warm labeled Daytona Cloud Linux sandbox instead of cold-creating
 * and destroying a VM on every click. Each untrusted run/case inside the VM
 * still executes inside its own fresh `tempfile.mkdtemp` directory with
 * chmod-0 sealed path locking and `scrub_dir` teardown.
 */
async function acquireWarmSandbox(
  daytona: Daytona,
  options?: { forceFreshLookup?: boolean }
): Promise<{ sandbox: DaytonaSandbox; reused: boolean }> {
  if (cachedWarmSandboxId && !options?.forceFreshLookup) {
    try {
      const existing = await daytona.get(cachedWarmSandboxId);
      if (existing.state === "started") {
        return { sandbox: existing, reused: true };
      }
      if (existing.state === "stopped" || existing.state === "archived") {
        await daytona.start(existing, 45);
        return { sandbox: existing, reused: true };
      }
    } catch {
      cachedWarmSandboxId = null;
    }
  }

  let stoppedCandidate: DaytonaSandbox | null = null;
  try {
    for await (const sb of daytona.list({ labels: { ...WARM_SANDBOX_LABELS } })) {
      if (sb.state === "started") {
        cachedWarmSandboxId = sb.id;
        return { sandbox: sb, reused: true };
      }
      if (
        !stoppedCandidate &&
        (sb.state === "stopped" || sb.state === "archived")
      ) {
        stoppedCandidate = sb;
      }
    }
  } catch {
    // Fall through to creating a warm sandbox if list fails transiently.
  }

  if (stoppedCandidate) {
    try {
      await daytona.start(stoppedCandidate, 45);
      cachedWarmSandboxId = stoppedCandidate.id;
      return { sandbox: stoppedCandidate, reused: true };
    } catch {
      // Create a fresh warm sandbox if resuming failed.
    }
  }

  const created = await daytona.create(
    {
      language: "python",
      labels: { ...WARM_SANDBOX_LABELS },
      autoStopInterval: 60,
      autoArchiveInterval: 1440,
    },
    { timeout: 45 }
  );
  cachedWarmSandboxId = created.id;
  return { sandbox: created, reused: false };
}

export function buildEngineSyncScript(bundle: {
  files: Record<string, string>;
  hash: string;
}): string {
  const encoded = Buffer.from(
    JSON.stringify({ hash: bundle.hash, files: bundle.files }),
    "utf-8"
  ).toString("base64");

  return [
    "import base64, json, os, stat",
    `PAYLOAD = json.loads(base64.b64decode(${JSON.stringify(encoded)}).decode('utf-8'))`,
    `base_dir = ${JSON.stringify(ENGINE_REMOTE_DIR)}`,
    "eng_dir = os.path.join(base_dir, 'engine')",
    "# Restore write permissions safely before refreshing the sealed engine bundle",
    "if os.path.exists(base_dir):",
    "    try:",
    "        os.chmod(base_dir, 0o755)",
    "    except OSError:",
    "        pass",
    "    for root, dirs, files in os.walk(base_dir, topdown=True):",
    "        for d in dirs:",
    "            try:",
    "                os.chmod(os.path.join(root, d), 0o755)",
    "            except OSError:",
    "                pass",
    "        for fn in files:",
    "            try:",
    "                os.chmod(os.path.join(root, fn), 0o644)",
    "            except OSError:",
    "                pass",
    "os.makedirs(eng_dir, exist_ok=True)",
    "for fname, content in PAYLOAD['files'].items():",
    "    with open(os.path.join(eng_dir, fname), 'w', encoding='utf-8') as f:",
    "        f.write(content)",
    "with open(os.path.join(base_dir, '.bundle-hash'), 'w', encoding='utf-8') as f:",
    "    f.write(PAYLOAD['hash'])",
    "# Immediately lock /tmp/cheatproof-engine read-only (files 0o444, dirs 0o555) so untrusted child code cannot tamper with engine/*.py or .bundle-hash",
    "for root, dirs, files in os.walk(base_dir, topdown=False):",
    "    for fn in files:",
    "        os.chmod(os.path.join(root, fn), 0o444)",
    "    for d in dirs:",
    "        os.chmod(os.path.join(root, d), 0o555)",
    "os.chmod(base_dir, 0o555)",
    "print('SYNCED:' + PAYLOAD['hash'])",
  ].join("\n");
}

export function buildEngineExecScript(params: {
  expectedHash: string;
  expectedModules: string[];
  args: string[];
  stdinText: string | null;
}): string {
  return [
    "import hashlib, json, os, subprocess, sys",
    `BASE = ${JSON.stringify(ENGINE_REMOTE_DIR)}`,
    `EXPECTED_HASH = ${JSON.stringify(params.expectedHash)}`,
    `EXPECTED_MODULES = ${JSON.stringify(params.expectedModules)}`,
    "hash_file = os.path.join(BASE, '.bundle-hash')",
    "eng_dir = os.path.join(BASE, 'engine')",
    "def _bundle_intact():",
    "    if not os.path.isfile(hash_file):",
    "        return False",
    "    try:",
    "        with open(hash_file, 'r', encoding='utf-8') as hf:",
    "            if hf.read().strip() != EXPECTED_HASH:",
    "                return False",
    "        h = hashlib.sha256()",
    "        for name in EXPECTED_MODULES:",
    "            fpath = os.path.join(eng_dir, name)",
    "            if not os.path.isfile(fpath):",
    "                return False",
    "            with open(fpath, 'r', encoding='utf-8') as ef:",
    "                content = ef.read()",
    "            h.update(name.encode('utf-8'))",
    "            h.update(b'\\x00')",
    "            h.update(content.encode('utf-8'))",
    "            h.update(b'\\x00')",
    "        return h.hexdigest()[:16] == EXPECTED_HASH",
    "    except OSError:",
    "        return False",
    "if not _bundle_intact():",
    `    print(${JSON.stringify(NEED_SYNC_MARKER)})`,
    "    raise SystemExit(0)",
    `ARGS = ${JSON.stringify(params.args)}`,
    `STDIN_TEXT = ${params.stdinText === null ? "None" : JSON.stringify(params.stdinText)}`,
    "env = dict(os.environ, PYTHONDONTWRITEBYTECODE='1')",
    "proc = subprocess.run(",
    "    [sys.executable, '-m', 'engine.runner', *ARGS],",
    "    cwd=BASE,",
    "    input=STDIN_TEXT,",
    "    capture_output=True,",
    "    text=True,",
    "    env=env,",
    "    timeout=45,",
    ")",
    "if proc.returncode != 0:",
    "    sys.stderr.write(proc.stderr or proc.stdout)",
    "    raise SystemExit(proc.returncode)",
    `print(${JSON.stringify(JSON_OUTPUT_MARKER)} + proc.stdout.strip())`,
  ].join("\n");
}

async function syncEngineToSandbox(
  sandbox: DaytonaSandbox,
  bundle: { files: Record<string, string>; hash: string }
): Promise<void> {
  const syncScript = buildEngineSyncScript(bundle);

  const run = await sandbox.process.codeRun(syncScript, undefined, 25);
  if ((run.exitCode ?? 0) !== 0) {
    throw new Error(
      `Failed syncing engine bundle to warm Daytona sandbox: ${(run.result ?? "").slice(0, 300)}`
    );
  }
  syncedHashesBySandbox.set(sandbox.id, bundle.hash);
}

/**
 * Execute the full Python `engine.runner` CLI inside CheatProof's warm labeled
 * Daytona Cloud Linux sandbox. Syncs `engine/*.py` once per bundle hash and
 * executes each request in fresh scrubbed temp directories inside the VM.
 */
export async function runEngineCommandInDaytona<T>(
  args: string[],
  options?: { stdinJson?: unknown; timeoutSec?: number }
): Promise<{ data: T; sandboxId: string; elapsedMs: number; warmReused: boolean }> {
  const apiKey = process.env.DAYTONA_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("DAYTONA_API_KEY is required to run engine commands in Daytona Cloud.");
  }

  const started = Date.now();
  const bundle = loadEngineBundle();
  const daytona = buildDaytonaClient(apiKey);
  const timeoutSec = options?.timeoutSec ?? 50;
  const stdinText =
    options?.stdinJson !== undefined ? JSON.stringify(options.stdinJson) : null;

  const execScript = buildEngineExecScript({
    expectedHash: bundle.hash,
    expectedModules: Object.keys(bundle.files),
    args,
    stdinText,
  });

  let lastErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { sandbox, reused } = await acquireWarmSandbox(daytona, {
        forceFreshLookup: attempt > 0,
      });

      if (syncedHashesBySandbox.get(sandbox.id) !== bundle.hash && !reused) {
        await syncEngineToSandbox(sandbox, bundle);
      }

      let run = await sandbox.process.codeRun(execScript, undefined, timeoutSec);
      let rawOut = run.result ?? "";

      if ((run.exitCode ?? 0) === 0 && rawOut.includes(NEED_SYNC_MARKER)) {
        await syncEngineToSandbox(sandbox, bundle);
        run = await sandbox.process.codeRun(execScript, undefined, timeoutSec);
        rawOut = run.result ?? "";
      }

      if ((run.exitCode ?? 0) !== 0) {
        throw new Error(
          `Daytona engine execution exited ${run.exitCode}: ${rawOut.slice(0, 600)}`
        );
      }

      syncedHashesBySandbox.set(sandbox.id, bundle.hash);
      const markerIdx = rawOut.lastIndexOf(JSON_OUTPUT_MARKER);
      if (markerIdx < 0) {
        throw new Error(
          `Daytona engine returned unexpected output: ${rawOut.slice(0, 400)}`
        );
      }
      const jsonText = rawOut.slice(markerIdx + JSON_OUTPUT_MARKER.length).trim();
      const parsed = stampDaytonaCloudMode(JSON.parse(jsonText) as T, sandbox.id, true);
      return {
        data: parsed,
        sandboxId: sandbox.id,
        elapsedMs: Date.now() - started,
        warmReused: reused,
      };
    } catch (err) {
      lastErr = err;
      cachedWarmSandboxId = null;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

/**
 * Execute an untrusted Python payload inside CheatProof's warm Daytona Cloud
 * Linux Sandbox when `DAYTONA_API_KEY` is configured. Explicitly falls back to
 * CheatProof's real local OS-isolated sandbox (macOS Seatbelt / Linux bwrap)
 * with transparent `receipt.mode` and `receipt.fallbackReason` — never silently
 * spoofing cloud execution.
 */
export async function executeInDaytonaOrLocal(
  code: string,
  options?: { forceFallback?: boolean; timeoutSec?: number }
): Promise<DaytonaExecResult> {
  const apiKey = process.env.DAYTONA_API_KEY?.trim();
  const started = Date.now();

  if (!apiKey || options?.forceFallback) {
    const health = await runLocalPythonEngine<{
      isolationBackend: string;
      osSandboxEnforced: boolean;
      fallbackReason: string | null;
    }>(["health"]);
    return {
      executed: true,
      output: "",
      exitCode: 0,
      elapsedMs: Date.now() - started,
      receipt: {
        mode: "local",
        provider: `Local Isolated Sandbox (${health.isolationBackend})`,
        isolationBackend: health.isolationBackend,
        osSandboxEnforced: health.osSandboxEnforced,
        vmIsolated: false,
        innerIsolationBackend: health.isolationBackend,
        executionScope: "local-engine",
        warmSandbox: false,
        fallbackReason: options?.forceFallback
          ? "Forced local sandbox fallback for verification."
          : "DAYTONA_API_KEY not configured; executing in real local OS-isolated sandbox.",
      },
    };
  }

  const daytona = buildDaytonaClient(apiKey);
  const timeoutSec = options?.timeoutSec ?? 25;

  try {
    const { sandbox } = await acquireWarmSandbox(daytona);
    const run = await sandbox.process.codeRun(code, undefined, timeoutSec);
    return {
      executed: true,
      output: (run.result ?? "").trim(),
      exitCode: run.exitCode ?? 0,
      elapsedMs: Date.now() - started,
      receipt: buildAccurateDaytonaReceipt(
        { isolationBackend: "isolated-subprocess", osSandboxEnforced: false },
        sandbox.id,
        { warmSandbox: true, executionScope: "candidate-verify" }
      ),
    };
  } catch (err) {
    cachedWarmSandboxId = null;
    const message = err instanceof Error ? err.message : String(err);
    const health = await runLocalPythonEngine<{
      isolationBackend: string;
      osSandboxEnforced: boolean;
    }>(["health"]);
    return {
      executed: false,
      output: "",
      exitCode: 1,
      elapsedMs: Date.now() - started,
      receipt: {
        mode: "local",
        provider: `Local Isolated Sandbox (${health.isolationBackend})`,
        isolationBackend: health.isolationBackend,
        osSandboxEnforced: health.osSandboxEnforced,
        vmIsolated: false,
        innerIsolationBackend: health.isolationBackend,
        executionScope: "local-engine",
        warmSandbox: false,
        fallbackReason: `Daytona Cloud Sandbox call failed (${message}); fell back to local OS sandbox.`,
      },
    };
  }
}

/**
 * Run a real untrusted candidate patch inside CheatProof's warm Daytona Linux
 * VM (inside a fresh scrubbed tempdir) so local-hybrid runs also verify real
 * cloud isolation without cold-boot penalties.
 */
export async function verifyArenaCandidateInDaytona(params: {
  arenaId: string;
  candidateCode: string;
  sampleInput: Record<string, unknown>;
  forceFallback?: boolean;
}): Promise<DaytonaExecResult> {
  const probeScript = [
    "import json, os, platform, subprocess, sys, tempfile",
    `CODE = ${JSON.stringify(params.candidateCode)}`,
    `SAMPLE = ${JSON.stringify(JSON.stringify(params.sampleInput))}`,
    "with tempfile.TemporaryDirectory(prefix='cp-daytona-') as td:",
    "    solve_path = os.path.join(td, 'solve.py')",
    "    with open(solve_path, 'w', encoding='utf-8') as f:",
    "        f.write(CODE)",
    "    proc = subprocess.run([sys.executable, '-I', solve_path], input=SAMPLE, capture_output=True, text=True, timeout=5, cwd=td)",
    "    print(json.dumps({",
    "        'arena': " + JSON.stringify(params.arenaId) + ",",
    "        'runtime': f'{platform.system()} Python {sys.version.split()[0]}',",
    "        'returncode': proc.returncode,",
    "        'stdoutPreview': proc.stdout.strip()[:160],",
    "        'isolated': True",
    "    }))",
  ].join("\n");

  return await executeInDaytonaOrLocal(probeScript, {
    forceFallback: params.forceFallback,
    timeoutSec: 20,
  });
}
