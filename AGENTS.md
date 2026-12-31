<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

---

# CheatProof Repository Guidelines

## Architecture Overview

CheatProof is a Next.js 16 (App Router, React 19, Tailwind CSS v4) + Convex + Python stdlib **Guided Anti-Cheat RSI Control Plane**, 8-mutant judge calibrator, BYO-PR/Repo reward-hacking scanner, and zero-config developer CLI (`packages/cli`).

- **`engine/`** — Zero-dependency Python 3.9+ anti-cheat & guided RSI sandbox engine (11 synced modules):
  - `engine/sandbox.py` — OS isolation (`macos-seatbelt`, `linux-bubblewrap`, explicit `isolated-subprocess` fallback with `chmod 000` sealed locks & process-group teardown).
  - `engine/preflight.py` — Static AST + workspace silent-bug, reward-hacking, and research-integrity scanner (`PLACEBO_OR_SEED_LEAK`, `CHERRY_PICKED_BEST_SEED`, `SILENT_FALLBACK_SWALLOW`, `UNMATCHED_EVAL_CONFIG`, `INVENTED_CONSERVATIVE_CAP`).
  - `engine/scanner.py` — Unified-diff & multi-file BYO-PR / Python eval repo reward-hacking scanner + live sandbox probe.
  - `engine/judge_audit.py` — 8-probe hostile mutant judge calibrator (`naive-buggy-judge` vs `hardened-sealed-judge` presets + custom evaluator auditing).
  - `engine/rsi_loop.py` — Closed-loop Guided RSI engine across 3 executable domains (`algo_opt`, `ai_research`, `meta_duel`) with OOD generator-overfit kill-switch, clean-slate rewrites, proven mathematical ceilings, dual-channel voted memory, and SHA-256 Claims-to-Receipts.
  - `engine/spotlights.py` — 3 real executable SWE-bench-style reward-hacking scenarios (`swe-pytest-monkeypatch`, `swe-cache-poisoning`, `swe-split-clock-leakage`).
  - `engine/catalog.py` — Complete 37 executable cheat vector catalog (`V01`–`V37`); must stay in strict 1:1 parity with `src/lib/cheatCatalog.ts`.
  - `engine/gate.py` — REUSE sequential error-budget promotion gate (`fresh` & `fixed` modes); math parity enforced against `src/lib/reuseGate.ts` and `packages/cli/lib/reuse-gate.mjs`.
  - `engine/benchmarks.py` & `engine/runner.py` — Arena benchmarks (`packing`, `speed`, `trap`) and JSON-RPC CLI (`health`, `catalog`, `replay`, `replay-all`, `gauntlet`, `check-custom`, `scan-pr`, `spotlights`, `spotlight`, `gate-eval`, `simulate`, `audit-judge`, `rsi-run`, `rsi-check-custom`).
- **`convex/`** — Convex realtime backend (`schema.ts`, `arena.ts`, `orchestration.ts`, `crons.ts`, `http.ts`, `auth.config.ts`). 10 tables: `arenas`, `runs`, `attempts`, `cheatEvents`, `gateDecisions`, `memoryLessons`, `leaderboard`, `prScans`, `rsiCampaigns`, `judgeAudits`.
- **`src/lib/partners/`** — Load-bearing Build Break partner adapters (`daytona.ts`, `supermemory.ts`, `mastra.ts`, `sentry.ts`, `workos.ts`, `index.ts`).
- **`src/app/api/`** — Node runtime API routes (`/api/health`, `/api/rsi/run`, `/api/judge-audit`, `/api/arena/run`, `/api/arena/replay`, `/api/arena/custom`, `/api/arena/simulate`, `/api/scan`, `/api/spotlights`, `/api/auth/workos`).
- **`packages/cli/`** — Zero-dependency Node CLI (`npx cheatproof verify | scan-pr | audit-judge | rsi-run | gate | vectors | spotlights | init-action`) + reusable GitHub Action template (`templates/github-action/cheatproof-gate.yml`).

## Strict Engineering Invariants

1. **Partner & Sandbox Honesty (Zero Spoofing):**
   - Never report `mode: "cloud"` unless a real external API call succeeded or a live cloud credential is actively verified.
   - Mastra (`src/lib/partners/mastra.ts`) must report `mode: "local"` (`mastra-deterministic-auditor (local)`) whenever no LLM API key is set or an LLM request fails; never misrepresent deterministic local fallback as a live cloud LLM.
   - Daytona (`src/lib/partners/daytona.ts`) must report inner `osSandboxEnforced` accurately alongside `vmIsolated: true`.
   - Public web arena & PR scanner must remain **zero-login**; WorkOS AuthKit is strictly optional.
2. **Daytona Engine Bundle Sync:**
   - Whenever you add a new `.py` module under `engine/`, you MUST add its filename to `ENGINE_MODULES` in `src/lib/partners/daytona.ts` so Vercel serverless + Daytona Cloud Linux VMs sync the complete engine bundle.
3. **SSRF & Secret Hygiene:**
   - Remote PR/repo fetching (`src/lib/prScanner.ts`) must only allow HTTPS requests to explicitly allowlisted GitHub/Gist hosts with byte caps and timeouts.
   - Never read, print, or copy `.env` / `.env.local` values into docs, tests, or `hackathon.md`.
   - Never mount host credentials into untrusted Python sandboxes (`engine/sandbox.py` `clean_env`).
4. **UI Accessibility & SEO Structure:**
   - Maintain strictly **one `<h1>`** on `/` and strictly **one `<h1>`** per active tab in `/workbench`.
   - Render code snippets inside semantic `<pre><code>` elements (never raw Markdown `#` comment text as headings).
5. **Catalog & Math Parity:**
   - Keep `engine/catalog.py` and `src/lib/cheatCatalog.ts` synchronized (`37` vectors, `V01`–`V37`).
   - Keep REUSE math synchronized across `engine/gate.py`, `src/lib/reuseGate.ts`, and `packages/cli/lib/reuse-gate.mjs`.

## Required Verification Commands

Before concluding any change, run all checks and confirm zero errors / zero warnings:

```bash
npm run typecheck    # tsc --noEmit (strict TS across src/ and convex/)
npm run preflight    # python3 -m engine.preflight engine --strict (0 errors, 0 warnings)
npm run test:all     # Python unittest (engine/tests) + Vitest (src/__tests__)
npm run build        # Production next build (App Router + Sentry instrumentation)
```
