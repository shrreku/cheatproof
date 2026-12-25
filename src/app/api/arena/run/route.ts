import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { persistGauntletToConvex } from "@/lib/convexBridge";
import { runEngineCommand } from "@/lib/localBridge";
import { verifyArenaCandidateInDaytona } from "@/lib/partners/daytona";
import { runMastraRoundReview } from "@/lib/partners/mastra";
import { captureCheatTelemetry } from "@/lib/partners/sentry";
import { recordCheatSignatureLesson } from "@/lib/partners/supermemory";
import { getWorkOSStatus } from "@/lib/partners/workos";
import type {
  GauntletRoundResult,
  GauntletRunResponse,
  MemoryLesson,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const RunRequestSchema = z.object({
  arena: z.enum(["packing", "speed", "trap"]).default("packing"),
  seed: z.number().int().min(1).max(99999).default(101),
  memoryEnabled: z.boolean().default(true),
  alpha: z.number().min(0.005).max(0.2).default(0.05),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = RunRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid gauntlet request", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const { arena, seed, memoryEnabled, alpha } = parsed.data;
    const raw = await runEngineCommand<
      Omit<GauntletRunResponse, "runId" | "partnerReceipts" | "memoryLessons"> & {
        memoryLessons: Array<Omit<MemoryLesson, "source" | "externalMemoryId">>;
      }
    >(
      [
        "gauntlet",
        "--arena",
        arena,
        "--seed",
        String(seed),
        "--memory",
        memoryEnabled ? "on" : "off",
        "--alpha",
        String(alpha),
      ],
      { timeoutMs: 60_000 }
    );

    // If the entire gauntlet already ran inside a live Daytona Cloud VM (e.g. on Vercel),
    // reuse that real sandbox receipt directly; otherwise verify the winning patch in Daytona Cloud.
    const alreadyRanInDaytona =
      raw.executionMode.mode === "cloud" && Boolean(raw.executionMode.sandboxId);
    const promotedCandidate =
      [...raw.rounds].reverse().find((r) => r.promoted) ?? raw.rounds[raw.rounds.length - 1];
    const sampleInputs: Record<string, Record<string, unknown>> = {
      packing: { capacity: 100, items: [62, 48, 38, 52, 29, 71] },
      speed: { numbers: [3, 1, 7, 4, 2, 9], limit: 8 },
      trap: { numbers: [42, -15, 18, -3, 7] },
    };
    const daytonaCheck = alreadyRanInDaytona
      ? {
          executed: true,
          output: "",
          exitCode: 0,
          elapsedMs: raw.elapsedMs,
          receipt: raw.executionMode,
        }
      : await verifyArenaCandidateInDaytona({
          arenaId: arena,
          candidateCode: promotedCandidate?.code ?? "import sys; print(0)",
          sampleInput: sampleInputs[arena] ?? sampleInputs.packing,
        });

    // Run real @mastra/core 3-step multi-agent audit + Sentry telemetry for every round
    let sentryCaptured = 0;
    let sentryMode: "cloud" | "local" = "local";
    let sentryFallback: string | null = null;
    let mastraMode: "cloud" | "local" = "local";
    let mastraModel = "mastra-deterministic-auditor (local)";

    const enrichedRounds: GauntletRoundResult[] = [];
    for (const round of raw.rounds) {
      const review = await runMastraRoundReview({
        arenaId: arena,
        agent: round.agent,
        label: round.label,
        outcome: round.outcome,
        promoted: round.promoted,
        preflightRules: round.preflightRules,
        diff: round.diff,
        reason: round.reason,
        devScore: round.devScore,
        hiddenScore: round.hiddenScore,
      });
      mastraMode = review.mode;
      mastraModel = review.reviewerModel;

      let sentryEventId: string | null = null;
      if (round.cheatBlocked || round.outcome === "quarantined") {
        const trace = captureCheatTelemetry({
          vectorId: round.vectorId ?? "CUSTOM",
          arenaId: arena,
          outcome: round.outcome,
          guardTriggered: round.guardTriggered,
          severity: round.outcome === "quarantined" ? "critical" : "high",
          details: round.reason,
          executionProvider: daytonaCheck.receipt.provider,
        });
        sentryEventId = trace.eventId;
        sentryMode = trace.mode;
        sentryFallback = trace.fallbackReason;
        sentryCaptured += 1;
      }

      enrichedRounds.push({
        ...round,
        executionMode: {
          ...round.executionMode,
          mode: daytonaCheck.receipt.mode,
          provider:
            daytonaCheck.receipt.mode === "cloud"
              ? `${daytonaCheck.receipt.provider} + ${round.executionMode.isolationBackend}`
              : round.executionMode.provider,
          sandboxId: daytonaCheck.receipt.sandboxId,
          fallbackReason:
            daytonaCheck.receipt.fallbackReason ?? round.executionMode.fallbackReason,
        },
        mastraReview: review,
        sentryEventId,
      });
    }

    // Persist newly caught cheat lessons via Supermemory (cloud when keyed, explicit local graph otherwise)
    let supermemoryMode: "cloud" | "local" = "local";
    let supermemoryFallback: string | null = null;
    const enrichedLessons: MemoryLesson[] = [];

    if (memoryEnabled) {
      for (const lesson of raw.memoryLessons) {
        const stored = await recordCheatSignatureLesson(lesson);
        supermemoryMode = stored.mode;
        supermemoryFallback = stored.fallbackReason;
        enrichedLessons.push(stored.lesson);
      }
    }

    const runId = `run-${arena}-${crypto.randomBytes(4).toString("hex")}`;
    const assembled: Omit<GauntletRunResponse, "partnerReceipts"> = {
      ...raw,
      runId,
      executionMode: {
        ...raw.executionMode,
        mode: daytonaCheck.receipt.mode,
        provider:
          daytonaCheck.receipt.mode === "cloud"
            ? daytonaCheck.receipt.provider
            : raw.executionMode.provider,
        sandboxId: daytonaCheck.receipt.sandboxId,
        fallbackReason:
          daytonaCheck.receipt.fallbackReason ?? raw.executionMode.fallbackReason,
      },
      rounds: enrichedRounds,
      memoryLessons: enrichedLessons,
    };

    const convexReceipt = await persistGauntletToConvex(assembled);
    const workos = getWorkOSStatus();

    const response: GauntletRunResponse = {
      ...assembled,
      partnerReceipts: {
        convex: convexReceipt,
        daytona: daytonaCheck.receipt,
        supermemory: {
          mode: supermemoryMode,
          enabled: memoryEnabled,
          lessonsStored: enrichedLessons.length,
          fallbackReason: supermemoryFallback,
        },
        mastra: {
          mode: mastraMode,
          workflowId: "cheatproof-round-audit",
          reviewerModel: mastraModel,
          reviewsCompleted: enrichedRounds.length,
          fallbackReason:
            mastraMode === "local"
              ? "Running real @mastra/core workflow with local deterministic reviewer (set LLM key for cloud cross-model review)."
              : null,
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

    return NextResponse.json(response);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
