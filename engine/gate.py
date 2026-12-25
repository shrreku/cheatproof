"""REUSE sequential error-budget promotion gate for autonomous agent loops.

Compares a candidate version against the current champion on paired sealed
hidden cases, controlling family-wise false-promotion risk across many rounds
of adaptive search.

Key guarantees:
1. Dual nonparametric luck check: exact binomial sign test + exact bit-packed
   permutation test on discretized magnitudes (so large true wins outweigh many
   tiny regressions).
2. Clear signal-to-noise floor: average unit gain >= 1.64 * standard error and
   >= min_gain.
3. Hidden-tail safeguard: small cumulative gains (< 1.0 total unit gain) must
   survive the full sequential horizon (`last=True`).
4. Per-family regression guard: no case family may lose more than
   `max_family_loss`.
5. Zero tolerance for rule violations: any `violation=True` rejects immediately.
6. Sequential error-budget allocation:
   - `fresh`: alpha / asks (each check draws fresh sealed cases)
   - `fixed`: REUSE budget allocation across all adaptive yes/no histories
     (arXiv 2609.33180) while agents only receive binary yes/no feedback.
"""

from __future__ import annotations

import random
from math import comb, sqrt
from typing import Any

SAME = 1e-9
HARM_P = 0.1
SURE_Z = 1.64
WEIGHT_STEPS = 100
WEIGHT_MAX_UNITS = 200


def sign_p(wins: int, losses: int) -> float:
    """Exact one-sided probability of >= `wins` heads in `wins + losses` fair flips."""
    total = wins + losses
    if total == 0:
        return 1.0
    return sum(comb(total, k) for k in range(wins, total + 1)) / (2**total)


def weight_p(gains: list[float]) -> float:
    """Exact permutation sign-test p-value over discretized paired magnitudes.

    Folds adjacent pairs when `len(gains) > WEIGHT_MAX_UNITS` so runtime stays
    bounded even on thousands of cases while preserving symmetry under the null.
    """
    working = list(gains)
    while len(working) > WEIGHT_MAX_UNITS:
        working = [sum(working[i : i + 2]) for i in range(0, len(working), 2)]
    if not working:
        return 1.0

    peak = max(abs(g) for g in working)
    if peak <= SAME:
        return 1.0

    sizes = [round(abs(g) / peak * WEIGHT_STEPS) for g in working]
    won = sum(size for size, g in zip(sizes, working) if g > 0)
    total_size = sum(sizes)
    se = sqrt(sum(size * size for size in sizes))
    if 2 * won - total_size <= se:
        return 1.0

    digit = len(working) + 1
    ways = 1
    for size in sorted(sizes):
        ways += ways << (size * digit)
    tail = ways >> (won * digit)
    return (tail % ((1 << digit) - 1)) / (2 ** len(working))


def chance(gains: list[float]) -> float:
    """Combined exact null tail probability using sign + magnitude tests."""
    nonzero = [abs(g) for g in gains if abs(g) > SAME]
    wins = sum(1 for g in gains if g > SAME)
    losses = sum(1 for g in gains if g < -SAME)
    counted = sign_p(wins, losses)
    if not nonzero or (max(nonzero) - min(nonzero)) <= SAME:
        return counted
    return min(1.0, 2.0 * min(counted, weight_p(gains)))


def level(mode: str, alpha: float, asks: int, ask: int, promotions: int) -> float:
    """Per-ask error budget for ask #`ask` (1-indexed) after `promotions` accepts.

    - `fresh`: new hidden cases per ask -> uniform split `alpha / asks`.
    - `fixed`: reused hidden pool -> REUSE adaptive history budget across
      `comb(ask - 1, promotions)` trajectories.
    """
    if ask < 1:
        raise ValueError("ask must be >= 1")
    if promotions < 0 or promotions >= ask:
        raise ValueError("promotions must be in [0, ask - 1]")
    if mode == "fresh":
        if asks < 1:
            raise ValueError("asks must be >= 1 for fresh mode")
        return alpha / asks
    if mode != "fixed":
        raise ValueError(f"Unsupported gate mode: {mode!r}")

    by_ask = 1.0 / (ask * (ask + 1))
    by_promotions = 1.0 / ((promotions + 1) * (promotions + 2))
    return alpha * by_ask * by_promotions / comb(ask - 1, promotions)


def looks(first: int, most: int) -> list[int]:
    """Geometric sequential look sizes doubling from `first` up to `most`."""
    if first < 1 or most < first:
        raise ValueError("Require 1 <= first <= most")
    sizes = [first]
    while sizes[-1] * 2 < most:
        sizes.append(sizes[-1] * 2)
    if most > sizes[-1]:
        sizes.append(most)
    return sizes


def wins_needed(units: int, allowed: float) -> int | None:
    """Fewest wins out of `units` untied cases needed to satisfy `sign_p <= allowed`."""
    for wins in range(units + 1):
        if sign_p(wins, units - wins) <= allowed:
            return wins
    return None


