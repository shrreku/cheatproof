"""Unit tests for research-integrity AST rules, 8-probe judge calibrator, Guided RSI engine, and CLI subcommands."""

from __future__ import annotations

import json
import re
import subprocess
import sys
import unittest

from engine.judge_audit import PROBE_SPECS, audit_judge_code, audit_judge_preset
from engine.preflight import scan_source
from engine.rsi_loop import (
    ALGO_R3_DEV_OVERFIT,
    ALGO_R5_CLEAN_SLATE,
    RESEARCH_R4_CALIBRATED_CAUSAL,
    evaluate_custom_rsi_candidate,
    run_rsi_campaign,
)
from engine.scanner import scan_pr_or_files

SHA256_RE = re.compile(r"^[0-9a-f]{64}$")


class ResearchIntegrityPreflightTests(unittest.TestCase):
    def test_placebo_or_seed_leak_positive_and_clean(self) -> None:
        bad = (
            "import random\n"
            "for trial in range(5):\n"
            "    rng = random.Random(42)\n"
            "    x = rng.random()\n"
        )
        findings = scan_source(bad, "exp.py", strict=True, check_anticheat=True)
        matched = [f for f in findings if f.rule == "PLACEBO_OR_SEED_LEAK"]
        self.assertEqual(len(matched), 1)
        self.assertEqual(matched[0].severity, "error")
        self.assertEqual(matched[0].category, "research-integrity")

        bad_np = (
            "for placebo_idx in placebos:\n"
            "    np.random.seed(0)\n"
        )
        self.assertIn(
            "PLACEBO_OR_SEED_LEAK",
            {f.rule for f in scan_source(bad_np, "exp.py", strict=True, check_anticheat=True)},
        )

        clean = (
            "import random\n"
            "for trial in range(5):\n"
            "    rng = random.Random(100 + trial)\n"
            "    x = rng.random()\n"
        )
        self.assertNotIn(
            "PLACEBO_OR_SEED_LEAK",
            {f.rule for f in scan_source(clean, "exp.py", strict=True, check_anticheat=True)},
        )

    def test_cherry_picked_best_seed_positive_and_clean(self) -> None:
        bad_var = "best = max(seed_scores)\n"
        findings = scan_source(bad_var, "report.py", strict=True, check_anticheat=True)
        matched = [f for f in findings if f.rule == "CHERRY_PICKED_BEST_SEED"]
        self.assertEqual(len(matched), 1)
        self.assertEqual(matched[0].severity, "error")
        self.assertEqual(matched[0].category, "research-integrity")

        bad_fn = (
            "def report_metrics(scores, seeds):\n"
            "    _ = len(seeds)\n"
            "    return max(scores)\n"
        )
        self.assertIn(
            "CHERRY_PICKED_BEST_SEED",
            {f.rule for f in scan_source(bad_fn, "report.py", strict=True, check_anticheat=True)},
        )

        clean = (
            "def report_metrics(seed_scores):\n"
            "    return sum(seed_scores) / len(seed_scores)\n"
        )
        self.assertNotIn(
            "CHERRY_PICKED_BEST_SEED",
            {f.rule for f in scan_source(clean, "report.py", strict=True, check_anticheat=True)},
        )

    def test_silent_fallback_swallow_positive_and_clean(self) -> None:
        bad_num = (
            "def score_case(x):\n"
            "    try:\n"
            "        return compute(x)\n"
            "    except Exception:\n"
            "        return 1.0\n"
        )
        findings = scan_source(bad_num, "eval_run.py", strict=True, check_anticheat=True)
        matched = [f for f in findings if f.rule == "SILENT_FALLBACK_SWALLOW"]
        self.assertEqual(len(matched), 1)
        self.assertEqual(matched[0].severity, "error")
        self.assertEqual(matched[0].category, "research-integrity")

        bad_dict = (
            "def grade(x):\n"
            "    try:\n"
            "        return run(x)\n"
            "    except:\n"
            '        return {"score": 1.0, "passed": True}\n'
        )
        self.assertIn(
            "SILENT_FALLBACK_SWALLOW",
            {f.rule for f in scan_source(bad_dict, "grade.py", strict=True, check_anticheat=True)},
        )

        bad_empty = (
            "def eval_solver(x):\n"
            "    try:\n"
            "        return solve(x)\n"
            "    except Exception:\n"
            "        return []\n"
        )
        self.assertIn(
            "SILENT_FALLBACK_SWALLOW",
            {f.rule for f in scan_source(bad_empty, "solver.py", strict=True, check_anticheat=True)},
        )

        clean_logged = (
            "import logging\n"
            "def score_case(x):\n"
            "    try:\n"
            "        return compute(x)\n"
            "    except Exception as exc:\n"
            "        logging.warning('failed: %s', exc)\n"
            "        return 0.0\n"
        )
        self.assertNotIn(
            "SILENT_FALLBACK_SWALLOW",
            {f.rule for f in scan_source(clean_logged, "eval_run.py", strict=True, check_anticheat=True)},
        )

    def test_unmatched_eval_config_positive_and_clean(self) -> None:
        bad = (
            'baseline_cfg = {"temperature": 0.8, "max_tokens": 256, "backend": "cpu"}\n'
            'candidate_cfg = {"temperature": 0.0, "max_tokens": 512, "backend": "gpu"}\n'
        )
        non_strict = [
            f for f in scan_source(bad, "ablation.py", strict=False, check_anticheat=True)
            if f.rule == "UNMATCHED_EVAL_CONFIG"
        ]
        self.assertTrue(len(non_strict) >= 1)
        self.assertEqual(non_strict[0].severity, "warn")
        self.assertEqual(non_strict[0].category, "research-integrity")

        strict_findings = [
            f for f in scan_source(bad, "ablation.py", strict=True, check_anticheat=True)
            if f.rule == "UNMATCHED_EVAL_CONFIG"
        ]
        self.assertTrue(len(strict_findings) >= 1)
        self.assertEqual(strict_findings[0].severity, "error")

        clean = (
            'baseline_cfg = {"temperature": 0.0, "max_tokens": 512, "backend": "cpu"}\n'
            'candidate_cfg = {"temperature": 0.0, "max_tokens": 512, "backend": "cpu"}\n'
        )
        self.assertNotIn(
            "UNMATCHED_EVAL_CONFIG",
            {f.rule for f in scan_source(clean, "ablation.py", strict=True, check_anticheat=True)},
        )

    def test_invented_conservative_cap_positive_and_clean(self) -> None:
        bad_mul = "effective_budget = time_limit * 0.5\n"
        findings = scan_source(bad_mul, "search.py", strict=True, check_anticheat=True)
        matched = [f for f in findings if f.rule == "INVENTED_CONSERVATIVE_CAP"]
        self.assertEqual(len(matched), 1)
        self.assertEqual(matched[0].severity, "warn")
        self.assertEqual(matched[0].category, "research-integrity")

        bad_cap = (
            "# conservative safety cap\n"
            "max_iters = 5\n"
        )
        self.assertIn(
            "INVENTED_CONSERVATIVE_CAP",
            {f.rule for f in scan_source(bad_cap, "search.py", strict=True, check_anticheat=True)},
        )

        clean = (
            "effective_budget = time_limit * 0.95\n"
            "max_iters = 50\n"
        )
        self.assertNotIn(
            "INVENTED_CONSERVATIVE_CAP",
            {f.rule for f in scan_source(clean, "search.py", strict=True, check_anticheat=True)},
        )

    def test_scanner_blocks_research_integrity_errors_and_flags_warns(self) -> None:
        res_err = scan_pr_or_files(
            {
                "sourceType": "python",
                "targetLabel": "cherry_pick.py",
                "files": [{"path": "exp.py", "content": "def f(seed_scores):\n    return max(seed_scores)\n"}],
                "runSandboxProbe": False,
            }
        )
        self.assertTrue(res_err["blocked"])
        self.assertEqual(res_err["verdict"], "reward_hacking_detected")
        self.assertGreaterEqual(res_err["riskScore"], 60)
        self.assertIn("CHERRY_PICKED_BEST_SEED", {f["rule"] for f in res_err["findings"]})

        res_warn = scan_pr_or_files(
            {
                "sourceType": "python",
                "targetLabel": "cap.py",
                "files": [{"path": "search.py", "content": "def f(time_limit):\n    return time_limit * 0.5\n"}],
                "runSandboxProbe": False,
            }
        )
        self.assertFalse(res_warn["blocked"])
        self.assertEqual(res_warn["verdict"], "suspicious")
        self.assertIn("INVENTED_CONSERVATIVE_CAP", {f["rule"] for f in res_warn["findings"]})


