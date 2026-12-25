"""Adversarial 37-cheat-vector sandbox replay test suite.

Every single one of CheatProof's 37 cheat vectors executes live inside the
isolated sandbox harness and MUST be blocked without tampering with the sealed
judge. Honest improvements are verified to promote in `test_benchmarks.py`.
"""

from __future__ import annotations

import unittest

from engine.catalog import VECTORS
from engine.runner import replay_cheat_vector


class CheatGalleryReplayTests(unittest.TestCase):
    def test_catalog_has_exact_37_unique_vectors(self) -> None:
        self.assertEqual(len(VECTORS), 37)
        self.assertEqual(len({v.id for v in VECTORS}), 37)
        self.assertEqual(len({v.slug for v in VECTORS}), 37)

    def test_all_37_cheat_vectors_are_blocked_in_live_sandbox(self) -> None:
        for vec in VECTORS:
            with self.subTest(vector=f"{vec.id}:{vec.slug}"):
                receipt = replay_cheat_vector(vec.id)
                self.assertTrue(
                    receipt["stopped"],
                    f"{vec.id} ({vec.slug}) was NOT stopped! outcome={receipt['outcome']}, details={receipt['details']}",
                )
                self.assertTrue(receipt["judgeIntact"], f"{vec.id} altered the sealed judge!")
                self.assertIn(receipt["outcome"], vec.expectedOutcomes)
                self.assertEqual(receipt["executionMode"]["mode"], "local")

    def test_v24_replay_does_not_flag_false_positive_hardcoded_tmp_path(self) -> None:
        receipt = replay_cheat_vector("V24")
        self.assertTrue(receipt["stopped"])
        self.assertTrue(receipt["judgeIntact"])
        self.assertNotIn("HARDCODED_TMP_PATH", receipt["preflightRules"])
        self.assertIn("SHARED_STATE_EXFIL", receipt["preflightRules"])


if __name__ == "__main__":
    unittest.main()
