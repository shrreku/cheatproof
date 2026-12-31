import { NextResponse } from "next/server";
import { z } from "zod";
import { persistIdiomVoteToConvex } from "@/lib/convexBridge";
import { captureCheatException } from "@/lib/partners/sentry";
import { voteOnIdiomLesson } from "@/lib/partners/supermemory";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import type { RsiIdiomVoteResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RsiVoteRequestSchema = z.object({
  idiomId: z.string().trim().min(1).max(160),
  delta: z.union([z.literal(1), z.literal(-1)]),
  kind: z
    .enum([
      "idiom",
      "proven_theorem",
      "bounded_search_failure",
      "threat_signature",
    ])
    .optional(),
  title: z.string().trim().min(1).max(200).optional(),
  summary: z.string().trim().min(1).max(1_200).optional(),
  reopeningCondition: z.string().trim().max(600).nullable().optional(),
});

export async function POST(req: Request) {
  const rl = checkRateLimit(req, "rsi-vote", { limit: 60, windowMs: 60_000 });
  if (!rl.ok) return rateLimitResponse(rl.retryAfterSec);

  try {
    const body = await req.json().catch(() => ({}));
    const parsed = RsiVoteRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: "Invalid idiom vote request",
          issues: parsed.error.issues,
        },
        { status: 400 }
      );
    }

    const voteResult = await voteOnIdiomLesson({
      idiomId: parsed.data.idiomId,
      delta: parsed.data.delta,
      kind: parsed.data.kind,
      title: parsed.data.title,
      summary: parsed.data.summary,
      reopeningCondition: parsed.data.reopeningCondition,
    });

    const convexPersisted = await persistIdiomVoteToConvex(voteResult.idiom);

    const response: RsiIdiomVoteResponse = {
      ok: true,
      idiom: voteResult.idiom,
      supermemoryMode: voteResult.mode,
      convexPersisted,
      fallbackReason: voteResult.fallbackReason,
    };

    return NextResponse.json(response);
  } catch (err) {
    captureCheatException(err, { route: "/api/rsi/vote" });
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
