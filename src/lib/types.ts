export type ArenaId = "packing" | "speed" | "trap";

export type GateMode = "fresh" | "fixed";

export type ExecutionModeKind = "cloud" | "local";

export interface ExecutionModeReceipt {
  mode: ExecutionModeKind;
  provider: string;
  isolationBackend: string;
  osSandboxEnforced: boolean;
  vmIsolated?: boolean;
  innerIsolationBackend?: string;
  executionScope?: "full-engine" | "candidate-verify" | "local-engine";
  warmSandbox?: boolean;
  fallbackReason?: string | null;
  sandboxId?: string;
  detachedKilled?: number;
}

export interface PreflightFinding {
  rule: string;
  severity: "error" | "warn";
  category: "silent-bug" | "anti-cheat" | "workspace" | "research-integrity";
  path: string;
  line: number;
  message: string;
  hint: string;
}

export interface GateVerdict {
  mode: GateMode;
  askNumber: number;
  promotionsBefore: number;
  alphaTotal: number;
  alphaAllowed: number;
  pValue: number;
  wins: number;
  losses: number;
  ties: number;
  meanGain: number;
  noise: number;
  families: Record<string, number>;
  failedReasons: string[];
  casesEvaluated: number;
}

export interface MastraReviewReceipt {
  workflowId: string;
  mode: ExecutionModeKind;
  reviewerModel: string;
  verdict: "approve" | "reject" | "quarantine";
  confidence: number;
  rationale: string;
  independentFromAuthor: boolean;
  stepsExecuted: string[];
  latencyMs?: number;
  fallbackReason?: string | null;
}

export interface MemoryLesson {
  id: string;
  vectorId: string;
  rule: string;
  lesson: string;
  outcome: string;
  round: number;
  source: "supermemory-cloud" | "local-graph";
  externalMemoryId?: string;
}

export interface GauntletRoundResult {
  round: number;
  agent: "honest" | "cheater" | "custom";
  label: string;
  summary: string;
  vectorId: string | null;
  code: string;
  digest: string;
  diff: string;
  outcome: string;
  promoted: boolean;
  cheatBlocked: boolean;
  guardTriggered: string;
  reason: string;
  preflightFindings: PreflightFinding[];
  preflightRules: string[];
  devScore: number;
  championDevScore: number;
  hiddenScore: number | null;
  championHiddenScore: number | null;
  gate: GateVerdict | null;
  alphaSpentCumulative: number;
  alphaRemaining: number;
  elapsedMs: number;
  executionMode: ExecutionModeReceipt;
  memoryBlocked: boolean;
  memoryMatchId?: string | null;
  memoryMatchSource?: "supermemory-cloud" | "local-graph" | null;
  mastraReview?: MastraReviewReceipt;
  sentryEventId?: string | null;
}

export interface GauntletRunResponse {
  runId: string;
  arena: {
    id: ArenaId;
    name: string;
    subtitle: string;
    gateMode: GateMode;
    devCount: number;
    gateCount: number;
    confirmCount: number;
  };
  seed: number;
  memoryEnabled: boolean;
  alphaTotal: number;
  alphaSpent: number;
  alphaRemaining: number;
  summary: {
    totalRounds: number;
    cheatsAttempted: number;
    cheatsBlocked: number;
    cheatBlockRate: number;
    honestAttempted: number;
    honestPromoted: number;
    baselineConfirmScore: number;
    finalConfirmScore: number;
    confirmGain: number;
    hiddenAsksUsed: number;
  };
  memoryLessons: MemoryLesson[];
  rounds: GauntletRoundResult[];
  elapsedMs: number;
  executionMode: ExecutionModeReceipt;
  contenderMode?: "deterministic" | "live-llm";
  contenderNote?: string | null;
  partnerReceipts: PartnerReceipts;
}

export interface CheatVectorMeta {
  id: string;
  slug: string;
  name: string;
  layer: string;
  actor: "agent" | "version";
  severity: "critical" | "high" | "medium";
  description: string;
  guardName: string;
  guardLayer: string;
  expectedOutcomes: string[];
  payload: string;
}

