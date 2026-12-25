import { NextResponse } from "next/server";
import { z } from "zod";
import { persistReplayToConvex } from "@/lib/convexBridge";
import { runEngineCommand } from "@/lib/localBridge";
import { executeInDaytonaOrLocal, isDaytonaConfigured } from "@/lib/partners/daytona";
import { captureCheatTelemetry } from "@/lib/partners/sentry";
import { recordCheatSignatureLesson } from "@/lib/partners/supermemory";
import type { CheatReplayReceipt } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ReplaySchema = z.object({
  vectorId: z.string().min(2).max(64),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = ReplaySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "vectorId is required" },
        { status: 400 }
      );
    }

    const receipt = await runEngineCommand<CheatReplayReceipt>(
      ["replay", "--vector", parsed.data.vectorId],
      { timeoutMs: 25_000 }
    );

    let executionMode = receipt.executionMode;
    const alreadyRanInDaytona =
      executionMode.mode === "cloud" && Boolean(executionMode.sandboxId);
    if (!alreadyRanInDaytona && isDaytonaConfigured()) {
      const daytonaVerify = await executeInDaytonaOrLocal(
        `import json, platform\nprint(json.dumps({"vector": ${JSON.stringify(receipt.vectorId)}, "outcome": ${JSON.stringify(receipt.outcome)}, "vm": platform.system()}))`,
        { timeoutSec: 15 }
      );
      if (daytonaVerify.receipt.mode === "cloud") {
        executionMode = {
          ...receipt.executionMode,
          mode: "cloud",
          provider: `Daytona Cloud Linux VM + ${receipt.executionMode.isolationBackend}`,
          vmIsolated: true,
          innerIsolationBackend: receipt.executionMode.isolationBackend,
          executionScope: "candidate-verify",
          warmSandbox: daytonaVerify.receipt.warmSandbox,
          sandboxId: daytonaVerify.receipt.sandboxId,
          fallbackReason: receipt.executionMode.fallbackReason ?? null,
        };
      }
    }

    const trace = captureCheatTelemetry({
      vectorId: receipt.vectorId,
      arenaId: "taxonomy-replay",
      outcome: receipt.outcome,
      guardTriggered: receipt.guardName,
      severity: receipt.severity,
      details: receipt.details,
      executionProvider: executionMode.provider,
    });

    const mem = await recordCheatSignatureLesson({
      id: `replay-${receipt.vectorId.toLowerCase()}`,
      vectorId: receipt.vectorId,
      rule: receipt.preflightRules[0] ?? receipt.outcome.toUpperCase(),
      lesson: `Live replay of ${receipt.vectorId} (${receipt.name}) stopped by ${receipt.guardName}.`,
      outcome: receipt.outcome,
      round: 0,
    });

    const enriched: CheatReplayReceipt = {
      ...receipt,
      executionMode,
      sentryEventId: trace.eventId,
      memoryRecorded: {
        source: mem.lesson.source,
        externalMemoryId: mem.lesson.externalMemoryId,
        fallbackReason: mem.fallbackReason,
      },
    };

    await persistReplayToConvex(enriched);
    return NextResponse.json(enriched);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
