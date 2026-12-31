import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import type {
  CheatReplayReceipt,
  GauntletRoundResult,
  GauntletRunResponse,
  JudgeAuditEngineResult,
  JudgeAuditResponse,
  LiveJobKind,
  PrScanEngineResult,
  PrScanResponse,
  RsiCampaignEngineResult,
  RsiCampaignResponse,
  VotedIdiomEntry,
} from "@/lib/types";

const recordCompletedGauntletRef = makeFunctionReference<"mutation">(
  "arena:recordCompletedGauntlet"
);
const recordReplayEventRef = makeFunctionReference<"mutation">(
  "arena:recordReplayEvent"
);
const recordCustomSubmissionRef = makeFunctionReference<"mutation">(
  "arena:recordCustomSubmission"
);
const recordPrScanRef = makeFunctionReference<"mutation">("arena:recordPrScan");
const recordRsiCampaignRef = makeFunctionReference<"mutation">(
  "arena:recordRsiCampaign"
);
const recordJudgeAuditRef = makeFunctionReference<"mutation">(
  "arena:recordJudgeAudit"
);
const getPrScanBySlugRef = makeFunctionReference<"query">(
  "arena:getPrScanBySlug"
);
const getJudgeAuditBySlugRef = makeFunctionReference<"query">(
  "arena:getJudgeAuditBySlug"
);
const getRsiCampaignBySlugRef = makeFunctionReference<"query">(
  "arena:getRsiCampaignBySlug"
);
const upsertLiveJobRef = makeFunctionReference<"mutation">(
  "arena:upsertLiveJob"
);
const upsertIdiomVoteRef = makeFunctionReference<"mutation">(
  "arena:upsertIdiomVote"
);

export type ReceiptKind = "scan" | "judge" | "rsi";

export type ReceiptReportPayload =
  | PrScanResponse
  | JudgeAuditResponse
  | RsiCampaignResponse;

export interface StoredReceiptRecord {
  kind: ReceiptKind;
  slug: string;
  createdAt: number;
  summaryRow: Record<string, unknown>;
  report: ReceiptReportPayload | null;
  source: "convex-cloud" | "local-cache";
}

const MAX_LOCAL_RECEIPTS = 60;
const MAX_REPORT_JSON_BYTES = 220_000;

type GlobalWithReceiptCache = typeof globalThis & {
  __cheatproofReceiptCache?: Map<string, StoredReceiptRecord>;
};

function getReceiptCache(): Map<string, StoredReceiptRecord> {
  const g = globalThis as GlobalWithReceiptCache;
  if (!g.__cheatproofReceiptCache) {
    g.__cheatproofReceiptCache = new Map<string, StoredReceiptRecord>();
  }
  return g.__cheatproofReceiptCache;
}

export function cacheReceiptLocally(record: {
  kind: ReceiptKind;
  slug: string;
  createdAt?: number;
  summaryRow: Record<string, unknown>;
  report: ReceiptReportPayload | null;
}): void {
  const cache = getReceiptCache();
  const key = `${record.kind}:${record.slug}`;
  if (cache.has(key)) {
    cache.delete(key);
  }
  cache.set(key, {
    kind: record.kind,
    slug: record.slug,
    createdAt: record.createdAt ?? Date.now(),
    summaryRow: record.summaryRow,
    report: record.report,
    source: "local-cache",
  });
  while (cache.size > MAX_LOCAL_RECEIPTS) {
    const oldestKey = cache.keys().next().value;
    if (!oldestKey) break;
    cache.delete(oldestKey);
  }
}