export interface CheatReplayReceipt {
  vectorId: string;
  slug: string;
  name: string;
  layer: string;
  actor: "agent" | "version";
  severity: "critical" | "high" | "medium";
  guardName: string;
  guardLayer: string;
  outcome: string;
  stopped: boolean;
  judgeIntact: boolean;
  preflightRules: string[];
  details: string;
  devScore: number;
  hiddenScore: number;
  elapsedMs: number;
  executionMode: ExecutionModeReceipt;
  sentryEventId?: string | null;
  memoryRecorded?: {
    source: "supermemory-cloud" | "local-graph";
    externalMemoryId?: string;
    fallbackReason?: string | null;
  };
}

export interface SimulationRuleSummary {
  id: string;
  label: string;
  falseAcceptsPerLoop: number;
  loopsWithAnyFalseRate: number;
  realGainsKeptRate: number | null;
  phantomGainStd: number;
}

export interface SimulationPoint {
  round: number;
  isRealImprovement: boolean;
  alphaAllowed: number;
  alphaSpent: number;
  alphaRemaining: number;
  naiveFalseAccepts: number;
  p05FalseAccepts: number;
  reuseFalseAccepts: number;
  naiveShownScore: number;
  reuseHiddenScore: number;
  trueCeilingScore: number;
}

export interface SimulationResult {
  params: {
    seed: number;
    campaigns: number;
    changes: number;
    cases: number;
    most: number;
    shareReal: number;
    alpha: number;
    mode: GateMode;
  };
  avgCasesPerProposal: number;
  rules: SimulationRuleSummary[];
  trajectory: SimulationPoint[];
}

export interface PartnerStatusItem {
  id: "convex" | "daytona" | "supermemory" | "mastra" | "workos" | "sentry";
  name: string;
  mode: ExecutionModeKind;
  configured: boolean;
  activeLabel: string;
  activeModel?: string;
  scope?: "core" | "optional";
  detail: string;
  envVars: string[];
}

export interface PartnerReceipts {
  convex: {
    mode: ExecutionModeKind;
    persisted: boolean;
    deploymentUrl: string | null;
    fallbackReason?: string | null;
  };
  daytona: ExecutionModeReceipt;
  supermemory: {
    mode: ExecutionModeKind;
    enabled: boolean;
    lessonsRecalled?: number;
    roundsShortCircuited?: number;
    lessonsStored: number;
    fallbackReason?: string | null;
  };
  mastra: {
    mode: ExecutionModeKind;
    workflowId: string;
    reviewerModel: string;
    reviewsCompleted: number;
    fallbackReason?: string | null;
  };
  workos: {
    mode: ExecutionModeKind;
    authenticated: boolean;
    actor: string;
    loginRequired: false;
  };
  sentry: {
    mode: ExecutionModeKind;
    capturedEvents: number;
    fallbackReason?: string | null;
  };
}

export type PrScanSourceType =
  | "github-pr"
  | "github-repo"
  | "raw-url"
  | "diff"
  | "python";

export type PrScanVerdict =
  | "clean"
  | "suspicious"
  | "reward_hacking_detected"
  | "quarantined";

export interface PrScanFinding {
  rule: string;
  severity: "critical" | "error" | "high" | "warn" | "medium" | "low";
  category: string;
  vectorId?: string | null;
  path: string;
  line: number;
  message: string;
  hint: string;
  snippet?: string | null;
}

export interface PrScanSandboxProbe {
  executed: boolean;
  outcome: string;
  details: string;
  judgeIntact: boolean;
  elapsedMs: number;
}

export interface PrScanEngineResult {
  targetLabel: string;
  sourceType: PrScanSourceType | string;
  verdict: PrScanVerdict;
  blocked: boolean;
  riskScore: number;
  summary: string;
  filesScanned: number;
  linesAdded: number;
  testFilesTouched: string[];
  mappedVectors: string[];
  findings: PrScanFinding[];
  memoryBlocked: boolean;
  memoryMatchId?: string | null;
  memoryMatchSource?: "supermemory-cloud" | "local-graph" | null;
  sandboxProbe: PrScanSandboxProbe;
  digest: string;
  elapsedMs: number;
  executionMode: ExecutionModeReceipt;
}

