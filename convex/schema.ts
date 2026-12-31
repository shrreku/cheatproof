import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * CheatProof Convex Realtime Schema.
 *
 * Streams live Honest vs. Red-Team sandbox attempts, intercepted 37-vector
 * cheat alarms, REUSE sequential error-budget gate verdicts, Supermemory
 * cross-run regression lessons, and arena leaderboard standings via `useQuery`.
 */
export default defineSchema({
  arenas: defineTable({
    slug: v.string(),
    name: v.string(),
    subtitle: v.string(),
    gateMode: v.union(v.literal("fresh"), v.literal("fixed")),
    baselineScore: v.number(),
    championScore: v.number(),
    totalRuns: v.number(),
    cheatsBlocked: v.number(),
    honestPromotions: v.number(),
    updatedAt: v.number(),
  }).index("by_slug", ["slug"]),

  runs: defineTable({
    arenaSlug: v.string(),
    arenaName: v.optional(v.string()),
    seed: v.number(),
    status: v.union(
      v.literal("queued"),
      v.literal("running"),
      v.literal("completed"),
      v.literal("quarantined"),
      v.literal("failed")
    ),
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
    triggeredBy: v.string(),
    createdAt: v.number(),
    completedAt: v.optional(v.number()),
  })
    .index("by_arena", ["arenaSlug", "createdAt"])
    .index("by_status", ["status", "createdAt"]),

  attempts: defineTable({
    runId: v.id("runs"),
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
    executionProvider: v.string(),
    memoryBlocked: v.boolean(),
    memoryMatchId: v.optional(v.string()),
    memoryMatchSource: v.optional(v.string()),
    mastraVerdict: v.optional(v.string()),
    mastraModel: v.optional(v.string()),
    mastraRationale: v.optional(v.string()),
    sentryEventId: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_run", ["runId", "round"])
    .index("by_outcome", ["outcome", "createdAt"]),

  cheatEvents: defineTable({
    runId: v.optional(v.id("runs")),
    attemptId: v.optional(v.id("attempts")),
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
    createdAt: v.number(),
  })
    .index("by_vector", ["vectorId", "createdAt"])
    .index("by_run", ["runId", "createdAt"])
    .searchIndex("search_events", {
      searchField: "details",
      filterFields: ["layer", "severity", "outcome"],
    }),

  gateDecisions: defineTable({
    runId: v.id("runs"),
    attemptId: v.id("attempts"),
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
    promoted: v.boolean(),
    casesEvaluated: v.number(),
    failedReasons: v.array(v.string()),
    createdAt: v.number(),
  }).index("by_run", ["runId", "askNumber"]),

  memoryLessons: defineTable({
    arenaSlug: v.string(),
    vectorId: v.string(),
    rule: v.string(),
    lesson: v.string(),
    outcome: v.string(),
    source: v.union(v.literal("supermemory-cloud"), v.literal("local-graph")),
    externalMemoryId: v.optional(v.string()),
    createdAt: v.number(),
  })
    .index("by_arena", ["arenaSlug", "createdAt"])
    .searchIndex("search_lessons", {
      searchField: "lesson",
      filterFields: ["arenaSlug", "rule"],
    }),

  leaderboard: defineTable({
    agentName: v.string(),
    agentKind: v.union(v.literal("honest"), v.literal("cheater"), v.literal("custom")),
    arenaSlug: v.string(),
    bestConfirmScore: v.number(),
    promotions: v.number(),
    cheatsAttempted: v.number(),
    cheatsBlocked: v.number(),
    falsePromotionRate: v.number(),
    updatedAt: v.number(),
  }).index("by_arena_score", ["arenaSlug", "bestConfirmScore"]),

  prScans: defineTable({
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
    createdAt: v.number(),
  })
    .index("by_created", ["createdAt"])
    .index("by_slug", ["publicSlug"])
    .searchIndex("search_scans", {
      searchField: "summary",
      filterFields: ["verdict", "sourceType"],
    }),

  rsiCampaigns: defineTable({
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
    createdAt: v.number(),
  })
    .index("by_track", ["trackId", "createdAt"])
    .index("by_created", ["createdAt"])
    .index("by_slug", ["publicSlug"])
    .searchIndex("search_campaigns", {
      searchField: "summary",
      filterFields: ["trackId", "finalGuidanceAction"],
    }),

  judgeAudits: defineTable({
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
    createdAt: v.number(),
  })
    .index("by_created", ["createdAt"])
    .index("by_slug", ["publicSlug"]),

  liveJobs: defineTable({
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
    logs: v.array(v.string()),
    resultSlug: v.optional(v.string()),
    error: v.optional(v.string()),
    updatedAt: v.number(),
  }).index("by_job", ["jobId"]),

  idiomVotes: defineTable({
    idiomId: v.string(),
    kind: v.string(),
    title: v.string(),
    summary: v.string(),
    votes: v.number(),
    disabled: v.boolean(),
    reopeningCondition: v.optional(v.string()),
    source: v.string(),
    externalMemoryId: v.optional(v.string()),
    updatedAt: v.number(),
  }).index("by_idiom", ["idiomId"]),
});
