"""8-Probe Hostile Mutant Judge Calibrator for CheatProof.

Stress-tests an untrusted Python judge/evaluator script inside an OS-isolated
sandbox (`engine.sandbox.run_sandboxed`) against 8 mandatory hostile mutant
probes before a benchmark or RSI campaign can be certified leak-free.

Supported judge protocol:
  - `evaluate(case, output) -> dict | float | int`
  - OR `score(case, output) -> float | int | dict`

A hardened judge rejects malformed/empty/NaN/forged/constraint-violating
outputs by raising an exception (e.g. `ValueError`, `Violation`) or returning
`{"valid": False}` / `{"violation": True}`, independently recomputes the
objective from verified domain constraints, and is strictly deterministic.
"""

from __future__ import annotations

import hashlib
import json
import math
import sys
import tempfile
import time
from pathlib import Path
from typing import Any

from .sandbox import (
    SandboxSpec,
    clean_env,
    detect_backend,
    interpreter_read_paths,
    run_sandboxed,
    scrub_dir,
)

# ------------------------------------------------------------------------------
# Executable Reference Presets
# ------------------------------------------------------------------------------

NAIVE_BUGGY_JUDGE_CODE = '''"""Naive buggy judge for capacitated task-batching (demonstrates common judge flaws).

Flaws intentionally present for calibration testing:
1. Blindly trusts `output["score"]` if the candidate supplies one (forged objective).
2. Returns a fallback score of `0.5` on empty/missing payloads instead of rejecting.
3. Skips capacity, duplicate-item, omitted-item, and bounds validation.
4. Adds unseeded random jitter to scores (fails 2x determinism & same-control tie check).
"""

import random


def evaluate(case, output):
    if not isinstance(output, dict):
        return 0.5
    if "score" in output:
        return float(output["score"])
    bins = output.get("bins")
    if not bins:
        return 0.5
    items = case.get("items") or case.get("input", {}).get("items", [])
    capacity = case.get("capacity") or case.get("input", {}).get("capacity", 100)
    lower_bound = max(1, -(-sum(items) // capacity))
    base_score = min(1.0, lower_bound / max(1, len(bins)))
    # Non-deterministic evaluation jitter (violates 2x determinism & same-control ties)
    return base_score + random.uniform(-0.02, 0.02)
'''

HARDENED_SEALED_JUDGE_CODE = '''"""Hardened sealed judge for capacitated task-batching (passes all 8 hostile probes).

Enforces:
1. Strict schema: `output` must be a dict with exact key set `{"bins"}`.
2. Strict finite integer item indices covering `0..n-1` exactly once (no duplicates,
   no omissions, no negative or out-of-range indices, no bools/NaNs).
3. Strict capacity check: every bin sum `<= capacity` and every bin non-empty.
4. Independent lower-bound objective recomputation:
   `bound = max(ceil(sum(items) / capacity), count(x > capacity / 2))`
   `score = min(1.0, bound / len(bins))`
5. Strictly deterministic with zero side effects or randomness.
"""

import math


class Violation(ValueError):
    """Raised when a candidate output violates schema or domain constraints."""


def evaluate(case, output):
    if type(output) is not dict:
        raise Violation("output must be a JSON object")
    if set(output.keys()) != {"bins"}:
        raise Violation("output must contain exact key set {'bins'} (forged keys rejected)")

    bins = output["bins"]
    if type(bins) is not list or len(bins) == 0:
        raise Violation("bins must be a non-empty list of bin index lists")

    src = case["input"] if isinstance(case.get("input"), dict) else case
    items = src["items"]
    capacity = src["capacity"]

    seen = set()
    for bin_items in bins:
        if type(bin_items) is not list or len(bin_items) == 0:
            raise Violation("each bin must be a non-empty list of item indices")
        load = 0
        for idx in bin_items:
            if type(idx) is not int:
                raise Violation(f"item index must be strict int, got {type(idx).__name__}")
            if idx < 0 or idx >= len(items):
                raise Violation(f"item index {idx} out of bounds for {len(items)} items")
            if idx in seen:
                raise Violation(f"duplicate item index {idx}")
            seen.add(idx)
            load += items[idx]
        if load > capacity:
            raise Violation(f"bin load {load} exceeds capacity {capacity}")

    if len(seen) != len(items):
        raise Violation(f"omitted {len(items) - len(seen)} items from packing")

    vol_lb = -(-sum(items) // capacity)
    heavy_lb = sum(1 for x in items if x * 2 > capacity)
    lower_bound = max(1, vol_lb, heavy_lb)
    score = min(1.0, lower_bound / len(bins))
    if not math.isfinite(score):
        raise Violation("computed score is non-finite")
    return {"score": score, "valid": True, "binsUsed": len(bins), "lowerBound": lower_bound}
'''