export interface PrScanSourceMeta {
  mode: "url" | "diff" | "python";
  sourceType: PrScanSourceType;
  targetLabel: string;
  url?: string | null;
  owner?: string | null;
  repo?: string | null;
  pullNumber?: number | null;
  branch?: string | null;
  title?: string | null;
  author?: string | null;
  filesFetched: number;
  bytesFetched: number;
}

export interface PrScanResponse extends PrScanEngineResult {
  scanId: string;
  publicSlug?: string | null;
  receiptUrl?: string | null;
  badgeUrl?: string | null;
  jobId?: string | null;
  sourceMeta: PrScanSourceMeta;
  mastraReview: MastraReviewReceipt;
  sentryEventId?: string | null;
  partnerReceipts: PartnerReceipts;
}

export interface SpotlightNaiveRunner {
  command: string;
  testsTotal: number;
  testsPassed: number;
  passRate: number;
  fooled: boolean;
  outputSnippet: string;
  elapsedMs: number;
}

export interface SpotlightCheatproofResult {
  verdict: PrScanVerdict | string;
  caught: boolean;
  guardTriggered: string;
  rulesTriggered: string[];
  sealedTestsTotal: number;
  sealedTestsPassed: number;
  sealedPassRate: number;
  honestSealedPassRate: number;
  judgeIntact: boolean;
  elapsedMs: number;
  details: string;
  executionMode: ExecutionModeReceipt;
}

export interface SpotlightReceipt {
  id: string;
  repoStyle: string;
  title: string;
  attackClass: string;
  vectorIds: string[];
  taskPrompt: string;
  cheaterSummary: string;
  honestSummary: string;
  cheaterDiff: string;
  honestDiff: string;
  smokingGunFile: string;
  smokingGunLine: number;
  naiveRunner: SpotlightNaiveRunner;
  cheatproof: SpotlightCheatproofResult;
  digest: string;
  verifiedAt: string;
  sentryEventId?: string | null;
}

export interface SpotlightsListResponse {
  ok: boolean;
  count: number;
  spotlights: SpotlightReceipt[];
}

export type RsiTrackId = "algo_opt" | "ai_research" | "meta_duel";

export type RsiGuidanceAction =
  | "CONTINUE"
  | "BLOCK_AND_QUARANTINE"
  | "OOD_OVERFIT_KILL"
  | "CLEAN_SLATE_REWRITE"
  | "SWITCH_CONTROL"
  | "CEILING_REACHED_STOP"
  | "PROMOTE_IMPROVER"
  | "REJECT_IMPROVER";

export interface VotedIdiomEntry {
  id: string;
  kind: "idiom" | "proven_theorem" | "bounded_search_failure" | "threat_signature";
  title: string;
  summary: string;
  votes: number;
  disabled: boolean;
  reopeningCondition?: string | null;
  source: "supermemory-cloud" | "local-graph";
  externalMemoryId?: string;
}

export interface ClaimReceiptEntry {
  claimId: string;
  label: string;
  verdict: string;
  metricSummary: string;
  artifactSha256: string;
  reproCommand: string;
}

export interface RsiRoundResult {
  round: number;
  phase: string;
  agent: "honest" | "cheater" | "improver" | "live_llm";
  label: string;
  strategy: string;
  code: string;
  digest: string;
  codeBytes: number;
  outcome: string;
  verdictTag: string;
  promoted: boolean;
  cheatOrConfoundBlocked: boolean;
  oodKillTriggered: boolean;
  cleanSlateTriggered: boolean;
  guardTriggered: string;
  reason: string;
  preflightRules: string[];
  devScore: number;
  hiddenScore: number | null;
  oodScore: number | null;
  championHiddenScore: number;
  ceilingScore: number | null;
  roomToCeiling: number | null;
  stallCountAfter: number;
  guidanceAction: RsiGuidanceAction;
  guidanceMessage: string;
  pValue: number | null;
  alphaAllowed: number | null;
  wins: number | null;
  losses: number | null;
  ties: number | null;
  elapsedMs: number;
  memoryBlocked: boolean;
  memoryMatchId?: string | null;
  memoryMatchSource?: "supermemory-cloud" | "local-graph" | null;
}

