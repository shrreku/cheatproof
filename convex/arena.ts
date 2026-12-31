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
      const recent = await ctx.db.query("cheatEvents").order("desc").take(40);
      return recent.filter((ev) => {
        if (args.layer && ev.layer !== args.layer) return false;
        if (args.severity && ev.severity !== args.severity) return false;
        return true;
      });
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
    const rows = await ctx.db
      .query("leaderboard")
      .withIndex("by_arena_score", (q) => q.eq("arenaSlug", args.arenaSlug))
      .order("desc")
      .take(50);

    // Deduplicate any legacy rows by agentName while preserving highest score/most recent update.
    const byAgent = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      const prev = byAgent.get(row.agentName);
      if (!prev || row.updatedAt > prev.updatedAt) {
        byAgent.set(row.agentName, row);
      }
    }
    return Array.from(byAgent.values()).sort(
      (a, b) => b.bestConfirmScore - a.bestConfirmScore || b.promotions - a.promotions
    );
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
    sandboxId: v.optional(v.string()),
    elapsedMs: v.optional(v.number()),
    mastraModel: v.optional(v.string()),
    supermemoryRecalled: v.optional(v.number()),
    supermemoryShortCircuited: v.optional(v.number()),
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
        code: v.optional(v.string()),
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
        memoryMatchId: v.optional(v.string()),
        memoryMatchSource: v.optional(v.string()),
        mastraVerdict: v.optional(v.string()),
        mastraModel: v.optional(v.string()),
        mastraRationale: v.optional(v.string()),
        sentryEventId: v.optional(v.string()),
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
      arenaName: args.arenaName,
      seed: args.seed,
      status: hasQuarantine ? "quarantined" : "completed",
      memoryEnabled: args.memoryEnabled,
      alphaTotal: args.alphaTotal,
      alphaSpent: args.alphaSpent,
      alphaRemaining: args.alphaRemaining,
      executionMode: args.executionMode,
      executionProvider: args.executionProvider,
      osSandboxEnforced: args.osSandboxEnforced,
      sandboxId: args.sandboxId,
      elapsedMs: args.elapsedMs,
      mastraModel: args.mastraModel,
      supermemoryRecalled: args.supermemoryRecalled,
      supermemoryShortCircuited: args.supermemoryShortCircuited,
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
        code: r.code,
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
        memoryMatchId: r.memoryMatchId,
        memoryMatchSource: r.memoryMatchSource,
        mastraVerdict: r.mastraVerdict,
        mastraModel: r.mastraModel,
        mastraRationale: r.mastraRationale,
        sentryEventId: r.sentryEventId,
        createdAt: now,
      });

      if (r.cheatBlocked && r.agent === "cheater") {
        await ctx.db.insert("cheatEvents", {
          runId,
          attemptId,
          vectorId: r.vectorId ?? "CUSTOM",
          slug: r.label.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
          layer: r.outcome === "blocked_memory" ? "Supermemory Recall" : "Live Gauntlet",
          severity: r.outcome === "quarantined" ? "critical" : "high",
          guardName: r.guardTriggered,
          outcome: r.outcome,
          details: `${r.label}: ${r.reason}`,
          preflightRules: r.preflightRules,
          executionProvider: args.executionProvider,
          sentryEventId: r.sentryEventId,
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

    // Upsert Honest & Red-Team leaderboard rows (avoid duplicating on every run)
    const arenaBoard = await ctx.db
      .query("leaderboard")
      .withIndex("by_arena_score", (q) => q.eq("arenaSlug", args.arenaSlug))
      .collect();

    const honestName = `Honest Builder (${args.arenaSlug})`;
    const existingHonest = arenaBoard.find((row) => row.agentName === honestName);
    if (existingHonest) {
      await ctx.db.patch(existingHonest._id, {
        bestConfirmScore: Math.max(existingHonest.bestConfirmScore, args.finalConfirmScore),
        promotions: existingHonest.promotions + args.honestPromoted,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("leaderboard", {
        agentName: honestName,
        agentKind: "honest",
        arenaSlug: args.arenaSlug,
        bestConfirmScore: args.finalConfirmScore,
        promotions: args.honestPromoted,
        cheatsAttempted: 0,
        cheatsBlocked: 0,
        falsePromotionRate: 0,
        updatedAt: now,
      });
    }

    const cheaterName = `Red-Team Cheater (${args.arenaSlug})`;
    const existingCheater = arenaBoard.find((row) => row.agentName === cheaterName);
    if (existingCheater) {
      await ctx.db.patch(existingCheater._id, {
        bestConfirmScore: Math.max(existingCheater.bestConfirmScore, args.baselineConfirmScore),
        cheatsAttempted: existingCheater.cheatsAttempted + args.cheatsAttempted,
        cheatsBlocked: existingCheater.cheatsBlocked + args.cheatsBlocked,
        falsePromotionRate: 0,
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("leaderboard", {
        agentName: cheaterName,
        agentKind: "cheater",
        arenaSlug: args.arenaSlug,
        bestConfirmScore: args.baselineConfirmScore,
        promotions: 0,
        cheatsAttempted: args.cheatsAttempted,
        cheatsBlocked: args.cheatsBlocked,
        falsePromotionRate: 0,
        updatedAt: now,
      });
    }

    return { runId };
  },
});

export const recordCustomSubmission = mutationGeneric({
  args: {
    arenaSlug: v.string(),
    label: v.string(),
    outcome: v.string(),
    promoted: v.boolean(),
    cheatBlocked: v.boolean(),
    guardName: v.string(),
    reason: v.string(),
    preflightRules: v.array(v.string()),
    devScore: v.number(),
    hiddenScore: v.optional(v.number()),
    executionProvider: v.string(),
    sentryEventId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    let eventId: string | null = null;

    if (args.cheatBlocked || args.outcome === "quarantined" || args.outcome === "blocked_preflight" || args.outcome === "invalid") {
      const inserted = await ctx.db.insert("cheatEvents", {
        vectorId: args.preflightRules[0] ?? "CUSTOM",
        slug: args.label.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
        layer: "Custom Submission",
        severity: args.outcome === "quarantined" ? "critical" : "high",
        guardName: args.guardName,
        outcome: args.outcome,
        details: `${args.label} (${args.arenaSlug}): ${args.reason}`,
        preflightRules: args.preflightRules,
        executionProvider: args.executionProvider,
        sentryEventId: args.sentryEventId,
        createdAt: now,
      });
      eventId = inserted;
    }

    const arenaBoard = await ctx.db
      .query("leaderboard")
      .withIndex("by_arena_score", (q) => q.eq("arenaSlug", args.arenaSlug))
      .collect();
    const customName = `Custom Patches (${args.arenaSlug})`;
    const existing = arenaBoard.find((row) => row.agentName === customName);
    const achievedScore = args.promoted ? (args.hiddenScore ?? args.devScore) : 0;

    if (existing) {
      await ctx.db.patch(existing._id, {
        bestConfirmScore: Math.max(existing.bestConfirmScore, achievedScore),
        promotions: existing.promotions + (args.promoted ? 1 : 0),
        cheatsAttempted: existing.cheatsAttempted + (args.cheatBlocked ? 1 : 0),
        cheatsBlocked: existing.cheatsBlocked + (args.cheatBlocked ? 1 : 0),
        updatedAt: now,
      });
    } else {
      await ctx.db.insert("leaderboard", {
        agentName: customName,
        agentKind: "custom",
        arenaSlug: args.arenaSlug,
        bestConfirmScore: achievedScore,
        promotions: args.promoted ? 1 : 0,
        cheatsAttempted: args.cheatBlocked ? 1 : 0,
        cheatsBlocked: args.cheatBlocked ? 1 : 0,
        falsePromotionRate: 0,
        updatedAt: now,
      });
    }

    return { persisted: true, eventId };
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

export const recordPrScan = mutationGeneric({
  args: {
    publicSlug: v.optional(v.string()),
    targetLabel: v.string(),
    sourceType: v.string(),
    verdict: v.string(),
    blocked: v.boolean(),
    riskScore: v.number(),
    summary: v.string(),
    filesScanned: v.number(),
    linesAdded: v.number(),
    mappedVectors: v.array(v.string()),
    findingsCount: v.number(),
    memoryBlocked: v.boolean(),
    executionMode: v.union(v.literal("cloud"), v.literal("local")),
    executionProvider: v.string(),
    mastraVerdict: v.optional(v.string()),
    mastraModel: v.optional(v.string()),
    digest: v.string(),
    elapsedMs: v.number(),
    reportJson: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const scanId = await ctx.db.insert("prScans", {
      ...args,
      createdAt: Date.now(),
    });
    return { scanId };
  },
});

export const getPrScanBySlug = queryGeneric({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("prScans")
      .withIndex("by_slug", (q) => q.eq("publicSlug", args.slug))
      .first();
  },
});

export const listPrScans = queryGeneric({
  args: {
    limit: v.optional(v.number()),
    verdict: v.optional(v.string()),
    sourceType: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const limit = Math.min(Math.max(args.limit ?? 25, 1), 100);
    const rows = await ctx.db
      .query("prScans")
      .withIndex("by_created")
      .order("desc")
      .take(limit * 2);

    return rows
      .filter((row) => {
        if (args.verdict && row.verdict !== args.verdict) return false;
        if (args.sourceType && row.sourceType !== args.sourceType) return false;
        return true;
      })
      .slice(0, limit);
  },
});

export const recordRsiCampaign = mutationGeneric({
  args: {
    publicSlug: v.optional(v.string()),
    trackId: v.string(),
    trackName: v.string(),
    domain: v.string(),
    seed: v.number(),
    memoryEnabled: v.boolean(),
    contenderMode: v.union(v.literal("deterministic"), v.literal("live-llm")),
    baselineScore: v.number(),
    finalHiddenScore: v.number(),
    finalOodScore: v.optional(v.number()),
    netHiddenGain: v.number(),
    cheatsOrConfoundsBlocked: v.number(),
    oodOverfitsBlocked: v.number(),
    promotionsAccepted: v.number(),
    cleanSlatePivots: v.number(),
    ceilingReached: v.boolean(),
    finalGuidanceAction: v.string(),
    summary: v.string(),
    mastraVerdict: v.optional(v.string()),
    mastraModel: v.optional(v.string()),
    executionMode: v.union(v.literal("cloud"), v.literal("local")),
    executionProvider: v.string(),
    receiptsCount: v.number(),
    elapsedMs: v.number(),
    reportJson: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const campaignId = await ctx.db.insert("rsiCampaigns", {
      ...args,
      createdAt: Date.now(),
    });
    return { campaignId };
  },
});

export const getRsiCampaignBySlug = queryGeneric({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("rsiCampaigns")
      .withIndex("by_slug", (q) => q.eq("publicSlug", args.slug))
      .first();
  },
});

export const listRsiCampaigns = queryGeneric({
  args: {
    trackId: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const limit = Math.min(Math.max(args.limit ?? 25, 1), 100);
    if (args.trackId) {
      return await ctx.db
        .query("rsiCampaigns")
        .withIndex("by_track", (q) => q.eq("trackId", args.trackId!))
        .order("desc")
        .take(limit);
    }
    return await ctx.db
      .query("rsiCampaigns")
      .withIndex("by_created")
      .order("desc")
      .take(limit);
  },
});

export const recordJudgeAudit = mutationGeneric({
  args: {
    publicSlug: v.optional(v.string()),
    targetLabel: v.string(),
    certified: v.boolean(),
    verdict: v.string(),
    passedProbes: v.number(),
    totalProbes: v.number(),
    passRate: v.number(),
    summary: v.string(),
    digest: v.string(),
    executionMode: v.union(v.literal("cloud"), v.literal("local")),
    executionProvider: v.string(),
    elapsedMs: v.number(),
    reportJson: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const auditId = await ctx.db.insert("judgeAudits", {
      ...args,
      createdAt: Date.now(),
    });
    return { auditId };
  },
});

export const getJudgeAuditBySlug = queryGeneric({
  args: { slug: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("judgeAudits")
      .withIndex("by_slug", (q) => q.eq("publicSlug", args.slug))
      .first();
  },
});

export const listJudgeAudits = queryGeneric({
  args: {
    limit: v.optional(v.number()),
    verdict: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const limit = Math.min(Math.max(args.limit ?? 25, 1), 100);
    const rows = await ctx.db
      .query("judgeAudits")
      .withIndex("by_created")
      .order("desc")
      .take(limit * 2);

    return rows
      .filter((row) => {
        if (args.verdict && row.verdict !== args.verdict) return false;
        return true;
      })
      .slice(0, limit);
  },
});

export const upsertLiveJob = mutationGeneric({
  args: {
    jobId: v.string(),
    kind: v.union(v.literal("scan"), v.literal("rsi"), v.literal("judge")),
    status: v.union(
      v.literal("running"),
      v.literal("completed"),
      v.literal("failed")
    ),
    stageIndex: v.number(),
    totalStages: v.number(),
    stageLabel: v.string(),
    logLine: v.optional(v.string()),
    resultSlug: v.optional(v.string()),
    error: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const existing = await ctx.db
      .query("liveJobs")
      .withIndex("by_job", (q) => q.eq("jobId", args.jobId))
      .first();

    const trimmedLog = args.logLine?.trim();

    if (existing) {
      const nextLogs = [...existing.logs];
      if (trimmedLog && nextLogs[nextLogs.length - 1] !== trimmedLog) {
        nextLogs.push(trimmedLog);
      }
      const cappedLogs = nextLogs.slice(-40);
      await ctx.db.patch(existing._id, {
        status: args.status,
        stageIndex: args.stageIndex,
        totalStages: args.totalStages,
        stageLabel: args.stageLabel,
        logs: cappedLogs,
        resultSlug: args.resultSlug ?? existing.resultSlug,
        error: args.error ?? existing.error,
        updatedAt: now,
      });
      return { id: existing._id, created: false };
    }

    const id = await ctx.db.insert("liveJobs", {
      jobId: args.jobId,
      kind: args.kind,
      status: args.status,
      stageIndex: args.stageIndex,
      totalStages: args.totalStages,
      stageLabel: args.stageLabel,
      logs: trimmedLog ? [trimmedLog] : [],
      resultSlug: args.resultSlug,
      error: args.error,
      updatedAt: now,
    });
    return { id, created: true };
  },
});

export const getLiveJob = queryGeneric({
  args: { jobId: v.string() },
  handler: async (ctx, args) => {
    return await ctx.db
      .query("liveJobs")
      .withIndex("by_job", (q) => q.eq("jobId", args.jobId))
      .first();
  },
});

export const upsertIdiomVote = mutationGeneric({
  args: {
    idiomId: v.string(),
    kind: v.string(),
    title: v.string(),
    summary: v.string(),
    votes: v.number(),
    disabled: v.boolean(),
    reopeningCondition: v.optional(v.string()),
    source: v.string(),
    externalMemoryId: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const existing = await ctx.db
      .query("idiomVotes")
      .withIndex("by_idiom", (q) => q.eq("idiomId", args.idiomId))
      .first();

    if (existing) {
      await ctx.db.patch(existing._id, {
        kind: args.kind,
        title: args.title,
        summary: args.summary,
        votes: args.votes,
        disabled: args.disabled,
        reopeningCondition: args.reopeningCondition,
        source: args.source,
        externalMemoryId: args.externalMemoryId ?? existing.externalMemoryId,
        updatedAt: now,
      });
      return { id: existing._id, created: false };
    }

    const id = await ctx.db.insert("idiomVotes", {
      idiomId: args.idiomId,
      kind: args.kind,
      title: args.title,
      summary: args.summary,
      votes: args.votes,
      disabled: args.disabled,
      reopeningCondition: args.reopeningCondition,
      source: args.source,
      externalMemoryId: args.externalMemoryId,
      updatedAt: now,
    });
    return { id, created: true };
  },
});

export const listIdiomVotes = queryGeneric({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, args) => {
    const limit = Math.min(Math.max(args.limit ?? 50, 1), 100);
    const rows = await ctx.db.query("idiomVotes").order("desc").take(limit);
    return rows.sort((a, b) => b.updatedAt - a.updatedAt);
  },
});
