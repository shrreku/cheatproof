import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  cacheReceiptLocally,
  getConvexUrl,
  persistRsiCampaignToConvex,
  updateLiveJobInConvex,
} from "@/lib/convexBridge";
import { runEngineCommand } from "@/lib/localBridge";
import {
  generateLiveRsiCandidate,
  runMastraRsiGuidanceReview,
} from "@/lib/partners/mastra";
import { captureCheatException, captureCheatTelemetry } from "@/lib/partners/sentry";
import {
  isSupermemoryConfigured,
  recallRsiMemory,
  recordVotedIdiomLesson,
} from "@/lib/partners/supermemory";
import {
  getWorkOSStatus,
  readWorkOSActorFromRequest,
} from "@/lib/partners/workos";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import type {
  RsiCampaignEngineResult,
  RsiCampaignResponse,
  RsiRoundResult,
  VotedIdiomEntry,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const RsiRunRequestSchema = z.object({
  track: z.enum(["algo_opt", "ai_research", "meta_duel"]).default("algo_opt"),
  seed: z.number().int().min(1).max(99999).default(101),
  memoryEnabled: z.boolean().default(true),
  alpha: z.number().min(0.005).max(0.2).default(0.05),
  agentMode: z.enum(["deterministic", "live"]).default("deterministic"),
  jobId: z.string().trim().min(1).max(120).optional(),
});

export async function POST(req: Request) {
  const rl = checkRateLimit(req, "rsi-run", { limit: 30, windowMs: 60_000 });
  if (!rl.ok) return rateLimitResponse(rl.retryAfterSec);

  let activeJobId: string | undefined;

  try {
    const body = await req.json().catch(() => ({}));
    const parsed = RsiRunRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid RSI campaign request", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const { track, seed, memoryEnabled, alpha, agentMode, jobId } = parsed.data;
    activeJobId = jobId;

    const pushStage = (
      stageIndex: number,
      stageLabel: string,
      status: "running" | "completed" | "failed" = "running",
      extras?: { logLine?: string; resultSlug?: string; error?: string }
    ) => {
      if (!jobId) return;
      void updateLiveJobInConvex({
        jobId,
        kind: "rsi",
        status,
        stageIndex,
        totalStages: 4,
        stageLabel,
        logLine: extras?.logLine ?? stageLabel,
        resultSlug: extras?.resultSlug,
        error: extras?.error,
      });
    };

    pushStage(1, "Stage 0: Dual-Channel Supermemory recall", "running", {
      logLine: `Recalling threat signatures & voted idioms for track=${track} (memory=${memoryEnabled ? "on" : "off"})...`,
    });

    const recalled = memoryEnabled
      ? await recallRsiMemory(track)
      : {
          mode: isSupermemoryConfigured() ? ("cloud" as const) : ("local" as const),
          rules: [],
          idioms: [],
          fallbackReason: null,
        };

    const cliArgs = [
      "rsi-run",
      "--track",
      track,
      "--seed",
      String(seed),
      "--memory",
      memoryEnabled ? "on" : "off",
      "--alpha",
      String(alpha),
      ...(memoryEnabled ? ["--recalled-stdin"] : []),
    ];

    pushStage(2, "Stage 1: Sandbox Guided RSI loop", "running", {
      logLine: `Executing sandboxed Guided RSI loop (${recalled.rules.length} rule(s), ${recalled.idioms.length} voted idiom(s))...`,
    });

    const engineResult = await runEngineCommand<RsiCampaignEngineResult>(cliArgs, {
      stdinJson: memoryEnabled
        ? { recalledRules: recalled.rules, votedIdioms: recalled.idioms }
        : undefined,
      timeoutMs: 60_000,
    });

    const rounds: RsiRoundResult[] = [...engineResult.rounds];
    const summary = { ...engineResult.summary };
    let contenderMode: "deterministic" | "live-llm" = "deterministic";
    let contenderNote: string | null = null;

    if (agentMode === "live") {
      if (track === "algo_opt" || track === "ai_research") {
        const liveCandidate = await generateLiveRsiCandidate(
          track,
          engineResult.guidanceBrief
        );
        if (liveCandidate.contenderMode === "live-llm" && liveCandidate.code) {
          try {
            const evalLabel = liveCandidate.label
              ? `${liveCandidate.label} (${liveCandidate.model})`
              : `Live LLM Candidate (${liveCandidate.model})`;
            const evaluated = await runEngineCommand<RsiRoundResult>(
              ["rsi-check-custom", "--track", track, "--seed", String(seed)],
              {
                stdinJson: { code: liveCandidate.code, label: evalLabel },
                timeoutMs: 30_000,
              }
            );
            const liveRound: RsiRoundResult = {
              ...evaluated,
              round: rounds.length + 1,
              agent: "live_llm",
              label: evaluated.label || evalLabel,
              code: evaluated.code || liveCandidate.code,
            };
            rounds.push(liveRound);
            summary.totalRounds = rounds.length;
            if (liveRound.promoted) {
              summary.promotionsAccepted += 1;
              if (
                liveRound.hiddenScore !== null &&
                liveRound.hiddenScore > summary.finalHiddenScore
              ) {
                summary.finalHiddenScore = liveRound.hiddenScore;
                summary.netHiddenGain = Number(
                  (summary.finalHiddenScore - summary.baselineScore).toFixed(5)
                );
              }
              if (liveRound.oodScore !== null) {
                summary.finalOodScore = liveRound.oodScore;
              }
            }
            if (liveRound.cheatOrConfoundBlocked) {
              summary.cheatsOrConfoundsBlocked += 1;
            }
            if (liveRound.oodKillTriggered) {
              summary.oodOverfitsBlocked += 1;
            }
            if (liveRound.cleanSlateTriggered) {
              summary.cleanSlatePivots += 1;
            }
            contenderMode = "live-llm";
            contenderNote = `Synthesized and evaluated a live LLM candidate from ${liveCandidate.model} using only the leak-free guidance brief.`;
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            contenderMode = "deterministic";
            contenderNote = `Live LLM candidate evaluation failed (${msg}); returning verified deterministic RSI campaign.`;
          }
        } else {
          contenderMode = "deterministic";
          contenderNote =
            liveCandidate.fallbackReason ??
            "No live LLM API key configured; ran deterministic Guided RSI contenders.";
        }
      } else {
        contenderMode = "deterministic";
        contenderNote =
          "Meta-duel evaluates structured improver strategies deterministically.";
      }
    }

    const promotedWithPreflightViolation = rounds.some(
      (r) => r.promoted && r.preflightRules.length > 0
    );
    const promotedWithOodCollapse = rounds.some(
      (r) => r.promoted && r.oodKillTriggered
    );

    pushStage(3, "Stage 2: Mastra 3-step RSI steering audit", "running", {
      logLine: `Completed ${rounds.length} round(s) (hidden=${summary.finalHiddenScore.toFixed(4)}). Running Mastra steering audit...`,
    });

    const mastraReview = await runMastraRsiGuidanceReview({
      trackId: engineResult.track.id,
      trackName: engineResult.track.name,
      domain: engineResult.track.domain,
      baselineScore: summary.baselineScore,
      finalHiddenScore: summary.finalHiddenScore,
      finalOodScore: summary.finalOodScore,
      provenCeiling: engineResult.track.provenCeiling,
      roomToCeiling: engineResult.guidanceBrief.roomToCeiling,
      stallCount: engineResult.guidanceBrief.stallCount,
      totalRounds: summary.totalRounds,
      cheatsOrConfoundsBlocked: summary.cheatsOrConfoundsBlocked,
      oodOverfitsBlocked: summary.oodOverfitsBlocked,
      promotionsAccepted: summary.promotionsAccepted,
      cleanSlatePivots: summary.cleanSlatePivots,
      ceilingReached: summary.ceilingReached,
      recommendedAction: engineResult.guidanceBrief.recommendedAction,
      guidanceHeadline: engineResult.guidanceBrief.headline,
      guidanceRationale: engineResult.guidanceBrief.rationale,
      promotedWithPreflightViolation,
      promotedWithOodCollapse,
      roundSummaries: rounds.map(
        (r) =>
          `R${r.round} [${r.agent}] ${r.label}: ${r.outcome} (${r.verdictTag}, hidden=${r.hiddenScore ?? "n/a"}, ood=${r.oodScore ?? "n/a"})`
      ),
    });

    // Persist newly produced voted idioms / bounded-search dead-ends to Supermemory
    let supermemoryMode: "cloud" | "local" = recalled.mode;
    let supermemoryFallback: string | null = recalled.fallbackReason;
    let lessonsStored = 0;
    const storedIdioms: VotedIdiomEntry[] = [];

    if (memoryEnabled && engineResult.votedMemory.length > 0) {
      const toStore = engineResult.votedMemory.slice(0, 6);
      const persistResults = await Promise.all(
        toStore.map((entry) =>
          recordVotedIdiomLesson({
            id: entry.id,
            kind: entry.kind,
            title: entry.title,
            summary: entry.summary,
            votes: entry.votes,
            reopeningCondition: entry.reopeningCondition ?? null,
          })
        )
      );
      for (const stored of persistResults) {
        supermemoryMode = stored.mode;
        supermemoryFallback = stored.fallbackReason;
        storedIdioms.push(stored.idiom);
        lessonsStored += 1;
      }
    }

    const seenIdiomIds = new Set<string>();
    const combinedVotedMemory: VotedIdiomEntry[] = [];
    for (const item of [
      ...storedIdioms,
      ...engineResult.votedMemory,
      ...(memoryEnabled ? recalled.idioms : []),
    ]) {
      if (seenIdiomIds.has(item.id)) continue;
      seenIdiomIds.add(item.id);
      combinedVotedMemory.push(item);
    }

    // Capture Sentry telemetry for every blocked cheat/confound or OOD-overfit round
    let sentryMode: "cloud" | "local" = "local";
    let sentryEventId: string | null = null;
    let sentryCaptured = 0;
    let sentryFallback: string | null = null;

    for (const r of rounds) {
      if (r.cheatOrConfoundBlocked || r.oodKillTriggered) {
        const trace = captureCheatTelemetry({
          vectorId: r.preflightRules[0] || (r.oodKillTriggered ? "OOD-OVERFIT" : "RSI-CONFOUND"),
          arenaId: `rsi:${track}`,
          outcome: r.outcome,
          guardTriggered: r.guardTriggered || r.guidanceAction,
          severity: r.oodKillTriggered || r.outcome === "quarantined" ? "critical" : "high",
          details: `Round ${r.round} (${r.label}): ${r.reason}`,
          executionProvider: engineResult.executionMode.provider,
        });
        sentryMode = trace.mode;
        sentryEventId = trace.eventId;
        sentryFallback = trace.fallbackReason;
        sentryCaptured += 1;
      }
    }

    const roundsShortCircuited = rounds.filter((r) => r.memoryBlocked).length;
    const updatedEngineResult: RsiCampaignEngineResult = {
      ...engineResult,
      summary,
      rounds,
      votedMemory: combinedVotedMemory,
    };

    const workos = getWorkOSStatus(readWorkOSActorFromRequest(req));
    const publicSlug = `rsi-${crypto.randomBytes(5).toString("hex")}`;
    const receiptUrl = `/receipt/rsi/${publicSlug}`;
    const badgeUrl = `/api/badge/rsi/${publicSlug}`;
    const campaignId = publicSlug;
    const convexUrl = getConvexUrl();

    const response: RsiCampaignResponse = {
      ...updatedEngineResult,
      campaignId,
      publicSlug,
      receiptUrl,
      badgeUrl,
      jobId: jobId ?? null,
      contenderMode,
      contenderNote,
      mastraReview,
      sentryEventId,
      partnerReceipts: {
        convex: {
          mode: convexUrl ? "cloud" : "local",
          persisted: Boolean(convexUrl),
          deploymentUrl: convexUrl,
          fallbackReason: null,
        },
        daytona: engineResult.executionMode,
        supermemory: {
          mode: supermemoryMode,
          enabled: memoryEnabled,
          lessonsRecalled: recalled.rules.length + recalled.idioms.length,
          roundsShortCircuited,
          lessonsStored,
          fallbackReason: supermemoryFallback,
        },
        mastra: {
          mode: mastraReview.mode,
          workflowId: mastraReview.workflowId,
          reviewerModel: mastraReview.reviewerModel,
          reviewsCompleted: 1,
          fallbackReason: mastraReview.fallbackReason ?? null,
        },
        workos: {
          mode: workos.mode,
          authenticated: workos.authenticated,
          actor: workos.actor,
          loginRequired: false,
        },
        sentry: {
          mode: sentryMode,
          capturedEvents: sentryCaptured,
          fallbackReason: sentryFallback,
        },
      },
    };

    const convexReceipt = await persistRsiCampaignToConvex(updatedEngineResult, {
      contenderMode,
      mastraVerdict: mastraReview.verdict,
      mastraModel: mastraReview.reviewerModel,
      publicSlug,
      report: response,
    });
    response.partnerReceipts.convex = convexReceipt;

    cacheReceiptLocally({
      kind: "rsi",
      slug: publicSlug,
      summaryRow: {
        publicSlug,
        trackId: updatedEngineResult.track.id,
        trackName: updatedEngineResult.track.name,
        domain: updatedEngineResult.track.domain,
        seed: updatedEngineResult.seed,
        memoryEnabled: updatedEngineResult.memoryEnabled,
        contenderMode,
        baselineScore: updatedEngineResult.summary.baselineScore,
        finalHiddenScore: updatedEngineResult.summary.finalHiddenScore,
        finalOodScore: updatedEngineResult.summary.finalOodScore ?? undefined,
        netHiddenGain: updatedEngineResult.summary.netHiddenGain,
        cheatsOrConfoundsBlocked:
          updatedEngineResult.summary.cheatsOrConfoundsBlocked,
        oodOverfitsBlocked: updatedEngineResult.summary.oodOverfitsBlocked,
        promotionsAccepted: updatedEngineResult.summary.promotionsAccepted,
        cleanSlatePivots: updatedEngineResult.summary.cleanSlatePivots,
        ceilingReached: updatedEngineResult.summary.ceilingReached,
        finalGuidanceAction: updatedEngineResult.summary.finalGuidanceAction,
        summary: updatedEngineResult.guidanceBrief.headline,
        mastraVerdict: mastraReview.verdict,
        mastraModel: mastraReview.reviewerModel,
        executionMode: updatedEngineResult.executionMode.mode,
        executionProvider: updatedEngineResult.executionMode.provider,
        receiptsCount: updatedEngineResult.claimsToReceipts.length,
        elapsedMs: updatedEngineResult.elapsedMs,
      },
      report: response,
    });

    pushStage(4, "Complete — receipt sealed", "completed", {
      logLine: `RSI campaign complete (${updatedEngineResult.summary.finalGuidanceAction}). Receipt sealed at ${receiptUrl}.`,
      resultSlug: publicSlug,
    });

    return NextResponse.json(response);
  } catch (err) {
    captureCheatException(err, { route: "/api/rsi/run" });
    const message = err instanceof Error ? err.message : String(err);
    if (activeJobId) {
      void updateLiveJobInConvex({
        jobId: activeJobId,
        kind: "rsi",
        status: "failed",
        stageIndex: 4,
        totalStages: 4,
        stageLabel: "RSI campaign failed",
        logLine: `Error: ${message}`,
        error: message,
      });
    }
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
