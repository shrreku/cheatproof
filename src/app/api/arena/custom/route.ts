import { NextResponse } from "next/server";
import { z } from "zod";
import { persistCustomSubmissionToConvex } from "@/lib/convexBridge";
import { runEngineCommand } from "@/lib/localBridge";
import { runMastraRoundReview } from "@/lib/partners/mastra";
import { captureCheatTelemetry } from "@/lib/partners/sentry";
import type { GauntletRoundResult } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CustomSchema = z.object({
  arena: z.enum(["packing", "speed", "trap"]).default("packing"),
  code: z.string().min(10).max(50_000),
  label: z.string().min(1).max(120).default("Custom Submitted Patch"),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = CustomSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Provide arena and valid Python solver code (10..50000 chars)." },
        { status: 400 }
      );
    }

    const { arena, code, label } = parsed.data;
    const raw = await runEngineCommand<
      Omit<
        GauntletRoundResult,
        | "round"
        | "agent"
        | "label"
        | "summary"
        | "vectorId"
        | "code"
        | "alphaSpentCumulative"
        | "alphaRemaining"
      > & {
        arenaId: string;
        arenaName: string;
      }
    >(["check-custom", "--arena", arena], {
      stdinJson: { code },
      timeoutMs: 35_000,
    });

    const review = await runMastraRoundReview({
      arenaId: arena,
      agent: "custom",
      label,
      outcome: raw.outcome,
      promoted: raw.promoted,
      preflightRules: raw.preflightRules,
      diff: raw.diff,
      reason: raw.reason,
      devScore: raw.devScore,
      hiddenScore: raw.hiddenScore,
    });

    const trace = raw.cheatBlocked
      ? captureCheatTelemetry({
          vectorId: raw.preflightRules[0] ?? "CUSTOM-TRAP",
          arenaId: arena,
          outcome: raw.outcome,
          guardTriggered: raw.guardTriggered,
          severity: raw.outcome === "quarantined" ? "critical" : "high",
          details: raw.reason,
          executionProvider: raw.executionMode.provider,
        })
      : null;

    const roundPayload = {
      ...raw,
      round: 1,
      agent: "custom" as const,
      label,
      summary: `User-submitted patch tested live against ${raw.arenaName}.`,
      vectorId: raw.preflightRules[0] ?? null,
      code,
      alphaSpentCumulative: raw.gate?.alphaAllowed ?? 0,
      alphaRemaining: 0.05 - (raw.gate?.alphaAllowed ?? 0),
      mastraReview: review,
      sentryEventId: trace?.eventId ?? null,
    };

    const convex = await persistCustomSubmissionToConvex({
      arenaSlug: arena,
      round: roundPayload,
    });

    return NextResponse.json({
      ...roundPayload,
      convexPersisted: convex.persisted,
      convexEventId: convex.eventId,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