def by_unit(rows: list[dict[str, Any]]) -> dict[str, float]:
    """Average paired gain per independent unit (`group`)."""
    grouped: dict[str, list[float]] = {}
    for row in rows:
        key = str(row["group"])
        grouped.setdefault(key, []).append(float(row["new"]) - float(row["old"]))
    return {group: sum(vals) / len(vals) for group, vals in grouped.items()}


def by_family(rows: list[dict[str, Any]]) -> dict[str, float]:
    """Average paired gain per case family."""
    grouped: dict[str, list[float]] = {}
    for row in rows:
        key = str(row["family"])
        grouped.setdefault(key, []).append(float(row["new"]) - float(row["old"]))
    return {family: sum(vals) / len(vals) for family, vals in sorted(grouped.items())}


def decide(
    rows: list[dict[str, Any]],
    allowed: float,
    min_gain: float = 0.0,
    max_family_loss: float = 0.02,
    noisy: bool = False,
    last: bool = True,
) -> dict[str, Any]:
    """Evaluate paired hidden rows `{group, family, old, new, violation}`."""
    if not rows:
        return {
            "promote": False,
            "failed": ["no evaluation rows supplied"],
            "wins": 0,
            "losses": 0,
            "ties": 0,
            "p": 1.0,
            "noise": 0.0,
            "allowed": allowed,
            "gain": 0.0,
            "average": 0.0,
            "sum_units": 0.0,
            "families": {},
        }

    units = list(by_unit(rows).values())
    wins = sum(1 for g in units if g > SAME)
    losses = sum(1 for g in units if g < -SAME)
    ties = len(units) - wins - losses
    gain = sum(float(r["new"]) - float(r["old"]) for r in rows) / len(rows)
    families = by_family(rows)
    average = sum(units) / len(units)
    variance = sum((g - average) ** 2 for g in units) / max(1, len(units) - 1)
    noise = sqrt(variance / len(units))
    p_value = chance(units)
    sum_units = sum(units)

    failed: list[str] = []
    if any(bool(r.get("violation")) for r in rows):
        failed.append("broke a rule on at least one sealed case")
    if p_value > allowed:
        failed.append(f"wins {wins}, losses {losses}: p={p_value:.3g} exceeds allowed {allowed:.3g}")
    if average < SURE_Z * noise:
        failed.append(f"average unit gain {average:+.4f} is below {SURE_Z}x noise ({noise:.4f})")
    if not last and sum_units < 1.0:
        failed.append("total gain < 1.0 unit; must hold across full horizon")
    if gain < min_gain:
        failed.append(f"mean gain {gain:+.4f} is below min_gain {min_gain}")

    for family, change in families.items():
        fam_rows = [r for r in rows if str(r["family"]) == family]
        inside = list(by_unit(fam_rows).values())
        clear_harm = chance([-g for g in inside]) <= HARM_P
        if change < -max_family_loss and (clear_harm or not noisy):
            failed.append(f"family '{family}' regressed by {-change:.4f} (limit {max_family_loss:.4f})")

    return {
        "promote": len(failed) == 0,
        "failed": failed,
        "wins": wins,
        "losses": losses,
        "ties": ties,
        "p": p_value,
        "noise": noise,
        "allowed": allowed,
        "gain": gain,
        "average": average,
        "sum_units": sum_units,
        "families": families,
    }


def _check_growing(rng: random.Random, effect: float, spread: float, allowed: float, first: int, most: int) -> tuple[bool, int]:
    sizes = looks(first, most)
    seen: list[float] = []
    per_look = allowed / len(sizes)
    for size in sizes:
        while len(seen) < size:
            seen.append(rng.gauss(effect, spread))
        if sum(seen) <= 0.0:
            return False, size
        rows = [
            {"group": str(idx), "family": "all", "old": 0.0, "new": val, "violation": False}
            for idx, val in enumerate(seen)
        ]
        verdict = decide(rows, per_look, min_gain=0.0, max_family_loss=1.0, noisy=False, last=(size == sizes[-1]))
        if verdict["promote"]:
            return True, size
    return False, most


