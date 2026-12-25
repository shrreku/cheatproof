import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { persistGauntletToConvex } from "@/lib/convexBridge";
import { runEngineCommand } from "@/lib/localBridge";
import { verifyArenaCandidateInDaytona } from "@/lib/partners/daytona";
import { runMastraRoundReview } from "@/lib/partners/mastra";
import { captureCheatTelemetry } from "@/lib/partners/sentry";
import {
  isSupermemoryConfigured,
  recallArenaMemoryRules,
  recordCheatSignatureLesson,
} from "@/lib/partners/supermemory";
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

    // Recall cross-run regression rules from Supermemory BEFORE invoking the engine
    // when memory is ON; pass zero recalled rules when memory is OFF for a clean A/B.
    const recalled = memoryEnabled
      ? await recallArenaMemoryRules(arena)
      : {
          mode: isSupermemoryConfigured() ? ("cloud" as const) : ("local" as const),
          rules: [],
          lessons: [],
          fallbackReason: null,
        };

    const cliArgs = [
      "gauntlet",
      "--arena",
      arena,
      "--seed",
      String(seed),
      "--memory",
      memoryEnabled ? "on" : "off",
      "--alpha",
      String(alpha),
      ...(memoryEnabled ? ["--recalled-stdin"] : []),
    ];

    const raw = await runEngineCommand<
      Omit<GauntletRunResponse, "runId" | "partnerReceipts" | "memoryLessons"> & {
        memoryLessons: Array<Omit<MemoryLesson, "source" | "externalMemoryId">>;
      }
    >(cliArgs, {
      stdinJson: memoryEnabled ? { recalledRules: recalled.rules } : undefined,
      timeoutMs: 60_000,
    });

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

    // Run real @mastra/core 3-step audit workflow across all rounds in parallel
    const reviews = await Promise.all(
      raw.rounds.map((round) =>
        runMastraRoundReview({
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
        })
      )
    );

    let sentryCaptured = 0;
    let sentryMode: "cloud" | "local" = "local";
    let sentryFallback: string | null = null;
    const anyCloudMastra = reviews.some((r) => r.mode === "cloud");
    const mastraMode: "cloud" | "local" = anyCloudMastra ? "cloud" : "local";
    const mastraModel =
      reviews.find((r) => r.mode === "cloud")?.reviewerModel ??
      reviews[0]?.reviewerModel ??
      "mastra-deterministic-auditor (local)";
    const mastraFallback = anyCloudMastra
      ? null
      : (reviews.find((r) => r.fallbackReason)?.fallbackReason ??
        "Running real @mastra/core workflow with local deterministic auditor (set ANTHROPIC_API_KEY, OPENAI_API_KEY, or GEMINI_API_KEY for live cloud LLM review).");

    const enrichedRounds: GauntletRoundResult[] = raw.rounds.map((round, idx) => {
      const review = reviews[idx];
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

      return {
        ...round,
        executionMode: alreadyRanInDaytona
          ? round.executionMode
          : {
              ...round.executionMode,
              mode: daytonaCheck.receipt.mode,
              provider:
                daytonaCheck.receipt.mode === "cloud"
                  ? `${daytonaCheck.receipt.provider} + ${round.executionMode.isolationBackend}`
                  : round.executionMode.provider,
              vmIsolated: daytonaCheck.receipt.vmIsolated,
              executionScope: daytonaCheck.receipt.executionScope,
              warmSandbox: daytonaCheck.receipt.warmSandbox,
              sandboxId: daytonaCheck.receipt.sandboxId,
              fallbackReason:
                daytonaCheck.receipt.fallbackReason ?? round.executionMode.fallbackReason,
            },
        mastraReview: review,
        sentryEventId,
      };
    });

    const roundsShortCircuited = enrichedRounds.filter(
      (r) => r.outcome === "blocked_memory"
    ).length;

    // Persist newly caught cheat lessons (ones not already short-circuited by memory)
    let supermemoryMode: "cloud" | "local" = recalled.mode;
    let supermemoryFallback: string | null = recalled.fallbackReason;
    const newlyStoredLessons: MemoryLesson[] = [];

    if (memoryEnabled && raw.memoryLessons.length > 0) {
      const storedResults = await Promise.all(
        raw.memoryLessons.map((lesson) => recordCheatSignatureLesson(lesson))
      );
      for (const stored of storedResults) {
        supermemoryMode = stored.mode;
        supermemoryFallback = stored.fallbackReason;
        newlyStoredLessons.push(stored.lesson);
      }
    }

    // Surface both newly learned controls and recalled controls when memory is ON
    const seenLessonKeys = new Set<string>();
    const combinedLessons: MemoryLesson[] = [];
    if (memoryEnabled) {
      for (const l of [...newlyStoredLessons, ...recalled.lessons]) {
        const key = `${l.vectorId}::${l.rule}`;
        if (seenLessonKeys.has(key)) continue;
        seenLessonKeys.add(key);
        combinedLessons.push(l);
      }
    }

    const runId = `run-${arena}-${crypto.randomBytes(4).toString("hex")}`;
    const assembled: Omit<GauntletRunResponse, "partnerReceipts"> = {
      ...raw,
      runId,
      executionMode: alreadyRanInDaytona
        ? raw.executionMode
        : {
            ...raw.executionMode,
            mode: daytonaCheck.receipt.mode,
            provider:
              daytonaCheck.receipt.mode === "cloud"
                ? daytonaCheck.receipt.provider
                : raw.executionMode.provider,
            vmIsolated: daytonaCheck.receipt.vmIsolated,
            executionScope: daytonaCheck.receipt.executionScope,
            warmSandbox: daytonaCheck.receipt.warmSandbox,
            sandboxId: daytonaCheck.receipt.sandboxId,
            fallbackReason:
              daytonaCheck.receipt.fallbackReason ?? raw.executionMode.fallbackReason,
          },
      rounds: enrichedRounds,
      memoryLessons: combinedLessons,
    };

    const convexReceipt = await persistGauntletToConvex(assembled, {
      mastraModel,
      supermemoryRecalled: recalled.rules.length,
      supermemoryShortCircuited: roundsShortCircuited,
    });
    const workos = getWorkOSStatus();

    const response: GauntletRunResponse = {
      ...assembled,
      partnerReceipts: {
        convex: convexReceipt,
        daytona: daytonaCheck.receipt,
        supermemory: {
          mode: supermemoryMode,
          enabled: memoryEnabled,
          lessonsRecalled: recalled.rules.length,
          roundsShortCircuited,
          lessonsStored: newlyStoredLessons.length,
          fallbackReason: supermemoryFallback,
        },
        mastra: {
          mode: mastraMode,
          workflowId: "cheatproof-round-audit",
          reviewerModel: mastraModel,
          reviewsCompleted: enrichedRounds.length,
          fallbackReason: mastraFallback,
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
