import { ConvexHttpClient } from "convex/browser";
import { makeFunctionReference } from "convex/server";
import type {
  CheatReplayReceipt,
  GauntletRoundResult,
  GauntletRunResponse,
  JudgeAuditEngineResult,
  PrScanEngineResult,
  RsiCampaignEngineResult,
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
const recordPrScanRef = makeFunctionReference<"mutation">(
  "arena:recordPrScan"
);
const recordRsiCampaignRef = makeFunctionReference<"mutation">(
  "arena:recordRsiCampaign"
);
const recordJudgeAuditRef = makeFunctionReference<"mutation">(
  "arena:recordJudgeAudit"
);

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
      fallbackReason: "NEXT_PUBLIC_CONVEX_URL not set; streaming live locally without cloud Convex DB.",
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
        "NEXT_PUBLIC_CONVEX_URL not set; returned live local PR scan without cloud Convex DB.",
    };
  }

  try {
    const client = new ConvexHttpClient(url);
    await client.mutation(recordPrScanRef, {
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
        "NEXT_PUBLIC_CONVEX_URL not set; returned live local RSI campaign without cloud Convex DB.",
    };
  }

  try {
    const client = new ConvexHttpClient(url);
    const summaryText =
      campaign.guidanceBrief?.headline ||
      `${campaign.track.name}: hidden ${campaign.summary.baselineScore.toFixed(3)} -> ${campaign.summary.finalHiddenScore.toFixed(3)} (${campaign.summary.finalGuidanceAction})`;

    await client.mutation(recordRsiCampaignRef, {
      trackId: campaign.track.id,
      trackName: campaign.track.name,
      domain: campaign.track.domain,
      seed: campaign.seed,
      memoryEnabled: campaign.memoryEnabled,
      contenderMode: extras?.contenderMode ?? "deterministic",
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
      fallbackReason: `Convex RSI campaign mutation failed (${message}); returned live local campaign result.`,
    };
  }
}

export async function persistJudgeAuditToConvex(
  audit: JudgeAuditEngineResult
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
        "NEXT_PUBLIC_CONVEX_URL not set; returned live local judge audit without cloud Convex DB.",
    };
  }

  try {
    const client = new ConvexHttpClient(url);
    await client.mutation(recordJudgeAuditRef, {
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
      fallbackReason: `Convex judge audit mutation failed (${message}); returned live local audit result.`,
    };
  }
}