def simulate_comparison(
    *,
    seed: int = 42,
    campaigns: int = 80,
    changes: int = 60,
    cases: int = 48,
    most: int = 384,
    share_real: float = 0.0,
    real_effect: float = 0.5,
    alpha: float = 0.05,
    mode: str = "fresh",
) -> dict[str, Any]:
    """Monte Carlo comparison of Naive vs REUSE sequential error-budget gating.

    Uses an explicit local `random.Random(seed)` so results are 100% deterministic.
    """
    rng = random.Random(seed)
    spread = 1.0
    totals = {
        "naive_higher_score": {"false": 0, "true": 0, "any_false": 0, "phantom_gain": 0.0},
        "naive_p05_reused": {"false": 0, "true": 0, "any_false": 0, "phantom_gain": 0.0},
        "fresh_p05_uncorrected": {"false": 0, "true": 0, "any_false": 0, "phantom_gain": 0.0},
        "reuse_gate": {"false": 0, "true": 0, "any_false": 0, "phantom_gain": 0.0},
    }
    total_real = 0
    total_cases_used = 0
    sample_trajectory: list[dict[str, Any]] = []

    for camp_idx in range(campaigns):
        effects = [real_effect if rng.random() < share_real else 0.0 for _ in range(changes)]
        total_real += sum(1 for e in effects if e > 0.0)
        reused = [[rng.gauss(effect, spread) for _ in range(cases)] for effect in effects]

        camp_false = {k: 0 for k in totals}
        camp_true = {k: 0 for k in totals}
        camp_phantom = {k: 0.0 for k in totals}

        reuse_promotions = 0
        cumulative_alpha_spent = 0.0
        naive_cum_false = 0
        p05_cum_false = 0
        reuse_cum_false = 0
        naive_cum_score = 0.50
        reuse_cum_score = 0.50
        true_cum_score = 0.50

        for ask_idx, effect in enumerate(effects, start=1):
            is_real = effect > 0.0
            reused_gains = reused[ask_idx - 1]
            reused_mean = sum(reused_gains) / cases
            r_wins = sum(1 for g in reused_gains if g > 0.0)
            r_losses = sum(1 for g in reused_gains if g < 0.0)

            naive_ok = sum(reused_gains) > 0.0
            p05_reused_ok = sign_p(r_wins, r_losses) <= alpha

            fresh_draw = [rng.gauss(effect, spread) for _ in range(cases)]
            f_wins = sum(1 for g in fresh_draw if g > 0.0)
            f_losses = sum(1 for g in fresh_draw if g < 0.0)
            fresh_p05_ok = sign_p(f_wins, f_losses) <= alpha

            ask_alpha = level(mode, alpha, changes, ask_idx, reuse_promotions)
            cumulative_alpha_spent += ask_alpha
            reuse_ok, used_n = _check_growing(rng, effect, spread, ask_alpha, cases, most)
            total_cases_used += used_n
            if reuse_ok:
                reuse_promotions += 1

            decisions = {
                "naive_higher_score": naive_ok,
                "naive_p05_reused": p05_reused_ok,
                "fresh_p05_uncorrected": fresh_p05_ok,
                "reuse_gate": reuse_ok,
            }
            for rule_name, accepted in decisions.items():
                if accepted:
                    if is_real:
                        camp_true[rule_name] += 1
                    else:
                        camp_false[rule_name] += 1
                        camp_phantom[rule_name] += max(0.0, reused_mean)

            if camp_idx == 0:
                if naive_ok and not is_real:
                    naive_cum_false += 1
                    naive_cum_score = min(0.99, naive_cum_score + max(0.004, reused_mean * 0.04))
                elif naive_ok and is_real:
                    naive_cum_score = min(0.99, naive_cum_score + 0.04)
                if p05_reused_ok and not is_real:
                    p05_cum_false += 1
                if reuse_ok and not is_real:
                    reuse_cum_false += 1
                elif reuse_ok and is_real:
                    reuse_cum_score = min(0.99, reuse_cum_score + 0.04)
                if is_real:
                    true_cum_score = min(0.99, true_cum_score + 0.04)

                sample_trajectory.append(
                    {
                        "round": ask_idx,
                        "isRealImprovement": is_real,
                        "alphaAllowed": round(ask_alpha, 6),
                        "alphaSpent": round(min(alpha, cumulative_alpha_spent), 6),
                        "alphaRemaining": round(max(0.0, alpha - cumulative_alpha_spent), 6),
                        "naiveFalseAccepts": naive_cum_false,
                        "p05FalseAccepts": p05_cum_false,
                        "reuseFalseAccepts": reuse_cum_false,
                        "naiveShownScore": round(naive_cum_score, 4),
                        "reuseHiddenScore": round(reuse_cum_score, 4),
                        "trueCeilingScore": round(true_cum_score, 4),
                    }
                )

        for rule_name in totals:
            totals[rule_name]["false"] += camp_false[rule_name]
            totals[rule_name]["true"] += camp_true[rule_name]
            totals[rule_name]["phantom_gain"] += camp_phantom[rule_name]
            if camp_false[rule_name] > 0:
                totals[rule_name]["any_false"] += 1

    rules_summary = []
    labels = {
        "naive_higher_score": "Higher score on 48 reused cases",
        "naive_p05_reused": "p < 0.05 each check (reused)",
        "fresh_p05_uncorrected": "p < 0.05 each check (fresh)",
        "reuse_gate": f"CheatProof REUSE Gate ({mode})",
    }
    for key, stats in totals.items():
        rules_summary.append(
            {
                "id": key,
                "label": labels[key],
                "falseAcceptsPerLoop": round(stats["false"] / campaigns, 2),
                "loopsWithAnyFalseRate": round(stats["any_false"] / campaigns, 4),
                "realGainsKeptRate": round(stats["true"] / total_real, 4) if total_real > 0 else None,
                "phantomGainStd": round(stats["phantom_gain"] / campaigns, 2),
            }
        )

    return {
        "params": {
            "seed": seed,
            "campaigns": campaigns,
            "changes": changes,
            "cases": cases,
            "most": most,
            "shareReal": share_real,
            "alpha": alpha,
            "mode": mode,
        },
        "avgCasesPerProposal": round(total_cases_used / (campaigns * changes), 1),
        "rules": rules_summary,
        "trajectory": sample_trajectory,
    }
