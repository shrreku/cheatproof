import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { persistJudgeAuditToConvex } from "@/lib/convexBridge";
import { runEngineCommand } from "@/lib/localBridge";
import { captureCheatException, captureCheatTelemetry } from "@/lib/partners/sentry";
import {
  getWorkOSStatus,
  readWorkOSActorFromRequest,
} from "@/lib/partners/workos";
import type {
  JudgeAuditEngineResult,
  JudgeAuditResponse,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const JudgeAuditRequestSchema = z
  .object({
    preset: z.enum(["naive-buggy-judge", "hardened-sealed-judge"]).optional(),
    code: z.string().max(200_000).optional(),
    label: z.string().trim().min(1).max(200).optional(),
  })
  .refine(
    (val) => Boolean(val.preset || (val.code && val.code.trim().length >= 5)),
    {
      message: "Provide either `preset` or Python judge source code in `code`.",
    }
  );

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const parsed = JudgeAuditRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid judge audit request", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const { preset, code, label } = parsed.data;

    const engineResult = await runEngineCommand<JudgeAuditEngineResult>(
      preset ? ["audit-judge", "--preset", preset] : ["audit-judge"],
      {
        stdinJson: preset
          ? undefined
          : { code, label: label || "Custom Python Judge" },
        timeoutMs: 45_000,
      }
    );

    let sentryMode: "cloud" | "local" = "local";
    let sentryEventId: string | null = null;
    let sentryCaptured = 0;
    let sentryFallback: string | null = null;

    if (!engineResult.certified) {
      const failedProbes = engineResult.probes
        .filter((p) => !p.passed)
        .map((p) => p.id)
        .slice(0, 4);
      const trace = captureCheatTelemetry({
        vectorId: failedProbes[0] || "JUDGE-AUDIT",
        arenaId: "judge-audit",
        outcome: engineResult.verdict,
        guardTriggered: failedProbes.length
          ? `Judge Audit Failed Probes (${failedProbes.join(", ")})`
          : "Judge Audit Certification Gate",
        severity: engineResult.verdict === "vulnerable" ? "critical" : "high",
        details: `${engineResult.targetLabel}: ${engineResult.summary}`,
        executionProvider: engineResult.executionMode.provider,
      });
      sentryMode = trace.mode;
      sentryEventId = trace.eventId;
      sentryFallback = trace.fallbackReason;
      sentryCaptured = 1;
    }

    const convexReceipt = await persistJudgeAuditToConvex(engineResult);
    const workos = getWorkOSStatus(readWorkOSActorFromRequest(req));
    const auditId = `judge-${crypto.randomBytes(4).toString("hex")}`;

    const response: JudgeAuditResponse = {
      ...engineResult,
      auditId,
      sentryEventId,
      partnerReceipts: {
        convex: convexReceipt,
        daytona: engineResult.executionMode,
        sentry: {
          mode: sentryMode,
          capturedEvents: sentryCaptured,
          fallbackReason: sentryFallback,
        },
        workos: {
          mode: workos.mode,
          authenticated: workos.authenticated,
          actor: workos.actor,
          loginRequired: false,
        },
      },
    };

    return NextResponse.json(response);
  } catch (err) {
    captureCheatException(err, { route: "/api/judge-audit" });
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
