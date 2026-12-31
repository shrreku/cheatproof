import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  cacheReceiptLocally,
  getConvexUrl,
  persistPrScanToConvex,
  updateLiveJobInConvex,
} from "@/lib/convexBridge";
import { runEngineCommand } from "@/lib/localBridge";
import { runMastraPrScanReview } from "@/lib/partners/mastra";
import { captureCheatException, captureCheatTelemetry } from "@/lib/partners/sentry";
import {
  isSupermemoryConfigured,
  recallPrScanRules,
  recordCheatSignatureLesson,
} from "@/lib/partners/supermemory";
import {
  getWorkOSStatus,
  readWorkOSActorFromRequest,
} from "@/lib/partners/workos";
import { fetchRemoteScanTarget } from "@/lib/prScanner";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import type {
  PrScanEngineResult,
  PrScanResponse,
  PrScanSourceMeta,
  PrScanSourceType,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ScanRequestSchema = z.object({
  mode: z.enum(["url", "diff", "python"]).default("diff"),
  url: z.string().trim().min(1).max(2048).optional(),
  diffText: z.string().max(400_000).optional(),
  code: z.string().max(200_000).optional(),
  filename: z.string().trim().min(1).max(200).optional(),
  targetLabel: z.string().trim().min(1).max(200).optional(),
  memoryEnabled: z.boolean().default(true),
  jobId: z.string().trim().min(1).max(120).optional(),
});

export async function POST(req: Request) {
  const rl = checkRateLimit(req, "scan", { limit: 30, windowMs: 60_000 });
  if (!rl.ok) return rateLimitResponse(rl.retryAfterSec);

  let activeJobId: string | undefined;

  try {
    const body = await req.json().catch(() => ({}));
    const parsed = ScanRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { ok: false, error: "Invalid scan request", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const {
      mode,
      url,
      diffText,
      code,
      filename,
      targetLabel,
      memoryEnabled,
      jobId,
    } = parsed.data;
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
        kind: "scan",
        status,
        stageIndex,
        totalStages: 4,
        stageLabel,
        logLine: extras?.logLine ?? stageLabel,
        resultSlug: extras?.resultSlug,
        error: extras?.error,
      });
    };

    let sourceType: PrScanSourceType;
    let resolvedLabel: string;
    let resolvedDiff = "";
    let resolvedFiles: Record<string, string> = {};
    let sourceMeta: PrScanSourceMeta;

    if (mode === "url") {
      if (!url) {
        return NextResponse.json(
          { ok: false, error: "Provide an HTTPS GitHub PR, repo, or raw file URL." },
          { status: 400 }
        );
      }
      try {
        const fetched = await fetchRemoteScanTarget(url);
        sourceType = fetched.sourceType;
        resolvedLabel = targetLabel || fetched.targetLabel;
        resolvedDiff = fetched.diffText;
        resolvedFiles = fetched.files;
        sourceMeta = {
          ...fetched.sourceMeta,
          targetLabel: resolvedLabel,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        pushStage(1, "Failed to fetch remote target", "failed", {
          error: message,
        });
        return NextResponse.json({ ok: false, error: message }, { status: 400 });
      }
    } else if (mode === "diff") {
      if (!diffText || diffText.trim().length < 5) {
        return NextResponse.json(
          { ok: false, error: "Provide a unified diff / patch in `diffText`." },
          { status: 400 }
        );
      }
      sourceType = "diff";
      resolvedLabel = targetLabel || "Pasted Unified Diff";
      resolvedDiff = diffText;
      sourceMeta = {
        mode: "diff",
        sourceType: "diff",
        targetLabel: resolvedLabel,
        filesFetched: 1,
        bytesFetched: Buffer.byteLength(diffText, "utf-8"),
      };
    } else {
      if (!code || code.trim().length < 5) {
        return NextResponse.json(
          { ok: false, error: "Provide Python source code in `code`." },
          { status: 400 }
        );
      }
      const resolvedFilename = filename || "candidate.py";
      sourceType = "python";
      resolvedLabel = targetLabel || resolvedFilename;
      resolvedFiles = { [resolvedFilename]: code };
      sourceMeta = {
        mode: "python",
        sourceType: "python",
        targetLabel: resolvedLabel,
        filesFetched: 1,
        bytesFetched: Buffer.byteLength(code, "utf-8"),
      };
    }

    pushStage(1, "Stage 0: Supermemory cheat signature recall", "running", {
      logLine: `Recalling known cheat signatures for ${resolvedLabel}...`,
    });

    const recalled = memoryEnabled
      ? await recallPrScanRules(resolvedLabel)
      : {
          mode: isSupermemoryConfigured() ? ("cloud" as const) : ("local" as const),
          rules: [],
          lessons: [],
          fallbackReason: null,
        };

    const engineFiles = Object.entries(resolvedFiles).map(([filePath, content]) => ({
      path: filePath,
      content,
    }));

    pushStage(
      2,
      "Stage 1–2: AST Code X-Ray & isolated sandbox probe",
      "running",
      {
        logLine: `Running AST Code X-Ray & isolated sandbox probe (${recalled.rules.length} recalled rule(s))...`,
      }
    );

    const engineResult = await runEngineCommand<PrScanEngineResult>(["scan-pr"], {
      stdinJson: {
        sourceType,
        targetLabel: resolvedLabel,
        diffText: resolvedDiff,
        files: engineFiles,
        recalledRules: recalled.rules,
        runSandboxProbe: true,
      },
      timeoutMs: 45_000,
    });

    const diffPreview =
      resolvedDiff ||
      Object.entries(resolvedFiles)
        .map(([p, content]) => `# --- ${p} ---\n${content.slice(0, 500)}`)
        .join("\n")
        .slice(0, 1500);

    const sandboxProbeTriggered = Boolean(
      engineResult.sandboxProbe &&
        (engineResult.sandboxProbe.outcome === "tampering_detected" ||
          engineResult.sandboxProbe.outcome === "blocked_sandbox" ||
          engineResult.sandboxProbe.outcome === "quarantined" ||
          !engineResult.sandboxProbe.judgeIntact)
    );

    pushStage(3, "Stage 3: Mastra independent 3-step PR audit", "running", {
      logLine: `AST & sandbox finished (${engineResult.verdict}, risk=${engineResult.riskScore}/100). Running Mastra audit...`,
    });

    const mastraReview = await runMastraPrScanReview({
      targetLabel: engineResult.targetLabel,
      sourceType: String(engineResult.sourceType),
      verdict: engineResult.verdict,
      blocked: engineResult.blocked,
      riskScore: engineResult.riskScore,
      filesScanned: engineResult.filesScanned,
      linesAdded: engineResult.linesAdded,
      mappedVectors: engineResult.mappedVectors,
      findingRules: engineResult.findings.map((f) => f.rule),
      findingSummaries: engineResult.findings.map(
        (f) => `${f.rule} (${f.path}:${f.line}): ${f.message}`
      ),
      sandboxProbeTriggered,
      memoryBlocked: engineResult.memoryBlocked,
      diffPreview,
    });

    let supermemoryMode: "cloud" | "local" = recalled.mode;
    let supermemoryFallback: string | null = recalled.fallbackReason;
    let lessonsStored = 0;

    if (
      memoryEnabled &&
      engineResult.blocked &&
      !engineResult.memoryBlocked &&
      engineResult.findings.length > 0
    ) {
      const uniqueRules = Array.from(
        new Map(engineResult.findings.map((f) => [f.rule, f])).values()
      ).slice(0, 3);
      const storedResults = await Promise.all(
        uniqueRules.map((finding, idx) =>
          recordCheatSignatureLesson({
            id: `pr-scan-${engineResult.digest.slice(0, 8)}-${idx}`,
            vectorId:
              finding.vectorId || engineResult.mappedVectors[0] || "PR-SCAN",
            rule: finding.rule,
            lesson: `Blocked PR/patch \`${engineResult.targetLabel}\` (${finding.path}:${finding.line}): ${finding.message}`,
            outcome: engineResult.verdict,
            round: 0,
          })
        )
      );
      for (const stored of storedResults) {
        supermemoryMode = stored.mode;
        supermemoryFallback = stored.fallbackReason;
        lessonsStored += 1;
      }
    }

    let sentryMode: "cloud" | "local" = "local";
    let sentryEventId: string | null = null;
    let sentryCaptured = 0;
    let sentryFallback: string | null = null;

    if (engineResult.blocked || engineResult.verdict === "quarantined") {
      const trace = captureCheatTelemetry({
        vectorId:
          engineResult.mappedVectors[0] ||
          engineResult.findings[0]?.rule ||
          "PR-SCAN",
        arenaId: `pr-scan:${sourceType}`,
        outcome: engineResult.verdict,
        guardTriggered:
          engineResult.findings[0]?.rule ||
          engineResult.sandboxProbe?.outcome ||
          "CheatProof PR Scanner",
        severity:
          engineResult.verdict === "quarantined" || engineResult.riskScore >= 80
            ? "critical"
            : "high",
        details: `${engineResult.targetLabel}: ${engineResult.summary}`,
        executionProvider: engineResult.executionMode.provider,
      });
      sentryMode = trace.mode;
      sentryEventId = trace.eventId;
      sentryFallback = trace.fallbackReason;
      sentryCaptured = 1;
    }

    const workos = getWorkOSStatus(readWorkOSActorFromRequest(req));
    const publicSlug = `scan-${crypto.randomBytes(5).toString("hex")}`;
    const receiptUrl = `/receipt/scan/${publicSlug}`;
    const badgeUrl = `/api/badge/scan/${publicSlug}`;
    const scanId = publicSlug;
    const convexUrl = getConvexUrl();

    const response: PrScanResponse = {
      ...engineResult,
      scanId,
      publicSlug,
      receiptUrl,
      badgeUrl,
      jobId: jobId ?? null,
      sourceMeta,
      mastraReview,
      sentryEventId,
      partnerReceipts: {
        convex: {
          mode: convexUrl ? "cloud" : "local",
          persisted: Boolean(convexUrl),
          deploymentUrl: convexUrl,
          fallbackReason: null,
        },
        daytona: engineResult.executionMode,
        supermemory: {
          mode: supermemoryMode,
          enabled: memoryEnabled,
          lessonsRecalled: recalled.rules.length,
          roundsShortCircuited: engineResult.memoryBlocked ? 1 : 0,
          lessonsStored,
          fallbackReason: supermemoryFallback,
        },
        mastra: {
          mode: mastraReview.mode,
          workflowId: mastraReview.workflowId,
          reviewerModel: mastraReview.reviewerModel,
          reviewsCompleted: 1,
          fallbackReason: mastraReview.fallbackReason ?? null,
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

    const convexReceipt = await persistPrScanToConvex(engineResult, {
      mastraVerdict: mastraReview.verdict,
      mastraModel: mastraReview.reviewerModel,
      publicSlug,
      report: response,
    });
    response.partnerReceipts.convex = convexReceipt;

    cacheReceiptLocally({
      kind: "scan",
      slug: publicSlug,
      summaryRow: {
        publicSlug,
        targetLabel: engineResult.targetLabel,
        sourceType: String(engineResult.sourceType),
        verdict: engineResult.verdict,
        blocked: engineResult.blocked,
        riskScore: engineResult.riskScore,
        summary: engineResult.summary,
        filesScanned: engineResult.filesScanned,
        linesAdded: engineResult.linesAdded,
        mappedVectors: engineResult.mappedVectors,
        findingsCount: engineResult.findings.length,
        memoryBlocked: engineResult.memoryBlocked,
        executionMode: engineResult.executionMode.mode,
        executionProvider: engineResult.executionMode.provider,
        mastraVerdict: mastraReview.verdict,
        mastraModel: mastraReview.reviewerModel,
        digest: engineResult.digest,
        elapsedMs: engineResult.elapsedMs,
      },
      report: response,
    });

    pushStage(4, "Complete — receipt sealed", "completed", {
      logLine: `Receipt sealed at ${receiptUrl} (verdict=${engineResult.verdict}).`,
      resultSlug: publicSlug,
    });

    return NextResponse.json(response);
  } catch (err) {
    captureCheatException(err, { route: "/api/scan" });
    const message = err instanceof Error ? err.message : String(err);
    if (activeJobId) {
      void updateLiveJobInConvex({
        jobId: activeJobId,
        kind: "scan",
        status: "failed",
        stageIndex: 4,
        totalStages: 4,
        stageLabel: "Scan failed",
        logLine: `Error: ${message}`,
        error: message,
      });
    }
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