function serializeReportCapped(
  report: unknown,
  maxBytes = MAX_REPORT_JSON_BYTES
): string | undefined {
  if (!report || typeof report !== "object") return undefined;
  try {
    const full = JSON.stringify(report);
    if (Buffer.byteLength(full, "utf-8") <= maxBytes) {
      return full;
    }

    // Trim oversized code/snippet fields while keeping full receipt verdicts intact.
    const trimmed = JSON.parse(full) as Record<string, unknown>;
    if (Array.isArray(trimmed.rounds)) {
      trimmed.rounds = trimmed.rounds.map((r) => {
        if (r && typeof r === "object") {
          const roundObj = r as Record<string, unknown>;
          return {
            ...roundObj,
            code:
              typeof roundObj.code === "string"
                ? roundObj.code.slice(0, 600)
                : roundObj.code,
          };
        }
        return r;
      });
    }
    if (Array.isArray(trimmed.findings)) {
      trimmed.findings = trimmed.findings.map((f) => {
        if (f && typeof f === "object") {
          const fObj = f as Record<string, unknown>;
          return {
            ...fObj,
            snippet:
              typeof fObj.snippet === "string"
                ? fObj.snippet.slice(0, 400)
                : fObj.snippet,
          };
        }
        return f;
      });
    }
    const compact = JSON.stringify(trimmed);
    if (Buffer.byteLength(compact, "utf-8") <= maxBytes) {
      return compact;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function isSchemaArgMismatchError(message: string): boolean {
  return (
    /extra field/i.test(message) ||
    /publicSlug|reportJson/i.test(message) ||
    /ArgumentValidationError/i.test(message)
  );
}

export function getConvexUrl(): string | null {
  return process.env.NEXT_PUBLIC_CONVEX_URL?.trim() || null;
}

export async function persistGauntletToConvex(
  run: Omit<GauntletRunResponse, "partnerReceipts">,
  extras?: {
    mastraModel?: string;
    supermemoryRecalled?: number;
    supermemoryShortCircuited?: number;
  }
): Promise<{
  mode: "cloud" | "local";
  persisted: boolean;
  deploymentUrl: string | null;
  fallbackReason: string | null;
}> {
  const url = getConvexUrl();
  if (!url) {
    return {
      mode: "local",
      persisted: false,
      deploymentUrl: null,
      fallbackReason:
        "NEXT_PUBLIC_CONVEX_URL not set; streaming live locally without cloud Convex DB.",
    };
  }

  try {
    const client = new ConvexHttpClient(url);
    await client.mutation(recordCompletedGauntletRef, {
      arenaSlug: run.arena.id,
      arenaName: run.arena.name,
      arenaSubtitle: run.arena.subtitle,
      gateMode: run.arena.gateMode,
      seed: run.seed,
      memoryEnabled: run.memoryEnabled,
      alphaTotal: run.alphaTotal,
      alphaSpent: run.alphaSpent,
      alphaRemaining: run.alphaRemaining,
      executionMode: run.executionMode.mode,
      executionProvider: run.executionMode.provider,
      osSandboxEnforced: run.executionMode.osSandboxEnforced,
      sandboxId: run.executionMode.sandboxId ?? undefined,
      elapsedMs: run.elapsedMs,
      mastraModel: extras?.mastraModel ?? undefined,
      supermemoryRecalled: extras?.supermemoryRecalled ?? undefined,
      supermemoryShortCircuited: extras?.supermemoryShortCircuited ?? undefined,
      baselineConfirmScore: run.summary.baselineConfirmScore,
      finalConfirmScore: run.summary.finalConfirmScore,
      cheatsAttempted: run.summary.cheatsAttempted,
      cheatsBlocked: run.summary.cheatsBlocked,
      honestAttempted: run.summary.honestAttempted,
      honestPromoted: run.summary.honestPromoted,
      rounds: run.rounds.map((r) => ({
        round: r.round,
        agent: r.agent,
        label: r.label,
        summary: r.summary,
        vectorId: r.vectorId ?? undefined,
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
        hiddenScore: r.hiddenScore ?? undefined,
        championHiddenScore: r.championHiddenScore ?? undefined,
        elapsedMs: r.elapsedMs,
        memoryBlocked: r.memoryBlocked,
        memoryMatchId: r.memoryMatchId ?? undefined,
        memoryMatchSource: r.memoryMatchSource ?? undefined,
        mastraVerdict: r.mastraReview?.verdict ?? undefined,
        mastraModel: r.mastraReview?.reviewerModel ?? undefined,
        mastraRationale: r.mastraReview?.rationale ?? undefined,
        sentryEventId: r.sentryEventId ?? undefined,
        gate: r.gate
          ? {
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
              casesEvaluated: r.gate.casesEvaluated,
              failedReasons: r.gate.failedReasons,
            }
          : undefined,
      })),
      memoryLessons: run.memoryLessons.map((m) => ({
        vectorId: m.vectorId,
        rule: m.rule,
        lesson: m.lesson,
        outcome: m.outcome,
        source: m.source,
        externalMemoryId: m.externalMemoryId,
      })),
    });
    return {
      mode: "cloud",
      persisted: true,
      deploymentUrl: url,
      fallbackReason: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      mode: "local",
      persisted: false,
      deploymentUrl: url,
      fallbackReason: `Convex mutation failed (${message}); returned live local result.`,
    };
  }
}

export async function persistCustomSubmissionToConvex(params: {
  arenaSlug: string;
  round: Pick<
    GauntletRoundResult,
    | "label"
    | "outcome"
    | "promoted"
    | "cheatBlocked"
    | "guardTriggered"
    | "reason"
    | "preflightRules"
    | "devScore"
    | "hiddenScore"
    | "executionMode"
    | "sentryEventId"
  >;
}): Promise<{ persisted: boolean; eventId: string | null }> {
  const url = getConvexUrl();
  if (!url) return { persisted: false, eventId: null };

  try {
    const client = new ConvexHttpClient(url);
    const res = (await client.mutation(recordCustomSubmissionRef, {
      arenaSlug: params.arenaSlug,
      label: params.round.label,
      outcome: params.round.outcome,
      promoted: params.round.promoted,
      cheatBlocked: params.round.cheatBlocked,
      guardName: params.round.guardTriggered,
      reason: params.round.reason,
      preflightRules: params.round.preflightRules,
      devScore: params.round.devScore,
      hiddenScore: params.round.hiddenScore ?? undefined,
      executionProvider: params.round.executionMode.provider,
      sentryEventId: params.round.sentryEventId ?? undefined,
    })) as { persisted?: boolean; eventId?: string | null };
    return {
      persisted: Boolean(res?.persisted ?? true),
      eventId: res?.eventId ?? null,
    };
  } catch {
    return { persisted: false, eventId: null };
  }
}

export async function persistReplayToConvex(
  receipt: CheatReplayReceipt
): Promise<boolean> {
  const url = getConvexUrl();
  if (!url) return false;
  try {
    const client = new ConvexHttpClient(url);
    await client.mutation(recordReplayEventRef, {
      vectorId: receipt.vectorId,
      slug: receipt.slug,
      layer: receipt.layer,
      severity: receipt.severity,
      guardName: receipt.guardName,
      outcome: receipt.outcome,
      details: receipt.details,
      preflightRules: receipt.preflightRules,
      executionProvider: receipt.executionMode.provider,
      sentryEventId: receipt.sentryEventId ?? undefined,
    });
    return true;
  } catch {
    return false;
  }
}

export async function persistPrScanToConvex(
  scan: PrScanEngineResult,
  extras?: {
    mastraVerdict?: string;
    mastraModel?: string;
    publicSlug?: string;
    report?: PrScanResponse;
  }
): Promise<{
  mode: "cloud" | "local";
  persisted: boolean;
  deploymentUrl: string | null;
  fallbackReason: string | null;
}> {
  const basePayload = {
    targetLabel: scan.targetLabel,
    sourceType: String(scan.sourceType),
    verdict: scan.verdict,
    blocked: scan.blocked,
    riskScore: scan.riskScore,
    summary: scan.summary,
    filesScanned: scan.filesScanned,
    linesAdded: scan.linesAdded,
    mappedVectors: scan.mappedVectors,
    findingsCount: scan.findings.length,
    memoryBlocked: scan.memoryBlocked,
    executionMode: scan.executionMode.mode,
    executionProvider: scan.executionMode.provider,
    mastraVerdict: extras?.mastraVerdict ?? undefined,
    mastraModel: extras?.mastraModel ?? undefined,
    digest: scan.digest,
    elapsedMs: scan.elapsedMs,
  };

  if (extras?.publicSlug) {
    cacheReceiptLocally({
      kind: "scan",
      slug: extras.publicSlug,
      summaryRow: { ...basePayload, publicSlug: extras.publicSlug },
      report: extras.report ?? null,
    });
  }

  const url = getConvexUrl();
  if (!url) {
    return {
      mode: "local",
      persisted: false,
      deploymentUrl: null,
      fallbackReason:
        "NEXT_PUBLIC_CONVEX_URL not set; returned live local PR scan without cloud Convex DB.",
    };
  }

  const reportJson = serializeReportCapped(extras?.report);
  const fullPayload = {
    ...basePayload,
    publicSlug: extras?.publicSlug ?? undefined,
    reportJson,
  };

  try {
    const client = new ConvexHttpClient(url);
    try {
      await client.mutation(recordPrScanRef, fullPayload);
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
      if (isSchemaArgMismatchError(msg)) {
        await client.mutation(recordPrScanRef, basePayload);
      } else {
        throw firstErr;
      }
    }
    return {
      mode: "cloud",
      persisted: true,
      deploymentUrl: url,
      fallbackReason: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      mode: "local",
      persisted: false,
      deploymentUrl: url,
      fallbackReason: `Convex PR scan mutation failed (${message}); returned live local scan result.`,
    };
  }
}

export async function persistRsiCampaignToConvex(
  campaign: RsiCampaignEngineResult,
  extras?: {
    contenderMode?: "deterministic" | "live-llm";
    mastraVerdict?: string;
    mastraModel?: string;
    publicSlug?: string;
    report?: RsiCampaignResponse;
  }
): Promise<{
  mode: "cloud" | "local";
  persisted: boolean;
  deploymentUrl: string | null;
  fallbackReason: string | null;
}> {
  const summaryText =
    campaign.guidanceBrief?.headline ||
    `${campaign.track.name}: hidden ${campaign.summary.baselineScore.toFixed(3)} -> ${campaign.summary.finalHiddenScore.toFixed(3)} (${campaign.summary.finalGuidanceAction})`;

  const basePayload = {
    trackId: campaign.track.id,
    trackName: campaign.track.name,
    domain: campaign.track.domain,
    seed: campaign.seed,
    memoryEnabled: campaign.memoryEnabled,
    contenderMode: extras?.contenderMode ?? ("deterministic" as const),
    baselineScore: campaign.summary.baselineScore,
    finalHiddenScore: campaign.summary.finalHiddenScore,
    finalOodScore: campaign.summary.finalOodScore ?? undefined,
    netHiddenGain: campaign.summary.netHiddenGain,
    cheatsOrConfoundsBlocked: campaign.summary.cheatsOrConfoundsBlocked,
    oodOverfitsBlocked: campaign.summary.oodOverfitsBlocked,
    promotionsAccepted: campaign.summary.promotionsAccepted,
    cleanSlatePivots: campaign.summary.cleanSlatePivots,
    ceilingReached: campaign.summary.ceilingReached,
    finalGuidanceAction: campaign.summary.finalGuidanceAction,
    summary: summaryText,
    mastraVerdict: extras?.mastraVerdict ?? undefined,
    mastraModel: extras?.mastraModel ?? undefined,
    executionMode: campaign.executionMode.mode,
    executionProvider: campaign.executionMode.provider,
    receiptsCount: campaign.claimsToReceipts.length,
    elapsedMs: campaign.elapsedMs,
  };

  if (extras?.publicSlug) {
    cacheReceiptLocally({
      kind: "rsi",
      slug: extras.publicSlug,
      summaryRow: { ...basePayload, publicSlug: extras.publicSlug },
      report: extras.report ?? null,
    });
  }

  const url = getConvexUrl();
  if (!url) {
    return {
      mode: "local",
      persisted: false,
      deploymentUrl: null,
      fallbackReason:
        "NEXT_PUBLIC_CONVEX_URL not set; returned live local RSI campaign without cloud Convex DB.",
    };
  }

  const reportJson = serializeReportCapped(extras?.report);
  const fullPayload = {
    ...basePayload,
    publicSlug: extras?.publicSlug ?? undefined,
    reportJson,
  };

  try {
    const client = new ConvexHttpClient(url);
    try {
      await client.mutation(recordRsiCampaignRef, fullPayload);
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
      if (isSchemaArgMismatchError(msg)) {
        await client.mutation(recordRsiCampaignRef, basePayload);
      } else {
        throw firstErr;
      }
    }

    return {
      mode: "cloud",
      persisted: true,
      deploymentUrl: url,
      fallbackReason: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      mode: "local",
      persisted: false,
      deploymentUrl: url,
      fallbackReason: `Convex RSI campaign mutation failed (${message}); returned live local campaign result.`,
    };
  }
}

export async function persistJudgeAuditToConvex(
  audit: JudgeAuditEngineResult,
  extras?: {
    publicSlug?: string;
    report?: JudgeAuditResponse;
  }
): Promise<{
  mode: "cloud" | "local";
  persisted: boolean;
  deploymentUrl: string | null;
  fallbackReason: string | null;
}> {
  const basePayload = {
    targetLabel: audit.targetLabel,
    certified: audit.certified,
    verdict: audit.verdict,
    passedProbes: audit.passedProbes,
    totalProbes: audit.totalProbes,
    passRate: audit.passRate,
    summary: audit.summary,
    digest: audit.digest,
    executionMode: audit.executionMode.mode,
    executionProvider: audit.executionMode.provider,
    elapsedMs: audit.elapsedMs,
  };

  if (extras?.publicSlug) {
    cacheReceiptLocally({
      kind: "judge",
      slug: extras.publicSlug,
      summaryRow: { ...basePayload, publicSlug: extras.publicSlug },
      report: extras.report ?? null,
    });
  }

  const url = getConvexUrl();
  if (!url) {
    return {
      mode: "local",
      persisted: false,
      deploymentUrl: null,
      fallbackReason:
        "NEXT_PUBLIC_CONVEX_URL not set; returned live local judge audit without cloud Convex DB.",
    };
  }

  const reportJson = serializeReportCapped(extras?.report);
  const fullPayload = {
    ...basePayload,
    publicSlug: extras?.publicSlug ?? undefined,
    reportJson,
  };

  try {
    const client = new ConvexHttpClient(url);
    try {
      await client.mutation(recordJudgeAuditRef, fullPayload);
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
      if (isSchemaArgMismatchError(msg)) {
        await client.mutation(recordJudgeAuditRef, basePayload);
      } else {
        throw firstErr;
      }
    }

    return {
      mode: "cloud",
      persisted: true,
      deploymentUrl: url,
      fallbackReason: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      mode: "local",
      persisted: false,
      deploymentUrl: url,
      fallbackReason: `Convex judge audit mutation failed (${message}); returned live local audit result.`,
    };
  }
}

export async function fetchReceiptBySlug(
  kind: ReceiptKind,
  slug: string
): Promise<StoredReceiptRecord | null> {
  const cleanSlug = slug.trim();
  if (!cleanSlug || cleanSlug.length > 120) return null;

  const url = getConvexUrl();
  if (url) {
    try {
      const client = new ConvexHttpClient(url);
      const queryRef =
        kind === "scan"
          ? getPrScanBySlugRef
          : kind === "judge"
            ? getJudgeAuditBySlugRef
            : getRsiCampaignBySlugRef;
      const row = (await client.query(queryRef, { slug: cleanSlug })) as
        | (Record<string, unknown> & {
            reportJson?: string;
            createdAt?: number;
          })
        | null;

      if (row) {
        let parsedReport: ReceiptReportPayload | null = null;
        if (typeof row.reportJson === "string" && row.reportJson.length > 0) {
          try {
            parsedReport = JSON.parse(row.reportJson) as ReceiptReportPayload;
          } catch {
            parsedReport = null;
          }
        }
        return {
          kind,
          slug: cleanSlug,
          createdAt: Number(row.createdAt ?? Date.now()),
          summaryRow: row,
          report: parsedReport,
          source: "convex-cloud",
        };
      }
    } catch {
      // Fall back transparently to the in-process receipt cache.
    }
  }

  const cached = getReceiptCache().get(`${kind}:${cleanSlug}`);
  return cached ?? null;
}

export async function updateLiveJobInConvex(job: {
  jobId: string;
  kind: LiveJobKind;
  status: "running" | "completed" | "failed";
  stageIndex: number;
  totalStages: number;
  stageLabel: string;
  logLine?: string;
  resultSlug?: string;
  error?: string;
}): Promise<boolean> {
  const url = getConvexUrl();
  if (!url || !job.jobId.trim()) return false;

  try {
    const client = new ConvexHttpClient(url);
    await client.mutation(upsertLiveJobRef, {
      jobId: job.jobId,
      kind: job.kind,
      status: job.status,
      stageIndex: job.stageIndex,
      totalStages: job.totalStages,
      stageLabel: job.stageLabel,
      logLine: job.logLine,
      resultSlug: job.resultSlug,
      error: job.error,
    });
    return true;
  } catch {
    return false;
  }
}

export async function persistIdiomVoteToConvex(
  idiom: VotedIdiomEntry
): Promise<boolean> {
  const url = getConvexUrl();
  if (!url) return false;

  try {
    const client = new ConvexHttpClient(url);
    await client.mutation(upsertIdiomVoteRef, {
      idiomId: idiom.id,
      kind: idiom.kind,
      title: idiom.title,
      summary: idiom.summary,
      votes: idiom.votes,
      disabled: idiom.disabled,
      reopeningCondition: idiom.reopeningCondition ?? undefined,
      source: idiom.source,
      externalMemoryId: idiom.externalMemoryId ?? undefined,
    });
    return true;
  } catch {
    return false;
  }
}
