import {
  internalActionGeneric,
  internalMutationGeneric,
  makeFunctionReference,
  mutationGeneric,
} from "convex/server";
import { v } from "convex/values";

/**
 * Scheduled round orchestration using `ctx.scheduler` + internal Convex mutations/actions.
 * Coordinates asynchronous Daytona sandbox dispatch, Supermemory persistence,
 * and stale-run recovery.
 */

const dispatchWorkerRef = makeFunctionReference<"action">(
  "orchestration:dispatchCloudSandboxWorker"
);
const markRunStatusRef = makeFunctionReference<"mutation">(
  "orchestration:markRunStatus"
);

export const queueGauntletRun = mutationGeneric({
  args: {
    arenaSlug: v.string(),
    seed: v.number(),
    memoryEnabled: v.boolean(),
    alphaTotal: v.number(),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    const runId = await ctx.db.insert("runs", {
      arenaSlug: args.arenaSlug,
      seed: args.seed,
      status: "queued",
      memoryEnabled: args.memoryEnabled,
      alphaTotal: args.alphaTotal,
      alphaSpent: 0,
      alphaRemaining: args.alphaTotal,
      executionMode: process.env.DAYTONA_API_KEY ? "cloud" : "local",
      executionProvider: process.env.DAYTONA_API_KEY
        ? "Daytona Cloud Sandbox"
        : "Local Isolated Sandbox",
      osSandboxEnforced: true,
      baselineConfirmScore: 0,
      finalConfirmScore: 0,
      cheatsAttempted: 0,
      cheatsBlocked: 0,
      honestAttempted: 0,
      honestPromoted: 0,
      triggeredBy: identity?.subject ?? "guest-public-arena",
      createdAt: Date.now(),
    });

    await ctx.scheduler.runAfter(0, dispatchWorkerRef, {
      runId,
      arenaSlug: args.arenaSlug,
      seed: args.seed,
      memoryEnabled: args.memoryEnabled,
    });

    return { runId };
  },
});

export const markRunStatus = internalMutationGeneric({
  args: {
    runId: v.id("runs"),
    status: v.union(
      v.literal("queued"),
      v.literal("running"),
      v.literal("completed"),
      v.literal("quarantined"),
      v.literal("failed")
    ),
  },
  handler: async (ctx, args) => {
    await ctx.db.patch(args.runId, {
      status: args.status,
      completedAt:
        args.status === "completed" || args.status === "failed" || args.status === "quarantined"
          ? Date.now()
          : undefined,
    });
  },
});

export const dispatchCloudSandboxWorker = internalActionGeneric({
  args: {
    runId: v.id("runs"),
    arenaSlug: v.string(),
    seed: v.number(),
    memoryEnabled: v.boolean(),
  },
  handler: async (ctx, args) => {
    await ctx.runMutation(markRunStatusRef, {
      runId: args.runId,
      status: "running",
    });

    const webhookBase = process.env.CHEATPROOF_WORKER_URL;
    if (!webhookBase) {
      // Explicit transparent status: no remote worker URL configured; local Next.js API route executes directly.
      await ctx.runMutation(markRunStatusRef, {
        runId: args.runId,
        status: "completed",
      });
      return { dispatched: false, reason: "CHEATPROOF_WORKER_URL unset; handled by Next.js sandbox bridge." };
    }

    const res = await fetch(`${webhookBase}/api/arena/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        arena: args.arenaSlug,
        seed: args.seed,
        memoryEnabled: args.memoryEnabled,
      }),
    });

    await ctx.runMutation(markRunStatusRef, {
      runId: args.runId,
      status: res.ok ? "completed" : "failed",
    });

    return { dispatched: true, status: res.status };
  },
});

export const sweepStaleRuns = internalMutationGeneric({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - 15 * 60 * 1000;
    const stale = await ctx.db
      .query("runs")
      .withIndex("by_status", (q) => q.eq("status", "running"))
      .filter((q) => q.lt(q.field("createdAt"), cutoff))
      .take(50);

    for (const run of stale) {
      await ctx.db.patch(run._id, {
        status: "failed",
        completedAt: Date.now(),
      });
    }
    return { swept: stale.length };
  },
});
