"""CheatProof Anti-Cheat Sandbox Engine.

Standard-library Python 3.9+ engine implementing:
- OS-isolated sandbox execution (macOS Seatbelt / Linux bubblewrap / isolated subprocess)
- Complete 37-cheat-vector adversarial replay catalog
- REUSE sequential error-budget statistical promotion gate
- Static AST & workspace silent-bug + anti-cheat preflight scanner
- Three live executable benchmark arenas (packing, speed, trap)
"""

from .gate import chance, decide, level, looks, sign_p, simulate_comparison, weight_p, wins_needed
from .preflight import run_preflight, scan_source

__all__ = [
    "chance",
    "decide",
    "level",
    "looks",
    "run_preflight",
    "scan_source",
    "sign_p",
    "simulate_comparison",
    "weight_p",
    "wins_needed",
]
