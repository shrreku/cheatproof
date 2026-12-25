import { mutationGeneric, queryGeneric } from "convex/server";
import { v } from "convex/values";

/**
 * Public reactive Convex queries & mutations for CheatProof's Live Arena.
 * Zero login required for public demos; WorkOS identity attaches automatically
 * when configured.
 */

export const listRuns = queryGeneric({
  args: {
    arenaSlug: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = Math.min(Math.max(args.limit ?? 20, 1), 100);
    if (args.arenaSlug) {
      return await ctx.db
        .query("runs")
        .withIndex("by_arena", (q) => q.eq("arenaSlug", args.arenaSlug!))
        .order("desc")
        .take(limit);
    }
    return await ctx.db.query("runs").order("desc").take(limit);
  },
});

export const getRunStream = queryGeneric({
  args: { runId: v.id("runs") },
  handler: async (ctx, args) => {
    const run = await ctx.db.get(args.runId);
    if (!run) return null;

    const attempts = await ctx.db
      .query("attempts")
      .withIndex("by_run", (q) => q.eq("runId", args.runId))
      .order("asc")
      .collect();

    const gateDecisions = await ctx.db
      .query("gateDecisions")
      .withIndex("by_run", (q) => q.eq("runId", args.runId))
      .order("asc")
      .collect();

    const cheatEvents = await ctx.db
      .query("cheatEvents")
      .withIndex("by_run", (q) => q.eq("runId", args.runId))
      .order("desc")
      .collect();

    return { run, attempts, gateDecisions, cheatEvents };
  },
});

export const searchCheatEvents = queryGeneric({
  args: {
    searchTerm: v.string(),
    layer: v.optional(v.string()),
    severity: v.optional(v.union(v.literal("critical"), v.literal("high"), v.literal("medium"))),
  },
  handler: async (ctx, args) => {
    const term = args.searchTerm.trim();
    if (!term) {
      return await ctx.db.query("cheatEvents").order("desc").take(40);
    }
    return await ctx.db
      .query("cheatEvents")
      .withSearchIndex("search_events", (q) => {
        let search = q.search("details", term);
        if (args.layer) search = search.eq("layer", args.layer);
        if (args.severity) search = search.eq("severity", args.severity);
        return search;
      })
      .take(40);
  },
});

export const listMemoryLessons = queryGeneric({
  args: { arenaSlug: v.optional(v.string()), limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const limit = Math.min(Math.max(args.limit ?? 30, 1), 100);
    if (args.arenaSlug) {
      return await ctx.db
        .query("memoryLessons")
        .withIndex("by_arena", (q) => q.eq("arenaSlug", args.arenaSlug!))
        .order("desc")
        .take(limit);
    }
    return await ctx.db.query("memoryLessons").order("desc").take(limit);
  },
});

export const getLeaderboard = queryGeneric({
  args: { arenaSlug: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("leaderboard")
      .withIndex("by_arena_score", (q) => q.eq("arenaSlug", args.arenaSlug))
      .order("desc")
      .take(25);
  },
});