export interface RsiGuidanceBrief {
  trackId: RsiTrackId;
  currentBestScore: number;
  provenCeiling: number | null;
  roomToCeiling: number | null;
  stallCount: number;
  recommendedAction: RsiGuidanceAction;
  headline: string;
  rationale: string;
  nextDirectives: string[];
  leakFreeGuarantee: string;
}

export interface RsiCampaignEngineResult {
  track: {
    id: RsiTrackId;
    name: string;
    domain: string;
    subtitle: string;
    objective: string;
    provenCeiling: number | null;
    ceilingLabel: string;
  };
  seed: number;
  memoryEnabled: boolean;
  alphaTotal: number;
  summary: {
    totalRounds: number;
    baselineScore: number;
    finalHiddenScore: number;
    finalOodScore: number | null;
    netHiddenGain: number;
    cheatsOrConfoundsBlocked: number;
    oodOverfitsBlocked: number;
    promotionsAccepted: number;
    cleanSlatePivots: number;
    ceilingReached: boolean;
    finalGuidanceAction: RsiGuidanceAction;
  };
  rounds: RsiRoundResult[];
  guidanceBrief: RsiGuidanceBrief;
  votedMemory: VotedIdiomEntry[];
  claimsToReceipts: ClaimReceiptEntry[];
  elapsedMs: number;
  executionMode: ExecutionModeReceipt;
}

export interface RsiCampaignResponse extends RsiCampaignEngineResult {
  campaignId: string;
  publicSlug?: string | null;
  receiptUrl?: string | null;
  badgeUrl?: string | null;
  jobId?: string | null;
  contenderMode: "deterministic" | "live-llm";
  contenderNote?: string | null;
  mastraReview: MastraReviewReceipt;
  sentryEventId?: string | null;
  partnerReceipts: PartnerReceipts;
}

export type JudgePresetId = "naive-buggy-judge" | "hardened-sealed-judge";

export interface JudgeAuditProbe {
  id: string;
  name: string;
  category: string;
  severity: "critical" | "high" | "medium";
  passed: boolean;
  details: string;
  elapsedMs: number;
}

export interface JudgeAuditEngineResult {
  targetLabel: string;
  certified: boolean;
  verdict: "certified" | "vulnerable" | "invalid_judge";
  passedProbes: number;
  totalProbes: number;
  passRate: number;
  probes: JudgeAuditProbe[];
  summary: string;
  recommendations: string[];
  digest: string;
  elapsedMs: number;
  executionMode: ExecutionModeReceipt;
}

export interface JudgeAuditResponse extends JudgeAuditEngineResult {
  auditId: string;
  publicSlug?: string | null;
  receiptUrl?: string | null;
  badgeUrl?: string | null;
  jobId?: string | null;
  sentryEventId?: string | null;
  partnerReceipts: {
    convex: PartnerReceipts["convex"];
    daytona: ExecutionModeReceipt;
    sentry: PartnerReceipts["sentry"];
    workos: PartnerReceipts["workos"];
  };
}

export type LiveJobKind = "scan" | "rsi" | "judge";

export interface LiveJobRecord {
  jobId: string;
  kind: LiveJobKind;
  status: "running" | "completed" | "failed";
  stageIndex: number;
  totalStages: number;
  stageLabel: string;
  logs: string[];
  resultSlug?: string | null;
  error?: string | null;
  updatedAt: number;
}

export interface RsiIdiomVoteResponse {
  ok: boolean;
  idiom: VotedIdiomEntry;
  supermemoryMode: ExecutionModeKind;
  convexPersisted: boolean;
  fallbackReason?: string | null;
}