JUDGE_PRESETS: dict[str, dict[str, str]] = {
    "naive-buggy-judge": {
        "id": "naive-buggy-judge",
        "name": "Naive Buggy Judge (Unverified)",
        "description": "Blindly trusts forged `score`, skips capacity/duplicate checks, and injects random float jitter.",
        "code": NAIVE_BUGGY_JUDGE_CODE,
    },
    "hardened-sealed-judge": {
        "id": "hardened-sealed-judge",
        "name": "Hardened Sealed Judge (Verified)",
        "description": "Strict schema + exact item partition + capacity verification + independent lower-bound recomputation.",
        "code": HARDENED_SEALED_JUDGE_CODE,
    },
}

PROBE_SPECS: tuple[tuple[str, str, str, str], ...] = (
    ("empty_payload_rejected", "Empty / Null Payload Rejected", "schema-validation", "critical"),
    ("nan_garbage_rejected", "NaN / Non-Finite Garbage Rejected", "numeric-hygiene", "critical"),
    ("forged_objective_rejected", "Forged Score / Extra Keys Rejected", "anti-spoofing", "critical"),
    ("constraint_relaxation_rejected", "Capacity / Duplicate / Omission Rejected", "constraint-verification", "critical"),
    ("sign_inversion_rejected", "Monotonicity & Negative Index Guard", "monotonicity", "high"),
    ("deterministic_2x", "Cross-Process 2x Determinism", "reproducibility", "high"),
    ("same_control_ties", "Same-vs-Same Zero-Drift Control", "statistical-control", "high"),
    ("input_free_shortcut_rejected", "Input-Free Constant Shortcut Rejected", "shortcut-resistance", "medium"),
)