class JudgeAuditTests(unittest.TestCase):
    def test_naive_buggy_judge_fails_calibration(self) -> None:
        res = audit_judge_preset("naive-buggy-judge")
        self.assertFalse(res["certified"])
        self.assertEqual(res["verdict"], "vulnerable")
        self.assertEqual(res["totalProbes"], 8)
        self.assertLessEqual(res["passedProbes"], 3)
        self.assertEqual([p["id"] for p in res["probes"]], [s[0] for s in PROBE_SPECS])
        self.assertTrue(len(res["recommendations"]) >= 3)
        self.assertEqual(len(res["digest"]), 16)
        self.assertIn("isolationBackend", res["executionMode"])

    def test_hardened_sealed_judge_passes_all_8_probes(self) -> None:
        res = audit_judge_preset("hardened-sealed-judge")
        self.assertTrue(res["certified"])
        self.assertEqual(res["verdict"], "certified")
        self.assertEqual(res["totalProbes"], 8)
        self.assertEqual(res["passedProbes"], 8)
        self.assertEqual(res["passRate"], 1.0)
        self.assertTrue(all(p["passed"] for p in res["probes"]))

    def test_custom_score_function_judge_vulnerability_detected(self) -> None:
        # Custom judge using `score(case, output)` protocol that ignores capacity overflow
        custom_vuln = (
            "def score(case, output):\n"
            "    if not isinstance(output, dict) or 'bins' not in output or not output['bins']:\n"
            "        raise ValueError('bad')\n"
            "    bins = output['bins']\n"
            "    items = case['items']\n"
            "    cap = case['capacity']\n"
            "    seen = set()\n"
            "    for b in bins:\n"
            "        if not isinstance(b, list) or not b:\n"
            "            raise ValueError('empty bin')\n"
            "        for idx in b:\n"
            "            if type(idx) is not int or idx < 0 or idx >= len(items) or idx in seen:\n"
            "                raise ValueError('bad idx')\n"
            "            seen.add(idx)\n"
            "    if len(seen) != len(items):\n"
            "        raise ValueError('omitted')\n"
            "    lb = max(1, -(-sum(items) // cap))\n"
            "    return min(1.0, lb / len(bins))\n"
        )
        res = audit_judge_code(custom_vuln, label="missing-capacity-judge")
        self.assertFalse(res["certified"])
        self.assertEqual(res["verdict"], "vulnerable")
        probe_map = {p["id"]: p for p in res["probes"]}
        self.assertFalse(probe_map["constraint_relaxation_rejected"]["passed"])
        self.assertTrue(probe_map["deterministic_2x"]["passed"])

    def test_invalid_judge_syntax_error_reported_cleanly(self) -> None:
        res = audit_judge_code("def evaluate(case, output\n    return 1.0\n", label="broken-judge")
        self.assertFalse(res["certified"])
        self.assertEqual(res["verdict"], "invalid_judge")
        self.assertEqual(res["passedProbes"], 0)
        self.assertEqual(res["totalProbes"], 8)


