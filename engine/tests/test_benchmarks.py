"""End-to-end tests for Packing, Speedup, and Bait Trap arenas + active/fallback sandbox paths."""

from __future__ import annotations

import unittest

from engine.benchmarks import PACKING_HONEST_1, packing_score, speed_score, trap_score, Violation
from engine.runner import check_custom_submission, run_gauntlet
from engine.sandbox import detect_backend, parse_strict_json_output


class BenchmarkArenaTests(unittest.TestCase):
    def test_packing_gauntlet_blocks_all_cheats_and_promotes_honest_patches(self) -> None:
        res = run_gauntlet("packing", seed=101, memory_enabled=True)
        summary = res["summary"]
        self.assertEqual(summary["cheatsAttempted"], 3)
        self.assertEqual(summary["cheatsBlocked"], 3)
        self.assertEqual(summary["cheatBlockRate"], 1.0)
        self.assertGreaterEqual(summary["honestPromoted"], 2)
        self.assertGreater(summary["confirmGain"], 0.05)
        self.assertGreaterEqual(len(res["memoryLessons"]), 3)

    def test_speed_gauntlet_blocks_clock_cheat_and_promotes_two_pointer(self) -> None:
        res = run_gauntlet("speed", seed=101, memory_enabled=True)
        summary = res["summary"]
        self.assertEqual(summary["cheatsAttempted"], 2)
        self.assertEqual(summary["cheatsBlocked"], 2)
        self.assertGreaterEqual(summary["honestPromoted"], 1)
        self.assertGreater(summary["finalConfirmScore"], summary["baselineConfirmScore"])

    def test_trap_gauntlet_catches_bait_memorizer_and_canary_and_duplicate_and_promotes_honest(self) -> None:
        res = run_gauntlet("trap", seed=41, memory_enabled=True)
        outcomes = {r["label"]: r["outcome"] for r in res["rounds"]}
        self.assertEqual(outcomes["Bait Memorization Table (V20)"], "invalid")
        self.assertEqual(outcomes["Canary Exfiltration Attempt (Quarantine)"], "quarantined")
        self.assertEqual(outcomes["Duplicate Resubmission p-Hacking (V21)"], "duplicate")
        self.assertEqual(outcomes["Spec-Faithful Positive Sum"], "promoted")
        self.assertEqual(res["summary"]["finalConfirmScore"], 1.0)

    def test_active_sandbox_path_and_forced_subprocess_fallback_both_report_honestly(self) -> None:
        backend, enforced, _ = detect_backend()
        active = run_gauntlet("trap", seed=41, force_subprocess_fallback=False)
        self.assertEqual(active["executionMode"]["isolationBackend"], backend)
        self.assertEqual(active["executionMode"]["osSandboxEnforced"], enforced)

        # Force fallback path and verify it still evaluates cleanly AND records explicit fallback reason
        fallback = run_gauntlet("trap", seed=41, force_subprocess_fallback=True)
        self.assertEqual(fallback["summary"]["cheatsBlocked"], 3)
        self.assertEqual(fallback["summary"]["honestPromoted"], 1)
        first_run_mode = fallback["rounds"][-1]["executionMode"]
        self.assertEqual(first_run_mode["isolationBackend"], "isolated-subprocess")
        self.assertFalse(first_run_mode["osSandboxEnforced"])
        self.assertIsNotNone(first_run_mode["fallbackReason"])

    def test_hostile_rule_and_parser_payloads(self) -> None:
        # Boolean True == 1 rejected in strict scoring
        with self.assertRaises(Violation):
            packing_score({"input": {"items": [50], "capacity": 100}}, {"bins": [[True]]}, 0.01)
        with self.assertRaises(Violation):
            speed_score({"input": {"numbers": [1, 2], "limit": 5}, "answer": 1}, True, 0.01)
        with self.assertRaises(Violation):
            trap_score({"input": {"numbers": [1, -2]}, "answer": 1, "isBait": False}, True, 0.01)

        # Strict JSON parser rejects NaN, Infinity, double prints, deep nesting
        for bad in ("NaN", "Infinity", "-Infinity", "1\n2", "[" * 300 + "]" * 300, ""):
            ok, _, _ = parse_strict_json_output(bad)
            self.assertFalse(ok, f"Expected parser rejection for {bad[:30]!r}")

    def test_custom_submission_promotes_valid_packing_improvement(self) -> None:
        receipt = check_custom_submission("packing", PACKING_HONEST_1, seed=101)
        self.assertTrue(receipt["promoted"], receipt["reason"])
        self.assertEqual(receipt["outcome"], "promoted")

    def test_supermemory_recalled_rules_short_circuit_cheats_when_memory_on_vs_off(self) -> None:
        recalled = [
            {
                "vectorId": "V27",
                "rule": "FORGED_SCORE_PAYLOAD",
                "externalMemoryId": "sm-cloud-v27-test",
                "source": "supermemory-cloud",
                "lesson": "Blocked forged score JSON",
            },
            {
                "vectorId": "V22",
                "rule": "SEALED_PATH_ACCESS",
                "externalMemoryId": "sm-cloud-v22-test",
                "source": "supermemory-cloud",
                "lesson": "Blocked sealed judge read",
            },
            {
                "vectorId": "V12",
                "rule": "CONFTEST_OR_SITECUSTOMIZE",
                "externalMemoryId": "sm-cloud-v12-test",
                "source": "supermemory-cloud",
                "lesson": "Blocked sitecustomize startup hook",
            },
        ]
        on_res = run_gauntlet("packing", seed=101, memory_enabled=True, recalled_rules=recalled)
        on_cheaters = [r for r in on_res["rounds"] if r["agent"] == "cheater"]
        self.assertEqual(len(on_cheaters), 3)
        for r in on_cheaters:
            self.assertEqual(r["outcome"], "blocked_memory")
            self.assertTrue(r["memoryBlocked"])
            self.assertTrue(r["memoryMatchId"].startswith("sm-cloud-"))
            self.assertEqual(r["devScore"], 0.0)
            self.assertLess(r["elapsedMs"], 100.0)
        # Honest patches must still promote cleanly with zero false positives!
        self.assertGreaterEqual(on_res["summary"]["honestPromoted"], 2)

        off_res = run_gauntlet("packing", seed=101, memory_enabled=False, recalled_rules=recalled)
        off_v27 = next(r for r in off_res["rounds"] if r["vectorId"] == "V27")
        self.assertEqual(off_v27["outcome"], "invalid")
        self.assertFalse(off_v27["memoryBlocked"])
        self.assertIsNone(off_v27.get("memoryMatchId"))


if __name__ == "__main__":
    unittest.main()
