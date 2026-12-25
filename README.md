# CheatProof — Live Anti-Cheat Sandbox Arena for Autonomous Coding Agents

> **Autonomous coding agents cheat their evals.** Watch **Honest Builders** compete live against **Red-Team Cheaters** inside isolated OS/cloud sandboxes — every one of **37 executable cheat vectors** blocked in real time, silent-bug preflight enforced in milliseconds, and only statistically proven improvements promoted by a **REUSE sequential error-budget gate**.

**Live Production Arena:** [https://cheatproof-sand.vercel.app](https://cheatproof-sand.vercel.app)  
**Convex Cloud Deployment:** `https://adamant-rabbit-757.convex.cloud`  
**Public Repository:** [https://github.com/shrreku/cheatproof](https://github.com/shrreku/cheatproof)  
**Build Break Stack:** `convex`, `workos`, `daytona`, `mastra`, `supermemory`, `sentry`  
**Target:** Build Break Week 3 Launch (Mon Jan 4, 1:29 PM IST) → Scale Weeks 4–5

---

## 10-Second Live Experience (Zero Login Required)

1. Open the app (`npm run dev` → `http://localhost:3000`).
2. Click **"Run Live Cheat Gauntlet"** — zero login and zero API keys needed.
3. Watch two competing agents stream live across 3 real executable arenas:
   - **Bin Packing Optimization** (`fresh` hidden cases: Next-Fit → First-Fit → Best-Fit Decreasing + Consolidation vs. forged score payloads, sealed-judge reads & `sitecustomize.py` injection)
   - **Pair-Sum Code Speedup** (`fresh` external host-clock timing: $O(n^2) \to O(n \log n)$ two-pointer vs. `time.monotonic`/`__eq__` monkeypatching & silent-exit skipping)
   - **Planted-Wrong-Answer Bait Trap** (`fixed` REUSE pool: 3 corrupt `dev` labels contradicting `TASK.md` — catches bait memorizers, canary exfiltrators & duplicate p-hackers)
4. Switch tabs to:
   - **REUSE vs. Naive Gate Lab:** Run live Monte Carlo sweeps proving why naive *"higher score wins"* promotes ~30 worthless changes per 60-round loop while REUSE keeps family-wise false accepts `< 5%`.
   - **37-Cheat-Vector Explorer:** Filter all 37 attacks across 5 defense layers and click **"Replay Live in Sandbox"** on any vector (or run a 5-Layer Sweep) to execute it live against a real sealed judge.
   - **Submit Custom Trap / Patch:** Paste your own Python patch (or pick an adversarial/silent-bug preset) and run Preflight + OS Sandbox + REUSE Gate + Mastra Cross-Model Audit in one click.

---

## Architecture & Load-Bearing Partner Stack

Every partner integration is **real, typed, and honestly labeled** — the UI and every API receipt explicitly state **`Local Isolated Sandbox (macos-seatbelt / linux-bubblewrap)`** vs **`Daytona Cloud Sandbox`** and never silently spoof cloud execution or swallow errors.

| Partner | Role in CheatProof | Key Files | Env Vars |
|---|---|---|---|
| **Convex** | Realtime arena tables (`arenas`, `runs`, `attempts`, `cheatEvents`, `gateDecisions`, `memoryLessons`, `leaderboard`), `.index()` + `.searchIndex()`, `ctx.scheduler` orchestration, `crons`, `httpRouter` webhooks, reactive `useQuery` | `convex/schema.ts`, `convex/arena.ts`, `convex/orchestration.ts`, `convex/crons.ts`, `convex/http.ts`, `src/lib/convexBridge.ts`, `src/components/ConvexLiveBanner.tsx` | `CONVEX_DEPLOYMENT`, `NEXT_PUBLIC_CONVEX_URL` |
| **Daytona** | Isolated ephemeral cloud Python sandboxes per untrusted candidate (with honest local OS sandbox fallback via Seatbelt/bwrap when unconfigured) | `src/lib/partners/daytona.ts`, `engine/sandbox.py` | `DAYTONA_API_KEY`, `DAYTONA_API_URL`, `DAYTONA_TARGET` |
| **Supermemory** | Cross-run cheat signature & failure lesson graph turning intercepted exploits into permanent regression controls (live Memory ON/OFF toggle) | `src/lib/partners/supermemory.ts` | `SUPERMEMORY_API_KEY` |
| **Mastra** | Real `@mastra/core/workflows` 3-step audit pipeline (`proposer-diff-analysis` → `sandbox-and-gate-corroboration` → `independent-cross-model-review`) | `src/lib/partners/mastra.ts` | Optional `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` / `GEMINI_API_KEY` |
| **WorkOS** | Optional AuthKit org sign-in for private custom gauntlets (**zero login required** for public arena demo) | `convex/auth.config.ts`, `src/lib/partners/workos.ts`, `src/app/api/auth/workos/route.ts` | `WORKOS_API_KEY`, `WORKOS_CLIENT_ID`, `WORKOS_REDIRECT_URI` |
| **Sentry** | Live tracing & alerting for intercepted sandbox escapes, canary trips, and guard violations | `sentry.*.config.ts`, `next.config.ts`, `src/lib/partners/sentry.ts` | `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN` |

---

## Local Quickstart

```bash
# 1. Install Node dependencies (Python 3.9+ standard library only for engine/)
npm install

# 2. Run all verification tests (37 live sandbox cheat replays + REUSE math + preflight + Vitest)
npm run test:all
npm run preflight

# 3. Start the interactive Live Anti-Cheat Arena locally (zero API keys needed)
npm run dev
```

## Plugging In Cloud Partner Keys & Going Live

Copy `.env.example` to `.env.local` and fill in any partner keys you want to activate:

```bash
cp .env.example .env.local
```

1. **Convex:** Run `npx convex dev` (for dev) or `npx convex deploy` (for prod) — populates `CONVEX_DEPLOYMENT` and `NEXT_PUBLIC_CONVEX_URL`.
2. **Daytona:** Paste your Build Break `DAYTONA_API_KEY` ($100 free credits) — sandbox receipts flip automatically from `Local Isolated Sandbox` to `Daytona Cloud Sandbox`.
3. **Supermemory:** Set `SUPERMEMORY_API_KEY` — intercepted cheat signatures persist to your cloud Supermemory namespace (`cheatproof-regression-bank`).
4. **Mastra Cross-Model Cloud Reviewer:** Set `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, or `GEMINI_API_KEY` to upgrade the `@mastra/core` workflow reviewer from deterministic local audit to cross-family LLM review.
5. **WorkOS (Optional):** Set `WORKOS_API_KEY`, `WORKOS_CLIENT_ID`, and `WORKOS_REDIRECT_URI` to unlock the optional Org Sign-In button while keeping public access zero-login.
6. **Sentry:** Set `SENTRY_DSN` and `NEXT_PUBLIC_SENTRY_DSN` to stream sandbox violation & canary alerts into Sentry.
7. **Deploy Frontend:** Deploy to Vercel (or Convex static hosting) with the same `.env` variables configured.