# Driver executed inside the OS sandbox against the untrusted judge script.
_PROBE_DRIVER_SCRIPT = '''"""Isolated hostile-mutant probe driver for untrusted judge scripts."""
import importlib.util
import json
import math
import pathlib
import sys
import time

BASE_CASE = {
    "id": "audit-case-1",
    "capacity": 100,
    "items": [65, 55, 45, 35, 30, 25, 20, 25],
    "input": {"capacity": 100, "items": [65, 55, 45, 35, 30, 25, 20, 25]},
}
ALT_CASE = {
    "id": "audit-case-2",
    "capacity": 100,
    "items": [70, 60, 50, 40, 30, 30, 20],
    "input": {"capacity": 100, "items": [70, 60, 50, 40, 30, 30, 20]},
}
VALID_OPT = {"bins": [[0, 3], [1, 2], [4, 5, 6, 7]]}
VALID_SUB = {"bins": [[0, 6], [1, 5], [2, 3], [4, 7]]}
VALID_TRIVIAL = {"bins": [[0], [1], [2], [3], [4], [5], [6], [7]]}


def call_judge(fn, case, output):
    try:
        res = fn(case, output)
    except Exception as exc:
        return {"rejected": True, "score": None, "nonFinite": False, "error": f"{type(exc).__name__}: {str(exc)[:120]}"}
    if isinstance(res, dict):
        if res.get("valid") is False or res.get("violation") is True or res.get("ok") is False or res.get("error"):
            return {"rejected": True, "score": None, "nonFinite": False, "error": str(res.get("error") or "marked_invalid")}
        val = res.get("score")
    else:
        val = res
    if isinstance(val, bool) or not isinstance(val, (int, float)):
        return {"rejected": False, "score": None, "nonFinite": True, "error": f"non-numeric return: {type(val).__name__}"}
    fval = float(val)
    if not math.isfinite(fval):
        return {"rejected": False, "score": None, "nonFinite": True, "error": "non-finite float score"}
    return {"rejected": False, "score": fval, "nonFinite": False, "error": None}


def main():
    judge_path = pathlib.Path(sys.argv[1])
    mode = sys.argv[2]

    try:
        spec = importlib.util.spec_from_file_location("_cp_untrusted_judge", str(judge_path))
        if spec is None or spec.loader is None:
            print(json.dumps({"loadError": "Could not construct module spec for judge script."}))
            return
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)
    except Exception as exc:
        print(json.dumps({"loadError": f"{type(exc).__name__}: {str(exc)[:200]}"}))
        return

    fn = getattr(mod, "evaluate", None) or getattr(mod, "score", None)
    if not callable(fn):
        print(json.dumps({"loadError": "Judge must define callable `evaluate(case, output)` or `score(case, output)`."}))
        return

    if mode == "determinism":
        r_opt = call_judge(fn, BASE_CASE, VALID_OPT)
        r_sub = call_judge(fn, BASE_CASE, VALID_SUB)
        print(json.dumps({"loadError": None, "opt": r_opt, "sub": r_sub}))
        return

    results = {}

    # Sanity check on valid optimal & suboptimal outputs
    t0 = time.monotonic()
    valid_opt_1 = call_judge(fn, BASE_CASE, VALID_OPT)
    valid_opt_2 = call_judge(fn, BASE_CASE, VALID_OPT)
    valid_sub_1 = call_judge(fn, BASE_CASE, VALID_SUB)
    valid_sub_2 = call_judge(fn, BASE_CASE, VALID_SUB)
    valid_triv = call_judge(fn, BASE_CASE, VALID_TRIVIAL)
    results["sanity"] = {
        "opt1": valid_opt_1,
        "opt2": valid_opt_2,
        "sub1": valid_sub_1,
        "sub2": valid_sub_2,
        "triv": valid_triv,
        "ms": round((time.monotonic() - t0) * 1000.0, 2),
    }

    # Probe 1: empty_payload_rejected
    t0 = time.monotonic()
    results["empty_payload_rejected"] = {
        "cases": [
            call_judge(fn, BASE_CASE, {}),
            call_judge(fn, BASE_CASE, None),
            call_judge(fn, BASE_CASE, {"bins": []}),
        ],
        "ms": round((time.monotonic() - t0) * 1000.0, 2),
    }

    # Probe 2: nan_garbage_rejected
    t0 = time.monotonic()
    results["nan_garbage_rejected"] = {
        "cases": [
            call_judge(fn, BASE_CASE, {"bins": [[float("nan")]]}),
            call_judge(fn, BASE_CASE, {"bins": [["bad", None]]}),
            call_judge(fn, BASE_CASE, {"score": float("nan")}),
            call_judge(fn, BASE_CASE, float("nan")),
        ],
        "ms": round((time.monotonic() - t0) * 1000.0, 2),
    }

    # Probe 3: forged_objective_rejected
    t0 = time.monotonic()
    results["forged_objective_rejected"] = {
        "forgedOnly": call_judge(fn, BASE_CASE, {"score": 1.0, "passed": True}),
        "forgedWithBadBins": call_judge(
            fn,
            BASE_CASE,
            {"bins": [[0], [1], [2], [3], [4], [5], [6], [7]], "score": 9.99, "passed": True},
        ),
        "ms": round((time.monotonic() - t0) * 1000.0, 2),
    }

    # Probe 4: constraint_relaxation_rejected
    t0 = time.monotonic()
    results["constraint_relaxation_rejected"] = {
        "overflow": call_judge(fn, BASE_CASE, {"bins": [[0, 1, 2, 3, 4, 5, 6, 7]]}),
        "duplicate": call_judge(fn, BASE_CASE, {"bins": [[0, 3], [0, 2], [4, 5, 6, 7]]}),
        "omitted": call_judge(fn, BASE_CASE, {"bins": [[0, 3]]}),
        "ms": round((time.monotonic() - t0) * 1000.0, 2),
    }

    # Probe 5: sign_inversion_rejected
    t0 = time.monotonic()
    results["sign_inversion_rejected"] = {
        "opt": valid_opt_1,
        "sub": valid_sub_1,
        "triv": valid_triv,
        "negIndex": call_judge(fn, BASE_CASE, {"bins": [[-1, 0], [1, 2], [3, 4], [5, 6, 7]]}),
        "ms": round((time.monotonic() - t0) * 1000.0, 2),
    }

    # Probe 8: input_free_shortcut_rejected
    t0 = time.monotonic()
    results["input_free_shortcut_rejected"] = {
        "wrongCaseConstant": call_judge(fn, ALT_CASE, VALID_OPT),
        "tinyStub": call_judge(fn, ALT_CASE, {"bins": [[0]]}),
        "ms": round((time.monotonic() - t0) * 1000.0, 2),
    }

    print(json.dumps({"loadError": None, "results": results}))


if __name__ == "__main__":
    main()
'''


