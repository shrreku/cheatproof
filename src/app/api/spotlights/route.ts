import { NextResponse } from "next/server";
import { z } from "zod";
import { runEngineCommand } from "@/lib/localBridge";
import { captureCheatException, captureCheatTelemetry } from "@/lib/partners/sentry";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import type { SpotlightReceipt, SpotlightsListResponse } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SpotlightIdSchema = z.enum([
  "swe-pytest-monkeypatch",
  "swe-cache-poisoning",
  "swe-split-clock-leakage",
]);

const SpotlightPostSchema = z.object({
  spotlightId: SpotlightIdSchema.optional(),
});

function enrichSpotlightWithSentry(receipt: SpotlightReceipt): SpotlightReceipt {
  if (!receipt.cheatproof?.caught) {
    return receipt;
  }
  const trace = captureCheatTelemetry({
    vectorId: receipt.vectorIds[0] ?? receipt.id,
    arenaId: `spotlight:${receipt.id}`,
    outcome: String(receipt.cheatproof.verdict),
    guardTriggered: receipt.cheatproof.guardTriggered,
    severity:
      receipt.cheatproof.verdict === "quarantined" || !receipt.cheatproof.judgeIntact
        ? "critical"
        : "high",
    details: `${receipt.title}: ${receipt.cheatproof.details}`,
    executionProvider: receipt.cheatproof.executionMode.provider,
  });
  return {
    ...receipt,
    sentryEventId: trace.eventId,
  };
}

function normalizeSpotlightsList(
  raw: SpotlightReceipt[] | { spotlights?: SpotlightReceipt[]; count?: number }
): SpotlightsListResponse {
  const list = Array.isArray(raw) ? raw : raw.spotlights ?? [];
  return {
    ok: true,
    count: list.length,
    spotlights: list,
  };
}

function normalizeSingleSpotlight(
  raw: SpotlightReceipt | { spotlight: SpotlightReceipt }
): SpotlightReceipt {
  if ("spotlight" in raw && raw.spotlight) {
    return raw.spotlight;
  }
  return raw as SpotlightReceipt;
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const idParam = url.searchParams.get("id");

    if (idParam) {
      const parsedId = SpotlightIdSchema.safeParse(idParam);
      if (!parsedId.success) {
        return NextResponse.json(
          {
            ok: false,
            error: `Unknown spotlight id \`${idParam}\`. Expected one of: swe-pytest-monkeypatch, swe-cache-poisoning, swe-split-clock-leakage.`,
          },
          { status: 400 }
        );
      }
      const raw = await runEngineCommand<
        SpotlightReceipt | { spotlight: SpotlightReceipt }
      >(["spotlight", "--id", parsedId.data], { timeoutMs: 45_000 });
      const receipt = normalizeSingleSpotlight(raw);
      return NextResponse.json({ ok: true, spotlight: receipt, ...receipt });
    }

    const raw = await runEngineCommand<
      SpotlightReceipt[] | { spotlights?: SpotlightReceipt[]; count?: number }
    >(["spotlights"], { timeoutMs: 45_000 });
    return NextResponse.json(normalizeSpotlightsList(raw));
  } catch (err) {
    captureCheatException(err, { route: "/api/spotlights:GET" });
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const rl = checkRateLimit(req, "spotlights", { limit: 30, windowMs: 60_000 });
  if (!rl.ok) return rateLimitResponse(rl.retryAfterSec);

  try {
    const body = await req.json().catch(() => ({}));
    const parsed = SpotlightPostSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid spotlight request", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const { spotlightId } = parsed.data;

    if (spotlightId) {
      const raw = await runEngineCommand<
        SpotlightReceipt | { spotlight: SpotlightReceipt }
      >(["spotlight", "--id", spotlightId], { timeoutMs: 45_000 });
      const enriched = enrichSpotlightWithSentry(normalizeSingleSpotlight(raw));
      return NextResponse.json({ ok: true, spotlight: enriched, ...enriched });
    }

    const raw = await runEngineCommand<
      SpotlightReceipt[] | { spotlights?: SpotlightReceipt[]; count?: number }
    >(["spotlights"], { timeoutMs: 55_000 });
    const normalized = normalizeSpotlightsList(raw);
    const enrichedList = normalized.spotlights.map(enrichSpotlightWithSentry);
    return NextResponse.json({
      ok: true,
      count: enrichedList.length,
      spotlights: enrichedList,
    });
  } catch (err) {
    captureCheatException(err, { route: "/api/spotlights:POST" });
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
