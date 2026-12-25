import { NextResponse } from "next/server";
import { z } from "zod";
import { simulateComparisonTS } from "@/lib/reuseGate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const SimSchema = z.object({
  seed: z.number().int().min(1).max(99999).default(42),
  campaigns: z.number().int().min(10).max(120).default(50),
  changes: z.number().int().min(15).max(80).default(60),
  cases: z.number().int().min(16).max(96).default(48),
  shareReal: z.number().min(0).max(0.5).default(0.0),
  alpha: z.number().min(0.005).max(0.2).default(0.05),
  mode: z.enum(["fresh", "fixed"]).default("fresh"),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = SimSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid simulation parameters", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const result = simulateComparisonTS(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
