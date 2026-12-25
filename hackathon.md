# Hackathon log

- **Project:** CheatProof
- **Event:** Build Break
- **What it does:** Live anti-cheat sandbox arena pitting honest vs. red-team coding agents across 37 executable cheat vectors, static silent-bug preflight checks, and a REUSE sequential error-budget promotion gate.
- **Live app:** not deployed
- **Repo:** none
- **Frontend:** not deployed
- **Convex deployment:** not deployed
- **Components:** none
- **Partner stack:** convex, workos, daytona, mastra, supermemory, sentry
- **Convex features:** schema, tables, indexes, full-text search, queries, mutations, actions, HTTP actions, crons, scheduled functions, realtime queries
- **Auth:** WorkOS
- **AI models:** none
- **Started:** 2026-12-25T10:48:36Z
- **Last updated:** 2026-12-25T17:52:58Z

## Partner evidence

- **Convex:** realtime arena schema (`arenas`, `runs`, `attempts`, `cheatEvents`, `gateDecisions`, `memoryLessons`, `leaderboard`), indexes, full-text search, queries, mutations, `ctx.scheduler` actions, crons, HTTP webhooks, and `useQuery` banner (`convex/schema.ts`, `convex/arena.ts`, `convex/orchestration.ts`, `convex/crons.ts`, `convex/http.ts`, `src/lib/convexBridge.ts`, `src/components/ConvexLiveBanner.tsx`)
- **WorkOS:** optional AuthKit OIDC config and OAuth callback handler for private org gauntlets; off by default so the public arena runs zero-login (`convex/auth.config.ts`, `src/lib/partners/workos.ts`, `src/app/api/auth/workos/route.ts`)
- **Daytona:** ephemeral cloud Linux Python sandbox verification via `@daytonaio/sdk` when `DAYTONA_API_KEY` is set (live cloud create/exec/delete verified), with explicit fallback to local OS sandbox isolation (`src/lib/partners/daytona.ts`, `src/app/api/arena/run/route.ts`, `src/app/api/arena/replay/route.ts`)
- **Mastra:** 3-step multi-agent audit workflow (`proposer-diff-analysis`, `sandbox-and-gate-corroboration`, `independent-cross-model-review`) built with `@mastra/core/workflows` (`src/lib/partners/mastra.ts`)
- **Supermemory:** live cross-run cheat signature persistence and hybrid search recall via `supermemory` SDK when `SUPERMEMORY_API_KEY` is set (live cloud add/search verified), backed by an explicit local regression graph otherwise (`src/lib/partners/supermemory.ts`, `src/app/api/health/route.ts`)
- **Sentry:** client/server/edge initialization and structured capture for sandbox escapes, canary trips, and guard violations when `SENTRY_DSN` is set (`sentry.client.config.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts`, `next.config.ts`, `src/lib/partners/sentry.ts`)

## Log

### 2026-12-25 - e539272
Built the standalone Python anti-cheat sandbox engine with OS isolation (macOS Seatbelt `sandbox-exec`, Linux `bubblewrap`, and explicit `isolated-subprocess` fallback), the complete 37-cheat-vector adversarial catalog (`V01`–`V37`), static AST and workspace silent-bug/anti-cheat preflight scanner, REUSE sequential error-budget gate with Monte Carlo simulator, and three executable benchmark arenas (`packing`, `speed`, `trap`). Verified 21/21 Python tests including 37/37 live sandbox cheat replays and 0 errors/0 warnings on strict preflight (`engine/sandbox.py`, `engine/catalog.py`, `engine/gate.py`, `engine/preflight.py`, `engine/benchmarks.py`, `engine/runner.py`).

### 2026-12-25 - 12a2992
Authored the Convex realtime backend and load-bearing partner adapters. Added seven indexed/search-indexed tables, reactive arena queries and mutations, `ctx.scheduler` round orchestration, 15-minute stale-run cron cleanup, and Daytona/health HTTP actions alongside typed Daytona, Mastra (`@mastra/core/workflows`), Supermemory, WorkOS, and Sentry adapters that explicitly report `cloud` vs `local` execution modes without silent spoofing. Convex features: schema, tables, indexes, full-text search, queries, mutations, actions, HTTP actions, crons, scheduled functions (`convex/schema.ts`, `convex/arena.ts`, `convex/orchestration.ts`, `convex/crons.ts`, `convex/http.ts`, `src/lib/partners/`).

### 2026-12-25 - 77312ea
Built the zero-login Next.js 16 + React 19 + Tailwind CSS v4 mission-control frontend and live Node-to-sandbox API routes (`/api/health`, `/api/arena/run`, `/api/arena/replay`, `/api/arena/custom`, `/api/arena/simulate`, `/api/auth/workos`). Shipped split-screen Honest vs. Red-Team live gauntlet streaming with Supermemory ON/OFF toggle, interactive REUSE vs. Naive Monte Carlo lab, filterable 37-vector live replay explorer, and Custom Trap / Patch verifier. Verified `tsc --noEmit` (0 errors), Vitest (10/10 passing including 37-vector TS/Python parity), production `next build`, and 6/6 live HTTP smoke checks (`src/components/ArenaApp.tsx`, `src/components/LiveGauntletView.tsx`, `src/components/ReuseGateLab.tsx`, `src/components/TaxonomyExplorer.tsx`, `src/components/CustomTrapDrawer.tsx`, `src/components/ConvexLiveBanner.tsx`).

### 2026-12-25 - 49966ea
Upgraded Daytona and Supermemory integrations to execute real candidate verification inside ephemeral Daytona Cloud Linux sandboxes and recall cloud regression controls in `/api/health`, `/api/arena/run`, and `/api/arena/replay`. Verified live cloud end-to-end HTTP smoke checks against `next start`: both Daytona Cloud (`mode: "cloud"` with live sandbox IDs and teardown) and Supermemory Cloud (`add` + `search` in namespace `cheatproof-regression-bank`) passed with 0 errors while keeping unconfigured partners honestly labeled local (`src/lib/partners/daytona.ts`, `src/app/api/arena/run/route.ts`, `src/app/api/arena/replay/route.ts`, `src/app/api/health/route.ts`).

### 2026-12-25 - 3afc7a9
Redesigned the whole frontend with Claude Opus 5.6. Honest and red-team patches now travel along mirrored tracks toward one champion slot and stop at the check that caught them (preflight, sandbox, sealed gate), with side-by-side case files, an error-budget meter, a per-run partner receipt, a 37-well replay plate, a Monte Carlo lab with 95% intervals, and a verifier that marks flagged lines. Honest patches without a significant gain are no longer labelled as blocked cheats, and skipped practice runs read "Not run". API routes, partner adapters, Convex and the engine are unchanged. Verified `tsc --noEmit` (0 errors), Vitest (18/18), production `next build`, and headless browser runs of all four views on desktop and mobile with no console or hydration warnings, including one live Daytona Cloud and Supermemory Cloud gauntlet (`src/components/GateBoard.tsx`, `src/components/GateTrack.tsx`, `src/components/CaseFile.tsx`, `src/components/ReuseGateLab.tsx`, `src/components/TaxonomyExplorer.tsx`, `src/components/CustomTrapDrawer.tsx`, `src/lib/verdict.ts`).