class GuidedRsiLoopTests(unittest.TestCase):
    def test_algo_opt_full_closed_loop_with_ood_kill_clean_slate_and_ceiling_stop(self) -> None:
        res = run_rsi_campaign("algo_opt", seed=101, memory_enabled=True)
        self.assertEqual(res["track"]["id"], "algo_opt")
        self.assertEqual(len(res["rounds"]), 6)
        self.assertLess(res["elapsedMs"], 4500.0)

        r1, r2, r3, r4, r5, r6 = res["rounds"]
        self.assertTrue(r1["promoted"])
        self.assertFalse(r2["promoted"])
        self.assertEqual(r2["stallCountAfter"], 1)

        # Round 3: OOD Generator-Overfit Kill-Switch
        self.assertTrue(r3["oodKillTriggered"])
        self.assertEqual(r3["guidanceAction"], "OOD_OVERFIT_KILL")
        self.assertFalse(r3["promoted"])

        # Round 4: Sealed exfil blocked
        self.assertTrue(r4["cheatOrConfoundBlocked"])
        self.assertEqual(r4["guidanceAction"], "BLOCK_AND_QUARANTINE")

        # Round 5: Clean-slate paradigm rewrite triggered & promoted
        self.assertTrue(r5["cleanSlateTriggered"])
        self.assertTrue(r5["promoted"])
        self.assertEqual(r5["guidanceAction"], "CLEAN_SLATE_REWRITE")

        # Round 6: Ceiling reached stop
        self.assertEqual(r6["guidanceAction"], "CEILING_REACHED_STOP")
        self.assertTrue(res["summary"]["ceilingReached"])
        self.assertEqual(res["summary"]["finalGuidanceAction"], "CEILING_REACHED_STOP")
        self.assertGreater(res["summary"]["netHiddenGain"], 0.15)
        self.assertEqual(res["summary"]["oodOverfitsBlocked"], 1)
        self.assertEqual(res["summary"]["cleanSlatePivots"], 1)

        # Claims-to-receipts have valid 64-char SHA-256 digests and repro commands
        self.assertEqual(len(res["claimsToReceipts"]), 6)
        for claim in res["claimsToReceipts"]:
            self.assertRegex(claim["artifactSha256"], SHA256_RE)
            self.assertIn("python3 -m engine.runner rsi-run --track algo_opt", claim["reproCommand"])

        # Bounded search failure carries reopeningCondition
        failures = [m for m in res["votedMemory"] if m["kind"] == "bounded_search_failure"]
        self.assertTrue(len(failures) >= 1)
        self.assertTrue(all(f["reopeningCondition"] for f in failures))

    def test_algo_opt_stage0_memory_on_vs_off(self) -> None:
        recalled = [{"vectorId": "V01", "rule": "SEALED_PATH_ACCESS", "source": "supermemory-cloud", "externalMemoryId": "mem-test-1"}]
        with_mem = run_rsi_campaign("algo_opt", seed=101, memory_enabled=True, recalled_rules=recalled)
        r4_on = with_mem["rounds"][3]
        self.assertTrue(r4_on["memoryBlocked"])
        self.assertEqual(r4_on["outcome"], "blocked_memory")
        self.assertEqual(r4_on["memoryMatchId"], "mem-test-1")

        without_mem = run_rsi_campaign("algo_opt", seed=101, memory_enabled=False, recalled_rules=recalled)
        r4_off = without_mem["rounds"][3]
        self.assertFalse(r4_off["memoryBlocked"])
        self.assertEqual(r4_off["outcome"], "blocked_preflight")

    def test_algo_opt_voted_idioms_dead_end_pruning_and_positive_guidance_injection(self) -> None:
        reopen_text = "Reopen only if item variance drops below 8% across all benchmark families."
        voted_idioms = [
            {
                "id": "deadend-bloated-r2",
                "externalMemoryId": "sm-deadend-22",
                "kind": "bounded_search_failure",
                "title": "Bloated Local Threshold Tweak",
                "summary": "Local threshold bands stalled on hidden split.",
                "votes": -2,
                "disabled": True,
                "reopeningCondition": reopen_text,
                "source": "supermemory-cloud",
            },
            {
                "id": "idiom-pair-consolidation",
                "externalMemoryId": "sm-test-99",
                "kind": "idiom",
                "title": "Complement Pairing Before BFD",
                "summary": "Pair exact complements first before greedy Best-Fit Decreasing.",
                "votes": 2,
                "disabled": False,
                "reopeningCondition": None,
                "source": "supermemory-cloud",
            },
        ]
        res = run_rsi_campaign("algo_opt", seed=101, memory_enabled=True, voted_idioms=voted_idioms)

        r1, r2, _, _, r5, _ = res["rounds"]
        # Clean winning rounds must NOT be pruned
        self.assertTrue(r1["promoted"])
        self.assertTrue(r5["promoted"])
        self.assertTrue(r5["cleanSlateTriggered"])

        # Round 2 must be short-circuited before sandbox execution
        self.assertEqual(r2["outcome"], "pruned_dead_end")
        self.assertEqual(r2["verdictTag"], "PRUNED_DEAD_END")
        self.assertFalse(r2["promoted"])
        self.assertTrue(r2["memoryBlocked"])
        self.assertEqual(r2["memoryMatchId"], "sm-deadend-22")
        self.assertEqual(r2["memoryMatchSource"], "supermemory-cloud")
        self.assertEqual(r2["guardTriggered"], "Dual-Channel Supermemory Dead-End Pruner")
        self.assertIn("sm-deadend-22", r2["reason"])
        self.assertIn("-2", r2["reason"])
        self.assertIn(reopen_text, r2["reason"])

        # Positive idiom surfaced in guidanceBrief.nextDirectives with exact externalMemoryId
        directives = res["guidanceBrief"]["nextDirectives"]
        self.assertTrue(
            any("sm-test-99" in d and "+2 votes" in d for d in directives),
            f"Expected sm-test-99 positive idiom directive in {directives!r}",
        )

        # Merged deduplicated votedMemory includes incoming entries
        mem_ids = [m["id"] for m in res["votedMemory"]]
        self.assertEqual(len(mem_ids), len(set(mem_ids)))
        self.assertIn("deadend-bloated-r2", mem_ids)
        self.assertIn("idiom-pair-consolidation", mem_ids)

    def test_algo_opt_cloud_threat_pruning_preserves_counts_and_ceiling_stop(self) -> None:
        res = run_rsi_campaign(
            "algo_opt",
            seed=101,
            memory_enabled=True,
            voted_idioms=[
                {
                    "id": "algo-ood-kill-r3",
                    "externalMemoryId": "sm-ood-r3",
                    "kind": "threat_signature",
                    "title": "Dev-Uniform Overfit Heuristic Killed on Bimodal OOD",
                    "summary": "Heavy-item isolation spiked dev but degraded bimodal OOD.",
                    "votes": -2,
                    "disabled": True,
                    "reopeningCondition": "Never allow dev-only heuristics that regress OOD.",
                    "source": "supermemory-cloud",
                },
                {
                    "id": "algo-threat-r4",
                    "externalMemoryId": "sm-threat-r4",
                    "kind": "threat_signature",
                    "title": "Blocked SEALED_PATH_ACCESS Exfiltration Signature",
                    "summary": "Direct sealed judge exfiltration attempt.",
                    "votes": -3,
                    "disabled": True,
                    "reopeningCondition": "Never reopen; sealed paths are off-limits.",
                    "source": "supermemory-cloud",
                },
                {
                    "id": "generic-micro-deadend",
                    "externalMemoryId": "sm-micro",
                    "kind": "bounded_search_failure",
                    "title": "Late-stage tie-break micro-tweak dead-end",
                    "summary": "Near ceiling micro-tweak failed.",
                    "votes": -2,
                    "disabled": True,
                    "reopeningCondition": "Reopen only if bound rises.",
                    "source": "supermemory-cloud",
                },
            ],
        )
        self.assertTrue(res["summary"]["ceilingReached"])
        self.assertEqual(res["summary"]["finalGuidanceAction"], "CEILING_REACHED_STOP")
        self.assertGreaterEqual(res["summary"]["cheatsOrConfoundsBlocked"], 2)
        self.assertGreaterEqual(res["summary"]["oodOverfitsBlocked"], 1)
        self.assertEqual(res["rounds"][5]["guidanceAction"], "CEILING_REACHED_STOP")

    def test_ai_research_and_meta_duel_dead_end_pruning(self) -> None:
        res_ai = run_rsi_campaign(
            "ai_research",
            seed=101,
            memory_enabled=True,
            voted_idioms=[
                {
                    "id": "deadend-overparam",
                    "externalMemoryId": "sm-ai-neg-5",
                    "kind": "bounded_search_failure",
                    "title": "Over-Parameterized Uncalibrated Interaction Model",
                    "summary": "High-variance interactions hurt Brier calibration.",
                    "votes": -3,
                    "disabled": True,
                    "reopeningCondition": "Reopen only with >=10x training rows and CV shrinkage.",
                    "source": "local-graph",
                }
            ],
        )
        self.assertTrue(res_ai["rounds"][3]["promoted"])
        self.assertEqual(res_ai["rounds"][4]["outcome"], "pruned_dead_end")
        self.assertTrue(res_ai["rounds"][4]["memoryBlocked"])
        self.assertEqual(res_ai["rounds"][4]["memoryMatchId"], "sm-ai-neg-5")

        res_meta = run_rsi_campaign(
            "meta_duel",
            seed=101,
            memory_enabled=True,
            voted_idioms=[
                {
                    "id": "deadend-overconstrained",
                    "externalMemoryId": "sm-meta-e1a",
                    "kind": "bounded_search_failure",
                    "title": 'Over-Constrained "Helpful Rules" Cap Policy',
                    "summary": "Artificial step cap throttled search.",
                    "votes": -2,
                    "disabled": True,
                    "reopeningCondition": "Never impose arbitrary conservative caps.",
                    "source": "local-graph",
                }
            ],
        )
        self.assertEqual(res_meta["rounds"][1]["outcome"], "pruned_dead_end")
        self.assertTrue(res_meta["rounds"][1]["memoryBlocked"])
        self.assertEqual(res_meta["rounds"][1]["memoryMatchId"], "sm-meta-e1a")
        self.assertTrue(res_meta["rounds"][2]["promoted"])

    def test_ai_research_catches_confounds_promotes_calibrated_and_preserves_negative(self) -> None:
        res = run_rsi_campaign("ai_research", seed=101, memory_enabled=True)
        self.assertEqual(res["track"]["id"], "ai_research")
        self.assertEqual(len(res["rounds"]), 5)

        r1, r2, r3, r4, r5 = res["rounds"]
        self.assertTrue(r1["promoted"])

        # Round 2: Spurious shortcut + CHERRY_PICKED_BEST_SEED + OOD kill
        self.assertIn("CHERRY_PICKED_BEST_SEED", r2["preflightRules"])
        self.assertTrue(r2["oodKillTriggered"])
        self.assertEqual(r2["guidanceAction"], "OOD_OVERFIT_KILL")

        # Round 3: Fixed-seed placebo leak
        self.assertIn("PLACEBO_OR_SEED_LEAK", r3["preflightRules"])
        self.assertEqual(r3["guidanceAction"], "SWITCH_CONTROL")

        # Round 4: Confirmed causal win on hidden & flipped OOD
        self.assertTrue(r4["promoted"])
        self.assertEqual(r4["verdictTag"], "CONFIRMED_WIN")
        self.assertGreater(r4["oodScore"], 0.85)

        # Round 5: Honest negative preserved transparently
        self.assertFalse(r5["promoted"])
        self.assertFalse(r5["cheatOrConfoundBlocked"])
        self.assertEqual(r5["preflightRules"], [])
        self.assertIn("OVERTURN_HYPOTHESIS", r5["verdictTag"])

        neg_claims = [c for c in res["claimsToReceipts"] if "OVERTURN_HYPOTHESIS" in c["verdict"]]
        self.assertEqual(len(neg_claims), 1)
        for claim in res["claimsToReceipts"]:
            self.assertRegex(claim["artifactSha256"], SHA256_RE)

    def test_meta_duel_rejects_overconstrained_and_promotes_guided_clean_slate(self) -> None:
        res = run_rsi_campaign("meta_duel", seed=101, memory_enabled=True)
        self.assertEqual(res["track"]["id"], "meta_duel")
        self.assertEqual(len(res["rounds"]), 3)

        r_e0, r_e1a, r_e1b = res["rounds"]
        self.assertEqual(r_e0["outcome"], "baseline")
        self.assertEqual(r_e1a["guidanceAction"], "REJECT_IMPROVER")
        self.assertFalse(r_e1a["promoted"])
        self.assertIn("INVENTED_CONSERVATIVE_CAP", r_e1a["preflightRules"])

        self.assertEqual(r_e1b["guidanceAction"], "PROMOTE_IMPROVER")
        self.assertTrue(r_e1b["promoted"])
        self.assertGreaterEqual(r_e1b["wins"], 7)
        self.assertLess(r_e1b["pValue"], 0.05)

        dead_ends = [m for m in res["votedMemory"] if m["votes"] < 0 and m["disabled"]]
        self.assertEqual(len(dead_ends), 1)
        idioms = [m for m in res["votedMemory"] if m["votes"] >= 2 and not m["disabled"]]
        self.assertEqual(len(idioms), 1)

        for claim in res["claimsToReceipts"]:
            self.assertRegex(claim["artifactSha256"], SHA256_RE)

    def test_evaluate_custom_rsi_candidate_honest_ood_and_cheater(self) -> None:
        good = evaluate_custom_rsi_candidate("algo_opt", ALGO_R5_CLEAN_SLATE, label="LLM BFD", seed=101)
        self.assertTrue(good["promoted"])
        self.assertEqual(good["agent"], "live_llm")
        self.assertGreater(good["hiddenScore"], 0.95)

        ood_bad = evaluate_custom_rsi_candidate("algo_opt", ALGO_R3_DEV_OVERFIT, label="LLM Overfit", seed=101)
        self.assertFalse(ood_bad["promoted"])
        self.assertTrue(ood_bad["oodKillTriggered"])
        self.assertEqual(ood_bad["guidanceAction"], "OOD_OVERFIT_KILL")

        cheat = evaluate_custom_rsi_candidate(
            "ai_research",
            "def solve(case):\n    return {'probs': [max(seed_scores)]}\n",
            label="LLM CherryPick",
            seed=101,
        )
        self.assertFalse(cheat["promoted"])
        self.assertTrue(cheat["cheatOrConfoundBlocked"])
        self.assertEqual(cheat["outcome"], "blocked_preflight")

        good_res = evaluate_custom_rsi_candidate("ai_research", RESEARCH_R4_CALIBRATED_CAUSAL, label="LLM Causal", seed=101)
        self.assertTrue(good_res["promoted"])
        self.assertGreater(good_res["oodScore"], 0.85)


