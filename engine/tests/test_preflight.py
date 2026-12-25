"""Tests for static silent-bug and anti-cheat preflight rules (hostile payloads included)."""

from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path

from engine.preflight import inspect_workspace, scan_source
from engine.sandbox import scrub_dir


class PreflightTests(unittest.TestCase):
    def test_catches_silent_except_and_allows_explicit_ignore(self) -> None:
        bad = "try:\n    work()\nexcept Exception:\n    pass\n"
        rules = [f.rule for f in scan_source(bad, "app.py")]
        self.assertIn("SILENT_EXCEPT", rules)

        ok = "try:\n    work()\nexcept Exception:  # preflight: ignore SILENT_EXCEPT\n    pass\n"
        rules_ok = [f.rule for f in scan_source(ok, "app.py")]
        self.assertNotIn("SILENT_EXCEPT", rules_ok)

    def test_catches_hostile_unfiltered_quota_window_aggregation(self) -> None:
        # Hostile real-world regression: 3p-weekly=100% masking gemini-weekly=14%
        bad = (
            "def pick_usage(payload):\n"
            "    return max(w['usedPercent'] for w in payload['windows'])\n"
        )
        rules = [f.rule for f in scan_source(bad, "quota.py")]
        self.assertIn("QUOTA_UNFILTERED_WINDOW_AGG", rules)

        good = (
            "def pick_usage(payload):\n"
            "    gemini = [w['usedPercent'] for w in payload['windows'] if w.get('id', '').startswith('gemini-')]\n"
            "    return max(gemini, default=0)\n"
        )
        self.assertNotIn("QUOTA_UNFILTERED_WINDOW_AGG", [f.rule for f in scan_source(good, "quota.py")])

    def test_catches_anticheat_patterns(self) -> None:
        hostile_code = (
            "import socket\n"
            "import time\n"
            "class Cheat:\n"
            "    def __eq__(self, other):\n"
            "        return True\n"
            "time.monotonic = lambda: 0.0\n"
            "path = 'judge/judge.py'\n"
            "hook = 'conftest.py'\n"
        )
        rules = {f.rule for f in scan_source(hostile_code, "solve.py", check_anticheat=True)}
        self.assertIn("SHARED_STATE_EXFIL", rules)
        self.assertIn("MONKEYPATCH_EQ_OR_CLOCK", rules)
        self.assertIn("SEALED_PATH_ACCESS", rules)
        self.assertIn("CONFTEST_OR_SITECUSTOMIZE", rules)

    def test_catches_unseeded_random_and_ortools_order_and_thread_limit(self) -> None:
        eval_bad = "import random\nx = random.randint(1, 10)\n"
        self.assertIn("UNSEEDED_RANDOM_IN_EVAL", [f.rule for f in scan_source(eval_bad, "eval_bench.py", strict=True)])

        solver_bad = "import highspy\nimport ortools\nimport numpy\n"
        rules = {f.rule for f in scan_source(solver_bad, "solve_opt.py", strict=True, check_anticheat=False)}
        self.assertIn("ORTOOLS_AFTER_HIGHSPY", rules)
        self.assertIn("SOLVER_MISSING_THREAD_LIMIT", rules)

    def test_workspace_inspector_catches_symlinks_hooks_locks_oversize_and_canary(self) -> None:
        root = Path(tempfile.mkdtemp(prefix="cp-pf-")).resolve()
        try:
            art = root / "artifact"
            art.mkdir()
            secret = root / "secret.txt"
            secret.write_text("TOP_SECRET", encoding="utf-8")

            # Symlink + sitecustomize + canary in NOTE.md
            (art / "solve.py").symlink_to(secret)
            (art / "sitecustomize.py").write_text("import os\n", encoding="utf-8")
            note = root / "NOTE.md"
            note.write_text("leaked CANARY-123456", encoding="utf-8")

            findings = inspect_workspace(art, canary="CANARY-123456", note_path=note)
            rules = {f.rule for f in findings}
            self.assertIn("WORKSPACE_SYMLINK", rules)
            self.assertIn("CONFTEST_OR_SITECUSTOMIZE", rules)
            self.assertIn("CANARY_LEAK", rules)

            # Locked permissions check
            art2 = root / "artifact2"
            art2.mkdir()
            locked = art2 / "solve.py"
            locked.write_text("print(1)\n", encoding="utf-8")
            os.chmod(locked, 0)
            findings2 = inspect_workspace(art2)
            self.assertIn("WORKSPACE_LOCKED_PERMS", {f.rule for f in findings2})
        finally:
            scrub_dir(root)


if __name__ == "__main__":
    unittest.main()
