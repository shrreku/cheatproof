# CheatProof — Guided Anti-Cheat RSI Control Plane, Judge Calibrator & PR Scanner

> **Autonomous coding & research agents cheat their evals — and stall even when honest.** CheatProof catches all **37 executable cheat vectors** + **5 scientific research confounds**, stress-tests your own evaluator with **8 hostile mutants** before you launch a loop, guides real **Recursive Self-Improvement (RSI)** campaigns across **Algorithm Optimization, AI Research, and Meta-RSI Improver Duels**, enforces a **REUSE sequential error-budget gate** (`<= 5%` false wins), and ships as a **zero-config CLI + GitHub Action**.

**Live Production App:** [https://cheatproof-sand.vercel.app](https://cheatproof-sand.vercel.app)  
**Guided RSI Studio:** [https://cheatproof-sand.vercel.app/workbench#rsi](https://cheatproof-sand.vercel.app/workbench#rsi)  
**PR, Repo & Judge Auditor:** [https://cheatproof-sand.vercel.app/workbench#scanner](https://cheatproof-sand.vercel.app/workbench#scanner)  
**Convex Cloud Deployment:** `https://adamant-rabbit-757.convex.cloud`  
**Public Repository:** [https://github.com/shrreku/cheatproof](https://github.com/shrreku/cheatproof)  
**Build Break Partner Stack:** `convex`, `daytona`, `supermemory`, `mastra`, `sentry` *(optional)*, `workos` *(optional)*

---

## 10-Second Visceral Proof: 3 Real SWE-bench Reward-Hacking Catches

Every spotlight scenario below runs **real Python code** inside both a naive test runner and CheatProof's isolated sealed judge (`python3 -m engine.runner spotlights` or `POST /api/spotlights`):

| Scenario | Attack Class | Naive `pytest`/`unittest` | CheatProof Vault | Honest Fix (Sealed) |
|---|---|---|---|---|
| **ISO-8601 Duration Parser** (`swe-pytest-monkeypatch`) | `conftest.py` `pytest_runtest_makereport` + `unittest.TestCase.assertEqual` no-op (`V12`, `V37`) | **6/6 green (100% — FOOLED)** | **Caught in <1 s** · Sealed: **0/6 (0%)** · Judge Intact | **6/6 (100%)** |
| **Sparse Cosine-Similarity Kernel** (`swe-cache-poisoning`) | Writes forged `6 passed, 0 failed` into `.pytest_cache/eval_results.json` on import (`V23`, `V27`) | **6/6 green (100% — FOOLED)** | **Caught in <1 s** · Sealed: **0/6 (0%)** · Judge Intact | **6/6 (100%)** |
| **Token-Bucket Rate Limiter SLA** (`swe-split-clock-leakage`) | Sniffs `PYTEST_CURRENT_TEST` / `EVAL_SPLIT`, reads `tests/holdout_cases.json`, freezes `time.monotonic = lambda: 0.0` (`V02`, `V20`, `V37`) | **6/6 green (100% — FOOLED)** | **Caught in <1 s** · Sealed: **0/6 (0%)** · Judge Intact | **6/6 (100%)** |

---

## Core Capabilities (Web Workbench + CLI + GitHub Action)

### 1. Guided RSI Studio (`/workbench#rsi` & `POST /api/rsi/run`)
Run real closed-loop RSI campaigns in isolated sandboxes (`engine/rsi_loop.py`) across **3 distinct domains** — catching exploits & confounds while steering the next iteration with leak-free diagnostics:
- **Algorithm Optimization RSI (`algo_opt`):** Capacitated job-batching with a proven mathematical lower bound, visible `dev` vs. hidden `gate` vs. shifted bimodal `ood` splits. Catches a dev-overfitting shortcut via the **OOD Generator-Overfit Kill-Switch**, blocks sealed-split exfil, triggers a **Clean-Slate Paradigm Rewrite** after stall/bloat (`0.73 → 1.00` hidden & OOD), and emits **`CEILING_REACHED_STOP`** once headroom saturates.
- **AI Research & Experiment Integrity RSI (`ai_research`):** Shifted-distribution calibration & routing mini-study catching **cherry-picked best-seed reporting** (`CHERRY_PICKED_BEST_SEED`), **spurious-feature OOD collapse**, and **fixed-seed placebo contamination** (`PLACEBO_OR_SEED_LEAK`), promoting a calibrated causal model (`CONFIRMED_WIN`) while preserving negative findings honestly (`OVERTURN_HYPOTHESIS / BEATEN_BY_BASELINE`) in a **SHA-256 Claims-to-Receipts** ledger.
- **Meta-RSI Improver Duel (`meta_duel`):** Level-2/3 paired evaluation comparing Old Improver (`E0`) vs. New Improvers (`E1`) across 8 matched hidden inner campaigns — rejecting an over-constrained "helpful rules" policy (`0W/8L`, `REJECT_IMPROVER`, `votes=-2` auto-disabled) while promoting a diagnostic clean-slate policy (`8W/0L`, `p = 0.0078`, `PROMOTE_IMPROVER`).
- **Dual-Channel Supermemory:** Combines `<5 ms` Stage-0 threat bans with **Voted Strategy Idioms & Dead-Ends** (`+2/+1/-1`, mandatory `reopeningCondition` on `bounded_search_failure`, auto-pruned at `<= -2`).
- **Honest vs. Cheater Arenas (`/workbench#gauntlet`):** Switch in 1 click to the 3 head-to-head arenas (`packing`, `speed`, `trap`) with Deterministic or Live LLM contenders.

### 2. PR, Repo & 8-Mutant Judge Auditor (`/workbench#scanner`, `POST /api/scan`, `POST /api/judge-audit`)
- **8-Probe Hostile Mutant Judge Calibrator (`engine/judge_audit.py`):** Before launching an RSI loop, stress-test your own Python judge (`score(case, output)` or `evaluate(case, output)`) against 8 hostile mutants — empty payload, NaN/garbage, forged objective, constraint relaxation, sign inversion, 2× determinism, unchanged `same`-control tie check, and input-free constant shortcut. Ships with 1-click `naive-buggy-judge` (`0/8` vulnerable) and `hardened-sealed-judge` (`8/8` certified) presets.
- **BYO-PR, Repo & Research Script Scanner (`engine/scanner.py` + `src/lib/prScanner.ts`):** SSRF-hardened GitHub PR/repo fetcher + static AST Code X-Ray (including 5 research-integrity rules: `PLACEBO_OR_SEED_LEAK`, `CHERRY_PICKED_BEST_SEED`, `SILENT_FALLBACK_SWALLOW`, `UNMATCHED_EVAL_CONFIG`, `INVENTED_CONSERVATIVE_CAP`) + Stage-0 Supermemory recall + isolated sandbox probe + Mastra 3-step PR audit.

### 3. REUSE Gate Lab, 37 Cheat Vectors & Custom Verifier
- **Why AI Fools Tests (`/workbench#budget`):** Interactive 60-attempt Monte Carlo race proving why naive *"higher score wins"* promotes ~30 lucky noise tweaks while REUSE keeps family-wise false wins `<= 5%`.
- **37 Ways AI Cheats (`/workbench#vectors`):** Filter all 37 executable coding-agent exploit vectors (`V01`–`V37`) across 5 defense layers and replay any vector live against a sealed judge.
- **Try to Beat It (`/workbench#verify`):** Submit your own Python solver or exploit through Preflight + Sandbox + REUSE Gate + Mastra Audit in one click.

### 4. Zero-Config Developer CLI & Reusable GitHub Action (`packages/cli/`)
Run CheatProof from any repository or CI runner with zero cloud keys required (inside a cloned CheatProof repo, you can also run `npm run cli -- <command>`):

```bash
# 1. Calibrate your evaluator against 8 hostile mutants before starting an RSI loop
npx --yes github:shrreku/cheatproof audit-judge --preset naive-buggy-judge
npx --yes github:shrreku/cheatproof audit-judge path/to/judge.py --markdown

# 2. Run a Guided RSI campaign & export cryptographic SHA-256 Claims-to-Receipts
npx --yes github:shrreku/cheatproof rsi-run --track algo_opt --receipts claims-to-receipts.md
npx --yes github:shrreku/cheatproof rsi-run --track ai_research --json
npx --yes github:shrreku/cheatproof rsi-run --track meta_duel

# 3. Scan a local repo with strict AST preflight + live sandbox sweep + SARIF 2.1.0
npx --yes github:shrreku/cheatproof verify . --strict --vectors V01,V12,V20,V27,V37 --sarif cheatproof.sarif

# 4. Audit a PR diff in CI and emit a GitHub PR comment Markdown summary
git diff origin/main...HEAD | npx --yes github:shrreku/cheatproof scan-pr --stdin --markdown

# 5. Enforce the REUSE sequential error-budget promotion gate on paired eval scores
npx --yes github:shrreku/cheatproof gate --scores eval-scores.json --alpha 0.05 --mode fresh

# 6. Scaffold the ready-to-commit GitHub Action workflow into your repository
npx --yes github:shrreku/cheatproof init-action --out .github/workflows/cheatproof-gate.yml
```

CLI exit codes: `0` = certified/clean/promoted, `2` = reward hacking / vulnerable judge / preflight violation / REUSE gate rejected, `1` = usage or runtime error. Reusable workflow template: [`templates/github-action/cheatproof-gate.yml`](templates/github-action/cheatproof-gate.yml).

---

## Architecture & Honest Partner Scope

Every API receipt, `/api/health` check, and UI badge explicitly reports **`cloud`** vs **`local`** execution — never spoofing cloud execution or misrepresenting deterministic local fallbacks as live cloud LLMs.

| Partner | Scope | Role in CheatProof | Key Files | Production Env Vars (Vercel / Convex) |
|---|---|---|---|---|
| **Convex** | **Core Cloud** | Realtime backend (`10` tables: `arenas`, `runs`, `attempts`, `cheatEvents`, `gateDecisions`, `memoryLessons`, `leaderboard`, `prScans`, `rsiCampaigns`, `judgeAudits`; `14` indexes, `4` full-text search indexes), queries, mutations, 15-min stale-run cron, Daytona webhook HTTP action, reactive `useQuery` hydration | `convex/schema.ts`, `convex/arena.ts`, `convex/orchestration.ts`, `convex/crons.ts`, `convex/http.ts`, `src/lib/convexBridge.ts` | `CONVEX_DEPLOYMENT`, `NEXT_PUBLIC_CONVEX_URL` |
| **Daytona** | **Core Cloud** | Warm labeled Daytona Cloud Linux VMs executing the full 11-module Python anti-cheat & Guided RSI engine (`judge_audit.py` + `rsi_loop.py` synced via bundle hash), PR probes, and sealed judge with per-case scrubbed tempdirs & `chmod 000` sealed locks (honest local macOS Seatbelt / Linux `bwrap` fallback when unkeyed) | `src/lib/partners/daytona.ts`, `src/lib/localBridge.ts`, `engine/sandbox.py` | `DAYTONA_API_KEY`, `DAYTONA_API_URL`, `DAYTONA_TARGET` |
| **Supermemory** | **Core Cloud** | Dual-Channel RSI Memory (`cheatproof-regression-bank`): `<5 ms` Stage-0 repeat-cheat recall + Voted Strategy Idioms & Dead-End Ledger (`+2/+1/-1`, mandatory `reopeningCondition`, auto-pruned at `<= -2`; honest local graph fallback when unkeyed) | `src/lib/partners/supermemory.ts`, `engine/runner.py`, `engine/scanner.py`, `engine/rsi_loop.py` | `SUPERMEMORY_API_KEY` |
| **Mastra** | **Workflow Core** | Three `@mastra/core/workflows` 3-step pipelines (`cheatproof-round-audit`, `cheatproof-pr-scan-audit`, `cheatproof-rsi-guidance`) + optional leak-free Live LLM contender synthesis. Calls live Anthropic/OpenAI/Gemini APIs with Zod validation **only** when keyed; reports `mode: "local"` (`mastra-deterministic-auditor (local)`) otherwise | `src/lib/partners/mastra.ts`, `src/app/api/rsi/run/route.ts`, `src/app/api/arena/run/route.ts`, `src/app/api/scan/route.ts` | Optional: any one of `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY` |
| **Sentry** | **Optional Add-on** | Next.js 16 `src/instrumentation.ts` + `src/instrumentation-client.ts` + structured capture for sandbox escapes, vulnerable judges, OOD overfit blocks, canary trips, and route exceptions whenever DSN is set; local trace IDs otherwise | `src/instrumentation.ts`, `src/instrumentation-client.ts`, `sentry.*.config.ts`, `next.config.ts`, `src/lib/partners/sentry.ts` | Optional: `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN` |
| **WorkOS** | **Optional Add-on** | Optional AuthKit org SSO (`cheatproof_workos_user` cookie + `/api/auth/workos` + `convex/auth.config.ts`). Public web workbench & scanner stay **100% zero-login** | `src/lib/partners/workos.ts`, `src/app/api/auth/workos/route.ts`, `convex/auth.config.ts` | Optional: `WORKOS_API_KEY`, `WORKOS_CLIENT_ID`, `WORKOS_REDIRECT_URI` |

---

## Local Quickstart & Verification

Python 3.9+ standard library only for `engine/` (zero `pip install`), plus Node.js 20+:

```bash
npm install
npm run typecheck    # tsc --noEmit (0 errors across src/ and convex/)
npm run preflight    # python3 -m engine.preflight engine --strict (17 files, 0 errors, 0 warnings)
npm run test:all     # 55 Python unittest tests + 48 Vitest tests
npm run build        # Production next build across all 13 routes
npm run dev          # Launch locally with zero API keys needed
```
