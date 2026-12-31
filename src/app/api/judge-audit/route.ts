import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  cacheReceiptLocally,
  getConvexUrl,
  persistJudgeAuditToConvex,
  updateLiveJobInConvex,
} from "@/lib/convexBridge";
import { runEngineCommand } from "@/lib/localBridge";
import { captureCheatException, captureCheatTelemetry } from "@/lib/partners/sentry";
import {
  getWorkOSStatus,
  readWorkOSActorFromRequest,
} from "@/lib/partners/workos";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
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
    jobId: z.string().trim().min(1).max(120).optional(),
  })
  .refine(
    (val) => Boolean(val.preset || (val.code && val.code.trim().length >= 5)),
    {
      message: "Provide either `preset` or Python judge source code in `code`.",
    }
  );

export async function POST(req: Request) {
  const rl = checkRateLimit(req, "judge-audit", { limit: 30, windowMs: 60_000 });
  if (!rl.ok) return rateLimitResponse(rl.retryAfterSec);

  let activeJobId: string | undefined;

  try {
    const body = await req.json().catch(() => ({}));
    const parsed = JudgeAuditRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid judge audit request", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const { preset, code, label, jobId } = parsed.data;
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
        kind: "judge",
        status,
        stageIndex,
        totalStages: 3,
        stageLabel,
        logLine: extras?.logLine ?? stageLabel,
        resultSlug: extras?.resultSlug,
        error: extras?.error,
      });
    };

    const displayTarget = preset || label || "Custom Python Judge";
    pushStage(1, "Stage 1: Preparing 8-mutant hostile probe harness", "running", {
      logLine: `Staging judge calibration for ${displayTarget}...`,
    });

    pushStage(
      2,
      "Stage 2: Executing 8 hostile mutant probes in isolated sandbox",
      "running",
      {
        logLine: `Running 8 hostile mutants against ${displayTarget}...`,
      }
    );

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

    const workos = getWorkOSStatus(readWorkOSActorFromRequest(req));
    const publicSlug = `judge-${crypto.randomBytes(5).toString("hex")}`;
    const receiptUrl = `/receipt/judge/${publicSlug}`;
    const badgeUrl = `/api/badge/judge/${publicSlug}`;
    const auditId = publicSlug;
    const convexUrl = getConvexUrl();

    const response: JudgeAuditResponse = {
      ...engineResult,
      auditId,
      publicSlug,
      receiptUrl,
      badgeUrl,
      jobId: jobId ?? null,
      sentryEventId,
      partnerReceipts: {
        convex: {
          mode: convexUrl ? "cloud" : "local",
          persisted: Boolean(convexUrl),
          deploymentUrl: convexUrl,
          fallbackReason: null,
        },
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

    const convexReceipt = await persistJudgeAuditToConvex(engineResult, {
      publicSlug,
      report: response,
    });
    response.partnerReceipts.convex = convexReceipt;

    cacheReceiptLocally({
      kind: "judge",
      slug: publicSlug,
      summaryRow: {
        publicSlug,
        targetLabel: engineResult.targetLabel,
        certified: engineResult.certified,
        verdict: engineResult.verdict,
        passedProbes: engineResult.passedProbes,
        totalProbes: engineResult.totalProbes,
        passRate: engineResult.passRate,
        summary: engineResult.summary,
        digest: engineResult.digest,
        executionMode: engineResult.executionMode.mode,
        executionProvider: engineResult.executionMode.provider,
        elapsedMs: engineResult.elapsedMs,
      },
      report: response,
    });

    pushStage(3, "Complete — receipt sealed", "completed", {
      logLine: `Judge audit complete (${engineResult.passedProbes}/${engineResult.totalProbes} passed, verdict=${engineResult.verdict}). Receipt sealed at ${receiptUrl}.`,
      resultSlug: publicSlug,
    });

    return NextResponse.json(response);
  } catch (err) {
    captureCheatException(err, { route: "/api/judge-audit" });
    const message = err instanceof Error ? err.message : String(err);
    if (activeJobId) {
      void updateLiveJobInConvex({
        jobId: activeJobId,
        kind: "judge",
        status: "failed",
        stageIndex: 3,
        totalStages: 3,
        stageLabel: "Judge audit failed",
        logLine: `Error: ${message}`,
        error: message,
      });
    }
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
