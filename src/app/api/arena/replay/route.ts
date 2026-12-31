import { NextResponse } from "next/server";
import { z } from "zod";
import { persistReplayToConvex } from "@/lib/convexBridge";
import { runEngineCommand } from "@/lib/localBridge";
import { isDaytonaConfigured, runEngineCommandInDaytona } from "@/lib/partners/daytona";
import { captureCheatTelemetry } from "@/lib/partners/sentry";
import { recordCheatSignatureLesson } from "@/lib/partners/supermemory";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import type { CheatReplayReceipt } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ReplaySchema = z.object({
  vectorId: z.string().min(2).max(64),
});

export async function POST(req: Request) {
  const rl = checkRateLimit(req, "arena-replay", { limit: 30, windowMs: 60_000 });
  if (!rl.ok) return rateLimitResponse(rl.retryAfterSec);

  try {
    const body = await req.json().catch(() => ({}));
    const parsed = ReplaySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "vectorId is required" },
        { status: 400 }
      );
    }

    let receipt = await runEngineCommand<CheatReplayReceipt>(
      ["replay", "--vector", parsed.data.vectorId],
      { timeoutMs: 25_000 }
    );

    const alreadyRanInDaytona =
      receipt.executionMode.mode === "cloud" && Boolean(receipt.executionMode.sandboxId);
    if (!alreadyRanInDaytona && isDaytonaConfigured()) {
      try {
        const cloud = await runEngineCommandInDaytona<CheatReplayReceipt>(
          ["replay", "--vector", parsed.data.vectorId],
          { timeoutSec: 30 }
        );
        receipt = cloud.data;
      } catch {
        // Keep honest local executionMode if cloud replay fails; never spoof cloud mode.
      }
    }
    const executionMode = receipt.executionMode;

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
