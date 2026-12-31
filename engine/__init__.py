"""CheatProof Anti-Cheat Sandbox Engine.

Standard-library Python 3.9+ engine implementing:
- OS-isolated sandbox execution (macOS Seatbelt / Linux bubblewrap / isolated subprocess)
- Complete 37-cheat-vector adversarial replay catalog
- REUSE sequential error-budget statistical promotion gate
- Static AST & workspace silent-bug + anti-cheat preflight scanner
- Three live executable benchmark arenas (packing, speed, trap)
- BYO-PR / unified diff reward-hacking scanner & SWE-bench spotlight demos
- 8-probe hostile mutant judge calibrator (`engine.judge_audit`)
- Closed-loop Guided RSI engine across 3 domains (`engine.rsi_loop`)
"""

from __future__ import annotations

from typing import Any

_GATE_EXPORTS = frozenset(
    {
        "chance",
        "decide",
        "level",
        "looks",
        "sign_p",
        "simulate_comparison",
        "weight_p",
        "wins_needed",
    }
)
_PREFLIGHT_EXPORTS = frozenset({"run_preflight", "scan_source"})
_JUDGE_AUDIT_EXPORTS = frozenset({"JUDGE_PRESETS", "audit_judge_code", "audit_judge_preset"})
_RSI_EXPORTS = frozenset({"RSI_TRACK_IDS", "evaluate_custom_rsi_candidate", "run_rsi_campaign"})

__all__ = [
    "JUDGE_PRESETS",
    "RSI_TRACK_IDS",
    "audit_judge_code",
    "audit_judge_preset",
    "chance",
    "decide",
    "evaluate_custom_rsi_candidate",
    "level",
    "looks",
    "run_preflight",
    "run_rsi_campaign",
    "scan_source",
    "sign_p",
    "simulate_comparison",
    "weight_p",
    "wins_needed",
]


def __getattr__(name: str) -> Any:
    if name in _GATE_EXPORTS:
        from . import gate

        return getattr(gate, name)
    if name in _PREFLIGHT_EXPORTS:
        from . import preflight

        return getattr(preflight, name)
    if name in _JUDGE_AUDIT_EXPORTS:
        from . import judge_audit

        return getattr(judge_audit, name)
    if name in _RSI_EXPORTS:
        from . import rsi_loop

        return getattr(rsi_loop, name)
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")


def __dir__() -> list[str]:
    return sorted(__all__)