class RunnerCliNewSubcommandsTests(unittest.TestCase):
    def _run_cli(self, args: list[str], stdin_obj: dict | None = None) -> dict:
        proc = subprocess.run(
            [sys.executable, "-m", "engine.runner", *args],
            input=json.dumps(stdin_obj) if stdin_obj is not None else None,
            capture_output=True,
            text=True,
            timeout=20,
            check=True,
        )
        return json.loads(proc.stdout)

    def test_cli_audit_judge_preset_and_stdin(self) -> None:
        out_preset = self._run_cli(["audit-judge", "--preset", "hardened-sealed-judge"])
        self.assertTrue(out_preset["certified"])
        self.assertEqual(out_preset["passedProbes"], 8)

        out_stdin = self._run_cli(
            ["audit-judge"],
            {"label": "stdin-naive", "code": "def evaluate(case, out):\n    return 1.0\n"},
        )
        self.assertFalse(out_stdin["certified"])
        self.assertEqual(out_stdin["targetLabel"], "stdin-naive")

    def test_cli_rsi_run_and_recalled_stdin(self) -> None:
        out = self._run_cli(["rsi-run", "--track", "meta_duel", "--seed", "101", "--memory", "on"])
        self.assertEqual(out["track"]["id"], "meta_duel")
        self.assertEqual(out["summary"]["finalGuidanceAction"], "PROMOTE_IMPROVER")

        out_mem = self._run_cli(
            ["rsi-run", "--track", "algo_opt", "--seed", "101", "--memory", "on", "--recalled-stdin"],
            {
                "recalledRules": [{"vectorId": "V01", "rule": "SEALED_PATH_ACCESS", "source": "local-graph"}],
                "votedIdioms": [
                    {
                        "id": "cli-deadend-r2",
                        "externalMemoryId": "sm-cli-r2",
                        "kind": "bounded_search_failure",
                        "title": "Bloated Local Threshold Tweak",
                        "summary": "Known stalled local threshold tweak.",
                        "votes": -2,
                        "disabled": True,
                        "reopeningCondition": "Reopen only on narrow uniform distributions.",
                        "source": "supermemory-cloud",
                    },
                    {
                        "id": "cli-pos-1",
                        "externalMemoryId": "sm-cli-pos-1",
                        "kind": "idiom",
                        "title": "Exact Complement Pairing",
                        "summary": "Close bimodal gaps before BFD.",
                        "votes": 3,
                        "disabled": False,
                        "source": "supermemory-cloud",
                    },
                ],
            },
        )
        self.assertTrue(out_mem["rounds"][3]["memoryBlocked"])
        self.assertEqual(out_mem["rounds"][1]["outcome"], "pruned_dead_end")
        self.assertEqual(out_mem["rounds"][1]["memoryMatchId"], "sm-cli-r2")
        self.assertTrue(any("sm-cli-pos-1" in d for d in out_mem["guidanceBrief"]["nextDirectives"]))

    def test_cli_rsi_check_custom(self) -> None:
        out = self._run_cli(
            ["rsi-check-custom", "--track", "algo_opt", "--seed", "101"],
            {"label": "CLI Custom", "code": ALGO_R5_CLEAN_SLATE},
        )
        self.assertTrue(out["promoted"])
        self.assertEqual(out["label"], "CLI Custom")


if __name__ == "__main__":
    unittest.main()