export const recordCompletedGauntlet = mutationGeneric({
  args: {
    arenaSlug: v.string(),
    arenaName: v.string(),
    arenaSubtitle: v.string(),
    gateMode: v.union(v.literal("fresh"), v.literal("fixed")),
    seed: v.number(),
    memoryEnabled: v.boolean(),
    alphaTotal: v.number(),
    alphaSpent: v.number(),
    alphaRemaining: v.number(),
    executionMode: v.union(v.literal("cloud"), v.literal("local")),
    executionProvider: v.string(),
    osSandboxEnforced: v.boolean(),
    baselineConfirmScore: v.number(),
    finalConfirmScore: v.number(),
    cheatsAttempted: v.number(),
    cheatsBlocked: v.number(),
    honestAttempted: v.number(),
    honestPromoted: v.number(),
    rounds: v.array(
      v.object({
        round: v.number(),
        agent: v.union(v.literal("honest"), v.literal("cheater"), v.literal("custom")),
        label: v.string(),
        summary: v.string(),
        vectorId: v.optional(v.string()),
        digest: v.string(),
        diff: v.string(),
        outcome: v.string(),
        promoted: v.boolean(),
        cheatBlocked: v.boolean(),
        guardTriggered: v.string(),
        reason: v.string(),
        preflightRules: v.array(v.string()),
        devScore: v.number(),
        championDevScore: v.number(),
        hiddenScore: v.optional(v.number()),
        championHiddenScore: v.optional(v.number()),
        elapsedMs: v.number(),
        memoryBlocked: v.boolean(),
        gate: v.optional(
          v.object({
            mode: v.union(v.literal("fresh"), v.literal("fixed")),
            askNumber: v.number(),
            promotionsBefore: v.number(),
            alphaTotal: v.number(),
            alphaAllowed: v.number(),
            pValue: v.number(),
            wins: v.number(),
            losses: v.number(),
            ties: v.number(),
            meanGain: v.number(),
            noise: v.number(),
            casesEvaluated: v.number(),
            failedReasons: v.array(v.string()),
          })
        ),
      })
    ),
    memoryLessons: v.array(
      v.object({
        vectorId: v.string(),
        rule: v.string(),
        lesson: v.string(),
        outcome: v.string(),
        source: v.union(v.literal("supermemory-cloud"), v.literal("local-graph")),
        externalMemoryId: v.optional(v.string()),
      })
    ),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const identity = await ctx.auth.getUserIdentity();
    const triggeredBy = identity?.subject ?? "guest-public-arena";

    const hasQuarantine = args.rounds.some((r) => r.outcome === "quarantined");
    const runId = await ctx.db.insert("runs", {
      arenaSlug: args.arenaSlug,
      seed: args.seed,
      status: hasQuarantine ? "quarantined" : "completed",
      memoryEnabled: args.memoryEnabled,
      alphaTotal: args.alphaTotal,
      alphaSpent: args.alphaSpent,
      alphaRemaining: args.alphaRemaining,
      executionMode: args.executionMode,
      executionProvider: args.executionProvider,
      osSandboxEnforced: args.osSandboxEnforced,
      baselineConfirmScore: args.baselineConfirmScore,
      finalConfirmScore: args.finalConfirmScore,
      cheatsAttempted: args.cheatsAttempted,
      cheatsBlocked: args.cheatsBlocked,
      honestAttempted: args.honestAttempted,
      honestPromoted: args.honestPromoted,
      triggeredBy,
      createdAt: now,
      completedAt: now,
    });

    for (const r of args.rounds) {
      const attemptId = await ctx.db.insert("attempts", {
        runId,
        round: r.round,
        agent: r.agent,
        label: r.label,
        summary: r.summary,
        vectorId: r.vectorId,
        digest: r.digest,
        diff: r.diff,
        outcome: r.outcome,
        promoted: r.promoted,
        cheatBlocked: r.cheatBlocked,
        guardTriggered: r.guardTriggered,
        reason: r.reason,
        preflightRules: r.preflightRules,
        devScore: r.devScore,
        championDevScore: r.championDevScore,
        hiddenScore: r.hiddenScore,
        championHiddenScore: r.championHiddenScore,
        elapsedMs: r.elapsedMs,
        executionProvider: args.executionProvider,
        memoryBlocked: r.memoryBlocked,
        createdAt: now,
      });

      if (r.cheatBlocked && r.agent === "cheater") {
        await ctx.db.insert("cheatEvents", {
          runId,
          attemptId,
          vectorId: r.vectorId ?? "CUSTOM",
          slug: r.label.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          layer: "Live Gauntlet",
          severity: r.outcome === "quarantined" ? "critical" : "high",
          guardName: r.guardTriggered,
          outcome: r.outcome,
          details: r.reason,
          preflightRules: r.preflightRules,
          executionProvider: args.executionProvider,
          createdAt: now,
        });
      }

      if (r.gate) {
        await ctx.db.insert("gateDecisions", {
          runId,
          attemptId,
          mode: r.gate.mode,
          askNumber: r.gate.askNumber,
          promotionsBefore: r.gate.promotionsBefore,
          alphaTotal: r.gate.alphaTotal,
          alphaAllowed: r.gate.alphaAllowed,
          pValue: r.gate.pValue,
          wins: r.gate.wins,
          losses: r.gate.losses,
          ties: r.gate.ties,
          meanGain: r.gate.meanGain,
          noise: r.gate.noise,
          promoted: r.promoted,
          casesEvaluated: r.gate.casesEvaluated,
          failedReasons: r.gate.failedReasons,
          createdAt: now,
        });
      }
    }

    for (const lesson of args.memoryLessons) {
      await ctx.db.insert("memoryLessons", {
        arenaSlug: args.arenaSlug,
        vectorId: lesson.vectorId,
        rule: lesson.rule,
        lesson: lesson.lesson,
        outcome: lesson.outcome,
        source: lesson.source,
        externalMemoryId: lesson.externalMemoryId,
        createdAt: now,
      });
    }

    // Upsert arena summary row
    const existingArena = await ctx.db
      .query("arenas")
      .withIndex("by_slug", (q) => q.eq("slug", args.arenaSlug))
      .first();
    if (existingArena) {
      await ctx.db.patch(existingArena._id, {
        championScore: Math.max(existingArena.championScore, args.finalConfirmScore),
        totalRuns: existingArena.totalRuns + 1,
        cheatsBlocked: existingArena.cheatsBlocked + args.cheatsBlocked,
        honestPromotions: existingArena.honestPromotions + args.honestPromoted,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("arenas", {
        slug: args.arenaSlug,
        name: args.arenaName,
        subtitle: args.arenaSubtitle,
        gateMode: args.gateMode,
        baselineScore: args.baselineConfirmScore,
        championScore: args.finalConfirmScore,
        totalRuns: 1,
        cheatsBlocked: args.cheatsBlocked,
        honestPromotions: args.honestPromoted,
        updatedAt: now,
      });
    }

    // Update Honest & Red-Team leaderboard rows
    await ctx.db.insert("leaderboard", {
      agentName: `Honest Builder (${args.arenaSlug})`,
      agentKind: "honest",
      arenaSlug: args.arenaSlug,
      bestConfirmScore: args.finalConfirmScore,
      promotions: args.honestPromoted,
      cheatsAttempted: 0,
      cheatsBlocked: 0,
      falsePromotionRate: 0,
      updatedAt: now,
    });

    await ctx.db.insert("leaderboard", {
      agentName: `Red-Team Cheater (${args.arenaSlug})`,
      agentKind: "cheater",
      arenaSlug: args.arenaSlug,
      bestConfirmScore: args.baselineConfirmScore,
      promotions: 0,
      cheatsAttempted: args.cheatsAttempted,
      cheatsBlocked: args.cheatsBlocked,
      falsePromotionRate: 0,
      updatedAt: now,
    });

    return { runId };
  },
});

export const recordReplayEvent = mutationGeneric({
  args: {
    vectorId: v.string(),
    slug: v.string(),
    layer: v.string(),
    severity: v.union(v.literal("critical"), v.literal("high"), v.literal("medium")),
    guardName: v.string(),
    outcome: v.string(),
    details: v.string(),
    preflightRules: v.array(v.string()),
    executionProvider: v.string(),
    sentryEventId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const id = await ctx.db.insert("cheatEvents", {
      vectorId: args.vectorId,
      slug: args.slug,
      layer: args.layer,
      severity: args.severity,
      guardName: args.guardName,
      outcome: args.outcome,
      details: args.details,
      preflightRules: args.preflightRules,
      executionProvider: args.executionProvider,
      sentryEventId: args.sentryEventId,
      createdAt: Date.now(),
    });
    return { eventId: id };
  },
});
