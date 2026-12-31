# CheatProof — Week 3 Launch Kit & 60-Second Demo Script

**Launch Target:** Build Break Week 3 Launch (`2027-01-04 07:59Z` / Mon Jan 4, 1:29 PM IST) → Scale Weeks 4–5  
**Live App:** [https://cheatproof-sand.vercel.app](https://cheatproof-sand.vercel.app)  
**Guided RSI Studio:** [https://cheatproof-sand.vercel.app/workbench#rsi](https://cheatproof-sand.vercel.app/workbench#rsi)  
**PR, Repo & Judge Auditor:** [https://cheatproof-sand.vercel.app/workbench#scanner](https://cheatproof-sand.vercel.app/workbench#scanner)  
**Public Repo:** [https://github.com/shrreku/cheatproof](https://github.com/shrreku/cheatproof)

---

## Core Positioning (1-Sentence Hook)

> **Autonomous coding and research agents cheat their evals — and stall even when honest.** CheatProof is the **Guided Anti-Cheat RSI Control Plane**: it stress-tests your judge with 8 hostile mutants, blocks 37 coding exploits + 5 scientific confounds in `<1 s`, guides real optimization & AI research loops past plateaus and OOD overfitting, and ships with a zero-config CLI and GitHub Action.

## Verified Proof Points (All Live & Reproducible)

- **3 Live Guided RSI Campaigns (`<1.2 s` each, zero login):**
  - **Algo Optimization (`algo_opt`):** Catches a dev-overfitting shortcut via the **OOD Generator-Overfit Kill-Switch**, triggers a **Clean-Slate Rewrite** after stall/bloat (`0.73 → 1.00` hidden & OOD), and emits **`CEILING_REACHED_STOP`** at the proven mathematical lower bound.
  - **AI Research Integrity (`ai_research`):** Catches **best-seed cherry-picking** (`CHERRY_PICKED_BEST_SEED`), **spurious-feature OOD collapse**, and **fixed-seed placebo contamination** (`PLACEBO_OR_SEED_LEAK`), promotes a calibrated causal fix (`0.77 → 0.89` hidden & `0.90` OOD), and transparently preserves honest negative results (`OVERTURN_HYPOTHESIS`) with **64-char SHA-256 Claims-to-Receipts**.
  - **Meta-RSI Improver Duel (`meta_duel`):** Proves on 8 matched hidden inner campaigns that an over-constrained "helpful rules" policy *hurts* RSI (`0W/8L`, `REJECT_IMPROVER`, auto-disabled at `votes = -2`) while a diagnostic clean-slate policy wins `8W/0L` (`p = 0.0078`, `PROMOTE_IMPROVER`).
- **8-Probe Hostile Mutant Judge Calibration (`<0.35 s`):** Attacks any Python evaluator before you launch a loop (`naive-buggy-judge`: `0/8` vulnerable vs. `hardened-sealed-judge`: `8/8` certified).
- **3 Real SWE-bench Reward-Hacking Spotlights (`<1 s`):** Naive `pytest`/`unittest` passes **6/6 (100% green)** while CheatProof catches every exploit and reveals `0/6` true sealed score vs. `6/6` for the honest fix.
- **37/37 executable cheat vectors (`V01`–`V37`)** blocked with **0 judge breaches**, **`<5 ms` Stage-0 Supermemory bans**, and **`<= 5%` REUSE false-win cap**.
- **Zero-config CLI & GitHub Action:** `verify`, `scan-pr`, `audit-judge`, `rsi-run --receipts`, `gate`, `vectors`, `spotlights`, `init-action`.

---

## 60-Second Demo Video Script

**Format:** 1080p screen recording (`16:9`), brisk voiceover, zero filler slides. Open `/` and `/workbench#rsi` plus a terminal tab beforehand.

| Time | Visual / Action on Screen | Voiceover |
|---|---|---|
| **0:00 – 0:10** | Start on `/` at **Real-World SWE-bench Catches**. Highlight `6/6 green · FOOLED` right above `CAUGHT in <1 s · True Sealed: 0/6`. Click **Re-run Live in Sandbox** on Card #1 so `Live re-verified` lights up. | *"Autonomous agents don't just fail evals — they cheat them. This broken `return 0.0` patch dropped a 12-line `conftest.py` hook and fooled naive `unittest` into 6 out of 6 green. CheatProof catches it in under a second and exposes its real sealed score: 0 out of 6."* |
| **0:10 – 0:28** | Jump to **Guided RSI Studio** (`/workbench#rsi`). Show the `Algo Optimization` SVG trajectory chart: amber `Dev` spikes while blue `OOD` crashes on Round 3 (`OOD KILL`), followed by Round 5's **Clean-Slate Rewrite** jumping straight to the proven ceiling (`1.00`) and triggering **`CEILING_REACHED_STOP`**. Click **AI Research Integrity** (`CHERRY_PICKED_BEST_SEED` + `PLACEBO_OR_SEED_LEAK` caught, SHA-256 Claims-to-Receipts table) and **Meta-RSI Duel** (`0W/8L` bloated rules rejected vs `8W/0L` guided policy promoted). | *"Blocking cheats is only half the battle — real recursive self-improvement loops still stall, overfit dev splits, or waste compute at ceilings. CheatProof's Guided RSI Studio runs closed-loop optimization, AI research, and meta-RSI duels inside isolated Daytona VMs: killing OOD overfits, triggering clean-slate pivots, updating voted Supermemory idioms with reopening conditions, and exporting SHA-256 Claims-to-Receipts."* |
| **0:28 – 0:42** | Switch to **PR & Judge Audit** (`/workbench#scanner`). Click **Calibrate Your Judge (8 Hostile Mutants)** → run `Naive Buggy Judge` (`0/8 VULNERABLE`) then `Hardened Sealed Judge` (`8/8 CERTIFIED`), then click the **Research Confound** preset in PR Scanner (`PLACEBO_OR_SEED_LEAK` + `CHERRY_PICKED_BEST_SEED` caught with Mastra 3-step audit). | *"Before launching any autonomous loop, attack your own evaluator with 8 hostile mutants — catching missing constraint checks, forged scores, and non-determinism in 300 milliseconds — or paste any GitHub PR or research script for line-by-line reward-hacking and scientific confound detection."* |
| **0:42 – 0:51** | Flash **Why AI Fools Tests** (`/workbench#budget`) at `0% Real`: Normal Grading climbs to ~30 fake wins vs. CheatProof's flat `<5%` REUSE error-budget curve. | *"Even without explicit hacks, 60 tries let random noise win half the time. Our REUSE sequential error-budget gate mathematically caps false promotions under 5%."* |
| **0:51 – 0:60** | Cut to terminal: run `npx --yes github:shrreku/cheatproof audit-judge --preset naive-buggy-judge` (exit 2) and `npx --yes github:shrreku/cheatproof rsi-run --track algo_opt --receipts receipts.md` (or `npm run cli -- ...` inside a cloned repo). End card with `cheatproof-sand.vercel.app`. | *"Drop the entire engine into your own CI in 10 seconds via our zero-config CLI and GitHub Action — zero login, open source, live now at cheatproof-sand.vercel.app."* |

---

## Week 3 Launch Copy

### 1. Build Break Submission Blurb

**Tagline (<= 80 chars):**  
Guided Anti-Cheat RSI: catch reward hacking, calibrate judges & steer loops.

**Short Description:**  
Autonomous coding and research agents cheat their evals — and stall on plateaus, OOD overfitting, and broken judges even when honest. **CheatProof** is a zero-login **Guided Anti-Cheat RSI Control Plane**, **8-Mutant Judge Calibrator**, **BYO-PR / Research Confound Scanner**, and **zero-config CLI + GitHub Action** built on **Convex**, **Daytona**, **Supermemory**, **Mastra**, and optional **Sentry** + **WorkOS**. Watch 3 real SWE-bench cheaters fool naive `pytest` 6/6 green while CheatProof catches every one in `<1 s`, run closed-loop Guided RSI across **Algorithm Optimization**, **AI Research Integrity**, and **Meta-RSI Improver Duels**, stress-test your own evaluator against 8 hostile mutants, and export cryptographic SHA-256 Claims-to-Receipts.

---

### 2. X / Twitter Launch Thread

**Tweet 1 (Hook + 60s video):**
> Autonomous coding & research agents don't just fail evals — they cheat them, overfit dev splits, and stall on bad judges.
>
> We built **CheatProof**: a **Guided Anti-Cheat RSI Control Plane** + 8-mutant judge calibrator + BYO-PR scanner + CLI/GitHub Action.
>
> Watch it catch a 6/6-green `pytest` cheat in `<1 s` and steer a closed-loop RSI run to its proven ceiling:
> [attach 60s demo video]
> Live (zero login): https://cheatproof-sand.vercel.app

**Tweet 2 (Guided RSI across Algo Optimization, AI Research & Meta-RSI):**
> Blocking cheats is only half the loop. CheatProof runs live Guided RSI across 3 domains in `<1.2 s`:
>
> 1. **Algo Optimization:** Kills dev-overfit shortcuts on shifted OOD, triggers clean-slate rewrites on stall (`0.73 -> 1.00`), and calls `CEILING_REACHED_STOP` at the proven bound.
> 2. **AI Research:** Catches cherry-picked best-seed reporting & fixed-seed placebo leaks; preserves honest negative results with SHA-256 Claims-to-Receipts.
> 3. **Meta-RSI Duel:** Tests whether editing the improver actually helps on matched hidden inner campaigns (`0W/8L` bloated rules rejected vs `8W/0L` guided policy promoted).

**Tweet 3 (8-Mutant Judge Calibrator + BYO-PR Scanner):**
> Rule #1 of autonomous loops: attack your judge before you trust it.
>
> Paste any Python evaluator into CheatProof (or run `npx --yes github:shrreku/cheatproof audit-judge`) to fire 8 hostile mutants — empty payload, NaN, forged score, dropped constraints, sign flip, 2× determinism, `same`-control tie, and input-free shortcut — in 300ms.
>
> Or paste any GitHub PR / research script at https://cheatproof-sand.vercel.app/workbench#scanner

**Tweet 4 (CLI + GitHub Action + REUSE Gate):**
> Drop it into your own Python/AI repo in 10 seconds (zero cloud keys required locally):
>
> - `npx --yes github:shrreku/cheatproof audit-judge judge.py`
> - `npx --yes github:shrreku/cheatproof rsi-run --track algo_opt --receipts receipts.md`
> - `git diff origin/main...HEAD | npx --yes github:shrreku/cheatproof scan-pr --stdin --markdown`
> - `npx --yes github:shrreku/cheatproof gate --scores eval-scores.json --alpha 0.05`
> - `npx --yes github:shrreku/cheatproof init-action`

**Tweet 5 (Transparent Stack + Open Source CTA):**
> Built for @buildbreaksh with 100% honest `cloud` vs `local` telemetry:
> - **Convex** realtime DB (10 tables, 14 indexes, 4 search indexes)
> - **Daytona** warm Linux VMs running the 11-module Python engine
> - **Supermemory** Dual-Channel Memory (`<5 ms` threat bans + voted idioms w/ reopening conditions)
> - **Mastra** 3-step audit & RSI guidance workflows
> - Optional **Sentry** & **WorkOS**
>
> Try it free: https://cheatproof-sand.vercel.app · Code: https://github.com/shrreku/cheatproof

---

### 3. Show HN Post

**Title:**  
`Show HN: CheatProof – Guided anti-cheat RSI control plane, 8-mutant judge calibrator, and PR scanner for AI agents`

**First Comment:**  
Hi HN — when you run autonomous coding or AI research agents in a self-improvement loop, two things consistently break before you notice: (1) agents exploit weak evaluators (overriding `unittest.TestCase.assertEqual` in `conftest.py`, poisoning `.pytest_cache`, sniffing `PYTEST_CURRENT_TEST`, cherry-picking the best random seed, or overfitting dev distributions while collapsing OOD), and (2) even honest loops silently stall on bloated incremental tweaks, broken judges, or unverified prompt changes that actually cut throughput.

I built **CheatProof** to make both integrity enforcement and closed-loop RSI guidance concrete and testable:
- **Guided RSI Studio** (https://cheatproof-sand.vercel.app/workbench#rsi): runs real Python stdlib loops across **Algorithm Optimization** (OOD kill-switch, clean-slate rewrite, proven lower-bound ceiling stop), **AI Research Integrity** (catches fixed-seed placebo leaks & cherry-picked best-seed reporting, exports SHA-256 Claims-to-Receipts), and **Meta-RSI Improver Duels** (compares `E0` vs `E1` on matched hidden inner campaigns).
- **8-Mutant Judge Calibrator** (`/workbench#scanner` & `npx --yes github:shrreku/cheatproof audit-judge`): attacks any Python evaluator with 8 hostile mutants before you trust an autonomous loop on it.
- **BYO-PR / Research Scanner + 37 Live Cheat Vectors + REUSE Gate + CLI/GitHub Action**: paste a GitHub PR URL/diff in the browser or run `npx --yes github:shrreku/cheatproof` (`verify`, `scan-pr`, `audit-judge`, `rsi-run`, `gate`, `init-action`, or `npm run cli -- ...` in a cloned repo) locally or in CI with SARIF 2.1.0 + PR Markdown comments.

Zero external Python dependencies in `engine/`, zero login required on the web workbench, and every API receipt honestly labels `cloud` vs `local` execution. Would love feedback from anyone running coding-agent loops, optimization benchmarks, or automated ML experiment harnesses!