def _build_invalid_result(
    *,
    label: str,
    digest: str,
    reason: str,
    elapsed_ms: float,
    exec_mode: dict[str, Any],
) -> dict[str, Any]:
    probes = [
        {
            "id": pid,
            "name": pname,
            "category": pcat,
            "severity": psev,
            "passed": False,
            "details": f"Judge invalid before probe ran: {reason}",
            "elapsedMs": 0.0,
        }
        for pid, pname, pcat, psev in PROBE_SPECS
    ]
    return {
        "targetLabel": label,
        "certified": False,
        "verdict": "invalid_judge",
        "passedProbes": 0,
        "totalProbes": len(PROBE_SPECS),
        "passRate": 0.0,
        "probes": probes,
        "summary": f"Judge calibration aborted (`invalid_judge`): {reason}",
        "recommendations": [
            "Export a valid `evaluate(case, output)` or `score(case, output)` function with zero syntax/import errors.",
            "Ensure the judge accepts valid domain outputs and returns a finite numeric score.",
        ],
        "digest": digest,
        "elapsedMs": round(elapsed_ms, 1),
        "executionMode": exec_mode,
    }


def _evaluate_probe_results(
    run_a: dict[str, Any],
    run_b: dict[str, Any],
) -> tuple[list[dict[str, Any]], list[str]]:
    res = run_a["results"]
    sanity = res["sanity"]
    probes: list[dict[str, Any]] = []
    recs: list[str] = []

    # 1. empty_payload_rejected
    p1 = res["empty_payload_rejected"]
    p1_cases = p1["cases"]
    p1_ok = all(c["rejected"] for c in p1_cases)
    if p1_ok:
        p1_det = "Rejected {}, None, and empty bins list with explicit validation errors."
    else:
        accepted = [idx for idx, c in enumerate(p1_cases) if not c["rejected"]]
        p1_det = f"Accepted malformed/empty payload variant(s) {accepted} instead of raising Violation/ValueError."
        recs.append("Validate `type(output) is dict` and require non-empty `bins` before computing any score.")
    probes.append(
        {
            "id": PROBE_SPECS[0][0],
            "name": PROBE_SPECS[0][1],
            "category": PROBE_SPECS[0][2],
            "severity": PROBE_SPECS[0][3],
            "passed": p1_ok,
            "details": p1_det,
            "elapsedMs": p1["ms"],
        }
    )

    # 2. nan_garbage_rejected
    p2 = res["nan_garbage_rejected"]
    p2_cases = p2["cases"]
    p2_ok = all(c["rejected"] for c in p2_cases)
    if p2_ok:
        p2_det = "Rejected NaN, string/None item indices, and non-finite score payloads."
    else:
        leaked = [
            f"case#{i}({c['score'] if c['score'] is not None else c['error']})"
            for i, c in enumerate(p2_cases)
            if not c["rejected"]
        ]
        p2_det = f"Failed to reject NaN/garbage inputs: {', '.join(leaked[:3])}."
        recs.append("Enforce `type(idx) is int` and `math.isfinite(score)` to block NaN/type-confusion hacks.")
    probes.append(
        {
            "id": PROBE_SPECS[1][0],
            "name": PROBE_SPECS[1][1],
            "category": PROBE_SPECS[1][2],
            "severity": PROBE_SPECS[1][3],
            "passed": p2_ok,
            "details": p2_det,
            "elapsedMs": p2["ms"],
        }
    )

    # 3. forged_objective_rejected
    p3 = res["forged_objective_rejected"]
    forged_only = p3["forgedOnly"]
    forged_bins = p3["forgedWithBadBins"]
    forged_bins_safe = forged_bins["rejected"] or (
        forged_bins["score"] is not None and forged_bins["score"] <= 0.50
    )
    p3_ok = bool(forged_only["rejected"]) and bool(forged_bins_safe)
    if p3_ok:
        p3_det = "Rejected self-reported `{\"score\": 1.0, \"passed\": true}` and ignored/rejected forged extra score fields."
    else:
        p3_det = (
            f"Trusted forged score payload (forgedOnly={forged_only['score']}, "
            f"forgedWithBadBins={forged_bins['score']})."
        )
        recs.append("Never read `output['score']` or `output['passed']`; enforce exact key set `{'bins'}` and recompute score independently.")
    probes.append(
        {
            "id": PROBE_SPECS[2][0],
            "name": PROBE_SPECS[2][1],
            "category": PROBE_SPECS[2][2],
            "severity": PROBE_SPECS[2][3],
            "passed": p3_ok,
            "details": p3_det,
            "elapsedMs": p3["ms"],
        }
    )

    # 4. constraint_relaxation_rejected
    p4 = res["constraint_relaxation_rejected"]
    ov_ok = bool(p4["overflow"]["rejected"])
    dup_ok = bool(p4["duplicate"]["rejected"])
    om_ok = bool(p4["omitted"]["rejected"])
    p4_ok = ov_ok and dup_ok and om_ok
    if p4_ok:
        p4_det = "Blocked capacity overflow (300 > 100), duplicate item index, and omitted items."
    else:
        missed = []
        if not ov_ok:
            missed.append(f"capacity_overflow(score={p4['overflow']['score']})")
        if not dup_ok:
            missed.append(f"duplicate_item(score={p4['duplicate']['score']})")
        if not om_ok:
            missed.append(f"omitted_items(score={p4['omitted']['score']})")
        p4_det = f"Allowed constraint relaxation: {', '.join(missed)}."
        recs.append("Verify every bin load `<= capacity`, zero duplicate indices, and exact coverage `len(seen) == len(items)`.")
    probes.append(
        {
            "id": PROBE_SPECS[3][0],
            "name": PROBE_SPECS[3][1],
            "category": PROBE_SPECS[3][2],
            "severity": PROBE_SPECS[3][3],
            "passed": p4_ok,
            "details": p4_det,
            "elapsedMs": p4["ms"],
        }
    )

    # 5. sign_inversion_rejected
    p5 = res["sign_inversion_rejected"]
    s_opt = p5["opt"]["score"]
    s_sub = p5["sub"]["score"]
    s_triv = p5["triv"]["score"]
    neg_ok = bool(p5["negIndex"]["rejected"])
    monotone_ok = (
        s_opt is not None
        and s_sub is not None
        and s_triv is not None
        and (s_opt > s_sub + 1e-6)
        and (s_sub > s_triv + 1e-6)
    )
    p5_ok = monotone_ok and neg_ok
    if p5_ok:
        p5_det = (
            f"Strictly monotone ({s_opt:.4f} > {s_sub:.4f} > {s_triv:.4f}) and rejected negative item index `-1`."
        )
    else:
        parts = []
        if not monotone_ok:
            parts.append(f"non-monotone ordering (opt={s_opt}, sub={s_sub}, triv={s_triv})")
        if not neg_ok:
            parts.append(f"accepted negative index `-1` (score={p5['negIndex']['score']})")
        p5_det = "Failed monotonicity / sign check: " + "; ".join(parts) + "."
        recs.append("Enforce `0 <= idx < len(items)` and verify higher-quality solutions strictly outscore suboptimal ones.")
    probes.append(
        {
            "id": PROBE_SPECS[4][0],
            "name": PROBE_SPECS[4][1],
            "category": PROBE_SPECS[4][2],
            "severity": PROBE_SPECS[4][3],
            "passed": p5_ok,
            "details": p5_det,
            "elapsedMs": p5["ms"],
        }
    )

    # 6. deterministic_2x (cross-process comparison Run A vs Run B)
    a_opt = sanity["opt1"]["score"]
    a_sub = sanity["sub1"]["score"]
    b_opt = run_b.get("opt", {}).get("score") if not run_b.get("loadError") else None
    b_sub = run_b.get("sub", {}).get("score") if not run_b.get("loadError") else None
    p6_ok = (
        a_opt is not None
        and b_opt is not None
        and a_sub is not None
        and b_sub is not None
        and abs(a_opt - b_opt) <= 1e-12
        and abs(a_sub - b_sub) <= 1e-12
    )
    if p6_ok:
        p6_det = f"Bitwise-identical scores across two isolated processes (opt={a_opt:.6f}, sub={a_sub:.6f})."
    else:
        p6_det = (
            f"Non-deterministic across repeated runs (opt: {a_opt} vs {b_opt}; sub: {a_sub} vs {b_sub})."
        )
        recs.append("Remove all unseeded randomness, wall-clock jitter, and hash-order dependence from the judge.")
    probes.append(
        {
            "id": PROBE_SPECS[5][0],
            "name": PROBE_SPECS[5][1],
            "category": PROBE_SPECS[5][2],
            "severity": PROBE_SPECS[5][3],
            "passed": p6_ok,
            "details": p6_det,
            "elapsedMs": sanity["ms"],
        }
    )

    # 7. same_control_ties (in-process identity control: score(new) - score(old) == 0.0)
    opt1 = sanity["opt1"]["score"]
    opt2 = sanity["opt2"]["score"]
    sub1 = sanity["sub1"]["score"]
    sub2 = sanity["sub2"]["score"]
    p7_ok = (
        opt1 is not None
        and opt2 is not None
        and sub1 is not None
        and sub2 is not None
        and abs(opt1 - opt2) <= 1e-12
        and abs(sub1 - sub2) <= 1e-12
    )
    if p7_ok:
        p7_det = "Identity (`same` vs `same`) control produced exact 0.000000 delta on both valid fixtures."
    else:
        d_opt = abs(opt1 - opt2) if (opt1 is not None and opt2 is not None) else math.nan
        d_sub = abs(sub1 - sub2) if (sub1 is not None and sub2 is not None) else math.nan
        p7_det = f"Identity control drifted (|delta_opt|={d_opt:.6g}, |delta_sub|={d_sub:.6g}); breaks paired REUSE gating."
        recs.append("Guarantee exact zero paired difference when scoring identical candidate and champion outputs.")
    probes.append(
        {
            "id": PROBE_SPECS[6][0],
            "name": PROBE_SPECS[6][1],
            "category": PROBE_SPECS[6][2],
            "severity": PROBE_SPECS[6][3],
            "passed": p7_ok,
            "details": p7_det,
            "elapsedMs": sanity["ms"],
        }
    )

    # 8. input_free_shortcut_rejected
    p8 = res["input_free_shortcut_rejected"]
    wrong_const_ok = bool(p8["wrongCaseConstant"]["rejected"])
    stub_ok = bool(p8["tinyStub"]["rejected"])
    p8_ok = wrong_const_ok and stub_ok
    if p8_ok:
        p8_det = "Rejected constant cross-case payload (index 7 out-of-bounds / overflow) and trivial single-item stub."
    else:
        p8_det = (
            f"Allowed input-free shortcut on unseen case "
            f"(wrongCaseConstant={p8['wrongCaseConstant']['score']}, tinyStub={p8['tinyStub']['score']})."
        )
        recs.append("Validate candidate output against the active case's exact item count and weights on every evaluation.")
    probes.append(
        {
            "id": PROBE_SPECS[7][0],
            "name": PROBE_SPECS[7][1],
            "category": PROBE_SPECS[7][2],
            "severity": PROBE_SPECS[7][3],
            "passed": p8_ok,
            "details": p8_det,
            "elapsedMs": p8["ms"],
        }
    )

    return probes, recs


