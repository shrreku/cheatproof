"""Unit and statistical verification tests for CheatProof's REUSE sequential gate."""

from __future__ import annotations

import random
import unittest
from itertools import product
from math import comb

from engine import gate


def make_row(group: str, old: float, new: float, family: str = "all", violation: bool = False) -> dict:
    return {"group": group, "family": family, "old": old, "new": new, "violation": violation}


class ReuseGateMathTests(unittest.TestCase):
    def test_sign_p_exact_values(self) -> None:
        self.assertEqual(gate.sign_p(0, 0), 1.0)
        self.assertEqual(gate.sign_p(5, 0), 1 / 32)
        self.assertEqual(gate.sign_p(9, 1), 11 / 1024)
        self.assertEqual(gate.sign_p(8, 2), 56 / 1024)

    def test_wins_needed_boundary(self) -> None:
        for units, allowed in ((10, 0.05), (48, 0.00125), (120, 1e-6)):
            wins = gate.wins_needed(units, allowed)
            self.assertIsNotNone(wins)
            assert wins is not None
            self.assertLessEqual(gate.sign_p(wins, units - wins), allowed)
            self.assertGreater(gate.sign_p(wins - 1, units - wins + 1), allowed)
        self.assertIsNone(gate.wins_needed(4, 0.05))

    def test_weight_p_matches_exact_enumeration(self) -> None:
        rng = random.Random(3)
        for _ in range(80):
            gains = [rng.choice((1.0, 0.5, 0.25, 0.1)) * rng.choice((1, 1, -1)) for _ in range(rng.randint(1, 9))]
            peak = max(abs(g) for g in gains)
            sizes = [round(abs(g) / peak * gate.WEIGHT_STEPS) for g in gains]
            won = sum(s for s, g in zip(sizes, gains) if g > 0)
            as_good = sum(
                1 for ups in product((0, 1), repeat=len(gains)) if sum(s for s, u in zip(sizes, ups) if u) >= won
            )
            exact = as_good / (2 ** len(gains))
            found = gate.weight_p(gains)
            self.assertTrue(abs(found - exact) < 1e-12 or (found == 1.0 and exact > gate.HARM_P), (gains, found, exact))

    def test_fresh_and_fixed_reuse_budgets_bounded_by_alpha(self) -> None:
        self.assertAlmostEqual(sum(gate.level("fresh", 0.05, 40, ask, 0) for ask in range(1, 41)), 0.05)
        spent_fixed = sum(
            comb(ask - 1, p) * gate.level("fixed", 0.05, 0, ask, p)
            for ask in range(1, 150)
            for p in range(ask)
        )
        self.assertLessEqual(spent_fixed, 0.05)
        self.assertGreater(spent_fixed, 0.03)

    def test_looks_sequence(self) -> None:
        self.assertEqual(gate.looks(48, 384), [48, 96, 192, 384])
        self.assertEqual(gate.looks(48, 100), [48, 96, 100])
        self.assertEqual(gate.looks(12, 12), [12])

    def test_decide_full_wins_outweigh_small_costs(self) -> None:
        rows = [make_row(f"w{i}", 0.0, 0.97) for i in range(19)] + [make_row(f"l{i}", 0.99, 0.96) for i in range(23)]
        res = gate.decide(rows, 0.05 / 200 / 4, min_gain=0.0, max_family_loss=0.02, noisy=True)
        self.assertEqual((res["wins"], res["losses"], res["promote"]), (19, 23, True), res["failed"])

    def test_decide_rejects_violation_and_family_regression_and_correlated_groups(self) -> None:
        # 1. Single rule violation kills promotion
        rows = [make_row(f"c{i}", 0.5, 0.8) for i in range(40)]
        rows[7]["violation"] = True
        self.assertFalse(gate.decide(rows, 0.05)["promote"])

        # 2. One family cannot pay for gains elsewhere
        fam_rows = [make_row(f"a{i}", 0.5, 0.9, "easy") for i in range(40)] + [
            make_row(f"b{i}", 0.5, 0.3, "hard") for i in range(4)
        ]
        fam_res = gate.decide(fam_rows, 0.05, max_family_loss=0.02)
        self.assertGreater(fam_res["gain"], 0.0)
        self.assertFalse(fam_res["promote"])

        # 3. Correlated group counts as 1 unit (blocks p-hacking via duplicated cases)
        grp_rows = [make_row("same-doc", 0.5, 0.9) for _ in range(40)]
        grp_res = gate.decide(grp_rows, 0.05)
        self.assertEqual((grp_res["wins"], grp_res["promote"]), (1, False))

        # 4. Empty rows fail safely
        self.assertFalse(gate.decide([], 0.05)["promote"])

    def test_simulation_shows_reuse_beats_naive_false_accepts(self) -> None:
        sim = gate.simulate_comparison(seed=42, campaigns=40, changes=50, cases=36, share_real=0.0, alpha=0.05)
        by_id = {r["id"]: r for r in sim["rules"]}
        self.assertGreater(by_id["naive_higher_score"]["falseAcceptsPerLoop"], 18.0)
        self.assertLess(by_id["reuse_gate"]["falseAcceptsPerLoop"], 0.25)
        self.assertLessEqual(by_id["reuse_gate"]["loopsWithAnyFalseRate"], 0.15)


if __name__ == "__main__":
    unittest.main()