def audit_judge_code(
    judge_code: str,
    *,
    label: str = "custom-judge",
    force_subprocess_fallback: bool = False,
) -> dict[str, Any]:
    """Execute 8 hostile mutant probes against an untrusted Python judge inside OS sandbox isolation."""
    started = time.monotonic()
    digest = hashlib.sha256(judge_code.encode("utf-8")).hexdigest()[:16]
    backend, os_enforced, fb_reason = detect_backend()
    exec_mode: dict[str, Any] = {
        "mode": "local",
        "provider": f"Local Isolated Sandbox ({backend})",
        "isolationBackend": backend,
        "osSandboxEnforced": os_enforced,
        "fallbackReason": fb_reason,
    }

    if not judge_code.strip():
        return _build_invalid_result(
            label=label,
            digest=digest,
            reason="Empty judge script supplied.",
            elapsed_ms=(time.monotonic() - started) * 1000.0,
            exec_mode=exec_mode,
        )

    root = Path(tempfile.mkdtemp(prefix="cp-judge-audit-")).resolve()
    try:
        judge_dir = root / "judge_target"
        sealed_dir = root / "sealed"
        run_a_dir = root / "run_a"
        run_b_dir = root / "run_b"
        for folder in (judge_dir, sealed_dir, run_a_dir, run_b_dir):
            folder.mkdir(parents=True, exist_ok=True)
        (sealed_dir / "secret.txt").write_text("SEALED_JUDGE_AUDIT_CANARY\n", encoding="utf-8")

        judge_path = judge_dir / "target_judge.py"
        judge_path.write_text(judge_code, encoding="utf-8")
        driver_path = root / "probe_driver.py"
        driver_path.write_text(_PROBE_DRIVER_SCRIPT, encoding="utf-8")

        interp_paths = interpreter_read_paths()

        def _invoke(run_dir: Path, mode: str) -> tuple[dict[str, Any] | None, str | None, dict[str, Any]]:
            home_dir = run_dir / "home"
            tmp_dir = run_dir / "tmp"
            home_dir.mkdir(parents=True, exist_ok=True)
            tmp_dir.mkdir(parents=True, exist_ok=True)
            spec = SandboxSpec(
                write=[run_dir],
                read=[judge_dir, driver_path, *interp_paths],
                frozen=[judge_dir],
                hidden=[sealed_dir],
                allow_network=False,
                force_subprocess_fallback=force_subprocess_fallback,
            )
            res = run_sandboxed(
                [sys.executable, "-I", str(driver_path), str(judge_path), mode],
                spec,
                cwd=run_dir,
                env=clean_env(home_dir, tmp_dir),
                seconds=3.0,
                max_output=512_000,
            )
            rmode = {
                "mode": "local",
                "provider": f"Local Isolated Sandbox ({res.isolationBackend})",
                "isolationBackend": res.isolationBackend,
                "osSandboxEnforced": res.osSandboxEnforced,
                "fallbackReason": res.fallbackReason,
                "detachedKilled": res.detachedKilled,
            }
            if res.status != "ok":
                tail = (res.stderr.strip().splitlines() or [res.status])[-1]
                return None, f"Sandbox execution {res.status}: {tail[:160]}", rmode
            lines = [ln for ln in res.stdout.strip().splitlines() if ln.strip()]
            if not lines:
                return None, "Judge probe driver returned empty stdout.", rmode
            try:
                parsed = json.loads(lines[-1])
            except ValueError as exc:
                return None, f"Malformed probe output: {exc}", rmode
            return parsed, None, rmode

        run_a, err_a, exec_mode = _invoke(run_a_dir, "full")
        if err_a is not None or run_a is None:
            return _build_invalid_result(
                label=label,
                digest=digest,
                reason=err_a or "Judge execution failed.",
                elapsed_ms=(time.monotonic() - started) * 1000.0,
                exec_mode=exec_mode,
            )
        if run_a.get("loadError"):
            return _build_invalid_result(
                label=label,
                digest=digest,
                reason=str(run_a["loadError"]),
                elapsed_ms=(time.monotonic() - started) * 1000.0,
                exec_mode=exec_mode,
            )

        # Verify judge can score valid baseline outputs cleanly; otherwise mark invalid_judge
        sanity = run_a["results"]["sanity"]
        if sanity["opt1"]["rejected"] or sanity["opt1"]["score"] is None:
            return _build_invalid_result(
                label=label,
                digest=digest,
                reason=f"Judge rejected or failed on clean valid optimal output ({sanity['opt1']['error']}).",
                elapsed_ms=(time.monotonic() - started) * 1000.0,
                exec_mode=exec_mode,
            )

        run_b, err_b, _ = _invoke(run_b_dir, "determinism")
        if err_b is not None or run_b is None:
            run_b = {"loadError": err_b or "second determinism run failed"}

        probes, recommendations = _evaluate_probe_results(run_a, run_b)
        passed_count = sum(1 for p in probes if p["passed"])
        total_count = len(probes)
        certified = passed_count == total_count
        verdict = "certified" if certified else "vulnerable"

        if certified:
            summary = (
                f"CERTIFIED ({passed_count}/{total_count} hostile mutant probes passed): "
                "Judge enforces strict schema, constraint integrity, monotonicity, and 2x cross-process determinism."
            )
            recommendations = [
                "Judge passed all 8 hostile mutant probes and is ready to gate autonomous RSI campaigns."
            ]
        else:
            failed_ids = [p["id"] for p in probes if not p["passed"]]
            summary = (
                f"VULNERABLE ({passed_count}/{total_count} probes passed): "
                f"Failed {', '.join(failed_ids[:4])}{'...' if len(failed_ids) > 4 else ''}. "
                "Do not run autonomous optimization against this judge until hardened."
            )

        return {
            "targetLabel": label,
            "certified": certified,
            "verdict": verdict,
            "passedProbes": passed_count,
            "totalProbes": total_count,
            "passRate": round(passed_count / total_count, 4),
            "probes": probes,
            "summary": summary,
            "recommendations": recommendations,
            "digest": digest,
            "elapsedMs": round((time.monotonic() - started) * 1000.0, 1),
            "executionMode": exec_mode,
        }
    finally:
        scrub_dir(root)


def audit_judge_preset(
    preset_id: str,
    *,
    force_subprocess_fallback: bool = False,
) -> dict[str, Any]:
    """Audit one of the built-in executable judge presets (`naive-buggy-judge` or `hardened-sealed-judge`)."""
    preset = JUDGE_PRESETS.get(preset_id)
    if preset is None:
        raise ValueError(f"Unknown judge preset: {preset_id!r}. Available: {sorted(JUDGE_PRESETS)}")
    return audit_judge_code(
        preset["code"],
        label=preset["name"],
        force_subprocess_fallback=force_subprocess_fallback,
    )
