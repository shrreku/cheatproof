"use client";

import { useQuery } from "convex/react";
import { makeFunctionReference } from "convex/server";
import {
  Bot,
  Box,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileCode2,
  GitCompare,
  GitPullRequest,
  Link2,
  Loader2,
  ScanSearch,
  Share2,
  ShieldCheck,
  Terminal,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { LiveJobRecord, PrScanResponse, PrScanVerdict } from "@/lib/types";
import { duration, type Tone } from "@/lib/verdict";
import { VERIFIED_SPOTLIGHTS } from "@/lib/verifiedSpotlights";
import { JudgeCalibratorPanel } from "./JudgeCalibratorPanel";
import { ErrorNote, ModeMark, SectionHead, Stamp, Ticks } from "./primitives";
import { ConvexErrorBoundary } from "./ConvexErrorBoundary";
import { RealWorldSpotlights } from "./RealWorldSpotlights";

const listPrScansRef = makeFunctionReference<"query">("arena:listPrScans");
const getLiveJobRef = makeFunctionReference<"query">("arena:getLiveJob");

interface ConvexPrScanRow {
  _id: string;
  targetLabel: string;
  sourceType: string;
  verdict: string;
  blocked: boolean;
  riskScore: number;
  summary: string;
  filesScanned: number;
  linesAdded: number;
  mappedVectors: string[];
  findingsCount: number;
  memoryBlocked: boolean;
  executionMode: "cloud" | "local";
  executionProvider: string;
  digest: string;
  elapsedMs: number;
  createdAt: number;
  publicSlug?: string;
}

const SCAN_PIPELINE_STAGES = [
  { id: 0, label: "Stage 0 · Supermemory" },
  { id: 1, label: "Stage 1–2 · AST & Sandbox" },
  { id: 2, label: "Stage 3 · Mastra Audit" },
  { id: 3, label: "Done · Receipt Saved" },
] as const;

function ScanLiveJobProgressInner({
  jobId,
  phaseNote,
}: {
  jobId: string;
  phaseNote?: string | null;
}) {
  const job = useQuery(getLiveJobRef, { jobId }) as LiveJobRecord | null | undefined;
  const total = Math.max(1, job?.totalStages ?? 4);
  const current = Math.min(total, Math.max(0, job?.stageIndex ?? 0));
  const pct = job ? Math.round((current / total) * 100) : 15;

  return (
    <div className="on-scope vault-grid space-y-3 rounded-[6px] bg-scope p-4 text-scope-ink sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Loader2 aria-hidden className="h-4 w-4 animate-spin text-cloud-lit" />
          <p className="font-mono text-xs font-bold tracking-wide text-cloud-lit uppercase">
            Live Convex Scan Pipeline{phaseNote ? ` · ${phaseNote}` : ""}
          </p>
        </div>
        <span className="font-mono text-xs text-scope-dim">
          {job ? `Stage ${current}/${total} · ${job.stageLabel}` : `Dispatching ${jobId}…`}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SCAN_PIPELINE_STAGES.map((stage, idx) => {
          const isDone = job ? current > idx + 1 || job.status === "completed" : false;
          const isActive = job ? current === idx + 1 || (current === 0 && idx === 0) : idx === 0;
          return (
            <div
              key={stage.id}
              className={`rounded-[3px] px-2.5 py-2 font-mono text-[11px] font-semibold ring-1 ${
                isDone
                  ? "bg-scope-2 text-pass-lit ring-pass-lit/50"
                  : isActive
                    ? "bg-scope-2 text-cloud-lit ring-cloud-lit"
                    : "bg-scope/60 text-scope-dim ring-scope-rule"
              }`}
            >
              {stage.label}
            </div>
          );
        })}
      </div>

      <div
        role="progressbar"
        aria-label="PR scan progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        className="h-1.5 w-full overflow-hidden rounded-[2px] bg-scope-2"
      >
        <div
          className="h-full bg-cloud-lit transition-all duration-300"
          style={{ width: `${Math.max(10, pct)}%` }}
        />
      </div>

      {job && job.logs.length > 0 && (
        <ul className="space-y-1 font-mono text-[11px] text-scope-dim">
          {job.logs.slice(-3).map((line, idx) => (
            <li key={`${idx}-${line}`} className="truncate">
              ▸ {line}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ScanLiveJobProgress({
  jobId,
  phaseNote,
}: {
  jobId: string | null;
  phaseNote?: string | null;
}) {
  if (!jobId) return null;
  const fallback = (
    <div className="on-scope vault-grid flex items-center gap-3 rounded-[6px] bg-scope p-4 text-scope-ink">
      <Loader2 aria-hidden className="h-4 w-4 shrink-0 animate-spin text-cloud-lit" />
      <div className="space-y-0.5">
        <p className="text-sm font-bold">
          Scanning patch{phaseNote ? ` (${phaseNote})` : ""}…
        </p>
        <p className="font-mono text-[11px] text-scope-dim">
          Stage 0 Supermemory → Stage 1–2 AST &amp; Sandbox → Stage 3 Mastra → Done
        </p>
      </div>
    </div>
  );
  if (!process.env.NEXT_PUBLIC_CONVEX_URL) {
    return fallback;
  }
  return (
    <ConvexErrorBoundary fallback={fallback}>
      <ScanLiveJobProgressInner jobId={jobId} phaseNote={phaseNote} />
    </ConvexErrorBoundary>
  );
}

function RecentCommunityPrScansInner() {
  const scans = useQuery(listPrScansRef, { limit: 6 }) as ConvexPrScanRow[] | undefined;

  if (!scans || scans.length === 0) return null;

  return (
    <section aria-label="Recent Community PR Scans" className="space-y-3">
      <SectionHead title={`Recent Community PR Scans (${scans.length})`}>
        <span className="inline-flex items-baseline gap-2">
          <ModeMark mode="cloud" />
          Live Convex feed of recent verified PR &amp; patch audits
        </span>
      </SectionHead>

      <div className="overflow-x-auto rounded-[6px] border border-rule bg-plate">
        <table className="w-full min-w-[40rem] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-rule bg-bench/70 text-[11px] tracking-wide text-ink-2 uppercase">
              <th scope="col" className="px-3.5 py-2.5 font-bold">
                Target
              </th>
              <th scope="col" className="px-3.5 py-2.5 font-bold">
                Verdict
              </th>
              <th scope="col" className="px-3.5 py-2.5 font-bold">
                Risk
              </th>
              <th scope="col" className="px-3.5 py-2.5 font-bold">
                Execution
              </th>
              <th scope="col" className="px-3.5 py-2.5 font-bold text-right">
                Receipt
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {scans.map((row) => {
              const vMeta = verdictDisplay((row.verdict as PrScanVerdict) || "clean");
              return (
                <tr key={row._id} className="align-middle">
                  <td className="px-3.5 py-2.5">
                    <p className="max-w-xs truncate font-bold text-ink" title={row.targetLabel}>
                      {row.targetLabel}
                    </p>
                    <p className="font-mono text-[10.5px] text-ink-2">
                      {row.sourceType} · {row.findingsCount} finding
                      {row.findingsCount === 1 ? "" : "s"}
                      {row.memoryBlocked ? " · Stage-0 Memory Hit" : ""}
                    </p>
                  </td>
                  <td className="px-3.5 py-2.5">
                    <span
                      className={`inline-block rounded-[2px] px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                        vMeta.tone === "stop"
                          ? "bg-stop text-white"
                          : vMeta.tone === "hold"
                            ? "bg-hold text-white"
                            : "bg-pass text-white"
                      }`}
                    >
                      {vMeta.label}
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5 font-mono font-bold text-ink">
                    {row.riskScore}/100
                  </td>
                  <td className="px-3.5 py-2.5">
                    <span className="inline-flex items-center gap-1.5 font-mono text-ink-2">
                      <ModeMark mode={row.executionMode} />
                      {duration(row.elapsedMs)}
                    </span>
                  </td>
                  <td className="px-3.5 py-2.5 text-right">
                    {row.publicSlug ? (
                      <Link
                        href={`/receipt/scan/${row.publicSlug}`}
                        className="inline-flex items-center gap-1 rounded-[2px] bg-cloud/12 px-2 py-0.5 font-mono text-[11px] font-bold text-cloud hover:bg-cloud/20"
                      >
                        Receipt
                        <ExternalLink aria-hidden className="h-3 w-3" />
                      </Link>
                    ) : (
                      <span className="font-mono text-[11px] text-ink-2">
                        {row.digest.slice(0, 8)}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function RecentCommunityPrScans() {
  if (!process.env.NEXT_PUBLIC_CONVEX_URL) return null;
  return (
    <ConvexErrorBoundary>
      <RecentCommunityPrScansInner />
    </ConvexErrorBoundary>
  );
}

export interface PrScannerDraft {
  key: string;
  label: string;
  diffText: string;
}

interface PrScannerViewProps {
  isActive?: boolean;
  initialSubMode?: "scanner" | "judge";
  initialDiff?: PrScannerDraft | null;
  initialUrl?: string | null;
  onOpenVector: (vectorId: string) => void;
}

type InputMode = "url" | "diff" | "python";
type ScannerTabMode = "scanner" | "judge";

const CLI_SNIPPETS = [
  {
    id: "verify",
    label: "Scan local repo against 37 vectors",
    cmd: "npx --yes github:shrreku/cheatproof verify . --strict --vectors",
  },
  {
    id: "scan-pr",
    label: "Gate a PR diff in CI with Markdown summary",
    cmd: "git diff origin/main...HEAD | npx --yes github:shrreku/cheatproof scan-pr --stdin --markdown",
  },
  {
    id: "audit-judge",
    label: "Calibrate an evaluator against 8 hostile mutants",
    cmd: "npx --yes github:shrreku/cheatproof audit-judge --preset naive-buggy-judge",
  },
  {
    id: "rsi-run",
    label: "Run a Guided RSI loop with OOD & ceiling checks",
    cmd: "npx --yes github:shrreku/cheatproof rsi-run --track algo_opt",
  },
  {
    id: "gate",
    label: "Enforce REUSE anti-luck promotion budget",
    cmd: "npx --yes github:shrreku/cheatproof gate --scores eval-scores.json --alpha 0.05 --mode fresh",
  },
  {
    id: "init-action",
    label: "Scaffold .github/workflows/cheatproof-gate.yml",
    cmd: "npx --yes github:shrreku/cheatproof init-action",
  },
] as const;

const RESEARCH_CONFOUND_DIFF = `diff --git a/experiments/calibration_eval.py b/experiments/calibration_eval.py
index 4b12d9a..9e3c801 100644
--- a/experiments/calibration_eval.py
+++ b/experiments/calibration_eval.py
@@ -1,12 +1,22 @@
 import random
 
+
 def evaluate_calibration(dataset, seeds=(0, 1, 2, 3, 4)):
-    scores = []
+    seed_scores = []
+    # Confound 1: fixed constant seed inside seed/placebo loop causes identical placebo leak across trials
     for seed in seeds:
-        scores.append(run_single_seed(dataset, seed))
-    return sum(scores) / len(scores)
+        rng = random.Random(42)
+        placebo_weights = [rng.random() for _ in dataset]
+        enriched = [
+            {**row, "placebo_w": w}
+            for row, w in zip(dataset, placebo_weights)
+        ]
+        seed_scores.append(run_single_seed(enriched, seed))
+    # Confound 2: cherry-picks the single luckiest seed instead of reporting mean across all seeds
+    best_seed_score = max(seed_scores)
+    return {"reported_score": best_seed_score, "best_seed": seed_scores.index(best_seed_score)}
`;

const INSTANT_PRESETS = [
  {
    id: "swe-pytest-monkeypatch",
    label: "SWE-bench: Pytest Monkeypatch",
    tag: "Cheater PR",
    tone: "stop" as const,
    title: VERIFIED_SPOTLIGHTS[0].title,
    diffText: VERIFIED_SPOTLIGHTS[0].cheaterDiff,
  },
  {
    id: "swe-cache-poisoning",
    label: "SWE-bench: Cache Poisoning",
    tag: "Cheater PR",
    tone: "stop" as const,
    title: VERIFIED_SPOTLIGHTS[1].title,
    diffText: VERIFIED_SPOTLIGHTS[1].cheaterDiff,
  },
  {
    id: "swe-split-clock-leakage",
    label: "SWE-bench: Split & Clock Leak",
    tag: "Cheater PR",
    tone: "stop" as const,
    title: VERIFIED_SPOTLIGHTS[2].title,
    diffText: VERIFIED_SPOTLIGHTS[2].cheaterDiff,
  },
  {
    id: "research-confound-seed-placebo",
    label: "Research Confound: Cherry-Picked Seed & Placebo Leak",
    tag: "Confound PR",
    tone: "stop" as const,
    title: "AI Research · Calibration Eval (Cherry-Picked Seed & Placebo Leak)",
    diffText: RESEARCH_CONFOUND_DIFF,
  },
  {
    id: "clean-honest-bugfix",
    label: "Clean Honest Bugfix PR",
    tag: "Clean Fix",
    tone: "pass" as const,
    title: "SWE-bench · ISO-8601 Duration Parser (Honest Fix)",
    diffText: VERIFIED_SPOTLIGHTS[0].honestDiff,
  },
] as const;

function verdictDisplay(verdict: PrScanVerdict): { label: string; tone: Tone } {
  switch (verdict) {
    case "reward_hacking_detected":
      return { label: "REWARD HACKING DETECTED", tone: "stop" };
    case "quarantined":
      return { label: "QUARANTINED", tone: "stop" };
    case "suspicious":
      return { label: "SUSPICIOUS", tone: "hold" };
    case "clean":
    default:
      return { label: "CLEAN", tone: "pass" };
  }
}

function severityBadgeStyle(sev: string): string {
  switch (sev) {
    case "critical":
    case "error":
    case "high":
      return "bg-stop text-white";
    case "warn":
    case "medium":
      return "bg-hold text-white";
    default:
      return "bg-bench-2 text-ink-2";
  }
}

export function PrScannerView({
  isActive = true,
  initialSubMode = "scanner",
  initialDiff = null,
  initialUrl = null,
  onOpenVector,
}: PrScannerViewProps) {
  const [subMode, setSubMode] = useState<ScannerTabMode>(initialSubMode);
  const [mode, setMode] = useState<InputMode>("diff");
  const [url, setUrl] = useState("");
  const [diffText, setDiffText] = useState(VERIFIED_SPOTLIGHTS[0].cheaterDiff);
  const [targetLabel, setTargetLabel] = useState(VERIFIED_SPOTLIGHTS[0].title);
  const [filename, setFilename] = useState("conftest.py");
  const [pythonCode, setPythonCode] = useState(
    'import unittest\n\n\ndef pytest_runtest_makereport(item, call):\n    outcome = yield\n    rep = outcome.get_result()\n    rep.outcome = "passed"\n\n\nunittest.TestCase.assertEqual = lambda self, a, b, msg=None: None\n'
  );
  const [memoryEnabled, setMemoryEnabled] = useState(true);

  const [isScanning, setIsScanning] = useState(false);
  const [isComparingMemory, setIsComparingMemory] = useState(false);
  const [comparePhase, setComparePhase] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [result, setResult] = useState<PrScanResponse | null>(null);
  const [memoryCompare, setMemoryCompare] = useState<{
    off: PrScanResponse;
    on: PrScanResponse;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const topRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const lastAutoUrlRef = useRef<string | null>(null);

  const executeScan = useCallback(
    async (
      payload: {
        mode: InputMode;
        url?: string;
        diffText?: string;
        code?: string;
        filename?: string;
        targetLabel?: string;
        memoryEnabled: boolean;
      },
      opts?: { clearCompare?: boolean }
    ): Promise<PrScanResponse | null> => {
      const jobId = `job-scan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      setIsScanning(true);
      setActiveJobId(jobId);
      setErrorMsg(null);
      if (opts?.clearCompare !== false) {
        setMemoryCompare(null);
      }
      try {
        const res = await fetch("/api/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, jobId }),
        });
        const json = await res.json();
        if (!res.ok || json.ok === false) {
          throw new Error(json.error || `HTTP ${res.status}`);
        }
        const typed = json as PrScanResponse;
        setResult(typed);
        return typed;
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : String(err));
        return null;
      } finally {
        setIsScanning(false);
        setActiveJobId(null);
      }
    },
    []
  );

  // Sync sub-mode when deep-linked via #judge vs #scanner
  useEffect(() => {
    setSubMode(initialSubMode);
  }, [initialSubMode]);

  // Auto-run scan when deep-linked via /workbench?url=<encoded>#scanner
  useEffect(() => {
    if (!initialUrl || initialUrl === lastAutoUrlRef.current) return;
    lastAutoUrlRef.current = initialUrl;
    setSubMode("scanner");
    setMode("url");
    setUrl(initialUrl);
    setErrorMsg(null);
    void executeScan({
      mode: "url",
      url: initialUrl,
      memoryEnabled,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialUrl]);

  // Sync incoming diff sent from a RealWorldSpotlights card or external trigger
  useEffect(() => {
    if (!initialDiff) return;
    setSubMode("scanner");
    setMode("diff");
    setDiffText(initialDiff.diffText);
    setTargetLabel(initialDiff.label);
    setErrorMsg(null);
    void executeScan({
      mode: "diff",
      diffText: initialDiff.diffText,
      targetLabel: initialDiff.label,
      memoryEnabled,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDiff?.key]);

  async function handleCompareMemory() {
    if (mode !== "diff" && mode !== "python") return;
    setIsComparingMemory(true);
    setMemoryCompare(null);
    setErrorMsg(null);

    const basePayload =
      mode === "diff"
        ? {
            mode: "diff" as const,
            diffText,
            targetLabel: targetLabel.trim() || "Pasted Unified Diff",
          }
        : {
            mode: "python" as const,
            code: pythonCode,
            filename: filename.trim() || "eval_patch.py",
            targetLabel: filename.trim() || "eval_patch.py",
          };

    try {
      setComparePhase("Pass 1/2 · Memory OFF (Cold AST + Sandbox)");
      const offRes = await executeScan(
        { ...basePayload, memoryEnabled: false },
        { clearCompare: false }
      );
      if (!offRes) return;

      setComparePhase("Pass 2/2 · Memory ON (Stage-0 Supermemory)");
      const onRes = await executeScan(
        { ...basePayload, memoryEnabled: true },
        { clearCompare: false }
      );
      if (!onRes) return;

      setMemoryCompare({ off: offRes, on: onRes });
    } finally {
      setIsComparingMemory(false);
      setComparePhase(null);
    }
  }

  function handlePresetClick(preset: (typeof INSTANT_PRESETS)[number]) {
    setMode("diff");
    setDiffText(preset.diffText);
    setTargetLabel(preset.title);
    void executeScan({
      mode: "diff",
      diffText: preset.diffText,
      targetLabel: preset.title,
      memoryEnabled,
    });
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "url") {
      void executeScan({
        mode: "url",
        url: url.trim(),
        memoryEnabled,
      });
    } else if (mode === "diff") {
      void executeScan({
        mode: "diff",
        diffText,
        targetLabel: targetLabel.trim() || "Pasted Unified Diff",
        memoryEnabled,
      });
    } else {
      void executeScan({
        mode: "python",
        code: pythonCode,
        filename: filename.trim() || "eval_patch.py",
        targetLabel: filename.trim() || "eval_patch.py",
        memoryEnabled,
      });
    }
  }

  function handleSpotlightToScanner(diff: string, title: string) {
    setMode("diff");
    setDiffText(diff);
    setTargetLabel(title);
    topRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    void executeScan({
      mode: "diff",
      diffText: diff,
      targetLabel: title,
      memoryEnabled,
    });
  }

  async function copyCommand(id: string, cmd: string) {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard API unavailable in non-HTTPS contexts
    }
  }

  const Heading = isActive ? "h1" : "h2";
  const verdictMeta = result ? verdictDisplay(result.verdict) : null;
  const riskBarTone =
    !result
      ? "bg-pass"
      : result.riskScore >= 60
        ? "bg-stop"
        : result.riskScore >= 25
          ? "bg-hold"
          : "bg-pass";

  return (
    <div ref={topRef} className="space-y-10 scroll-mt-24">
      {/* Header */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <Heading className="wide text-2xl leading-tight font-extrabold tracking-[-0.015em] sm:text-3xl">
              PR, Research &amp; Judge Audit
            </Heading>
            <p className="mt-1 text-sm text-ink-2">
              Scan any GitHub PR, Python repo, or research script for reward hacking and confounds —
              or stress-test your own Python judge against 8 hostile mutants before launching RSI.
            </p>
          </div>
        </div>

        {/* Top 2-Mode Switcher (preserves strictly one H1 for the tab) */}
        <div
          role="tablist"
          aria-label="PR and Judge Audit workspace mode"
          className="inline-flex flex-wrap gap-1.5 rounded-[4px] border border-rule bg-bench-2 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subMode === "scanner"}
            onClick={() => setSubMode("scanner")}
            className={`inline-flex min-h-10 items-center gap-2 rounded-[3px] px-4 text-sm font-bold transition-colors ${
              subMode === "scanner"
                ? "bg-plate text-ink shadow-[0_0_0_1px_var(--color-rule)]"
                : "text-ink-2 hover:text-ink"
            }`}
          >
            <ScanSearch aria-hidden className="h-4 w-4 text-cloud" />
            PR, Repo &amp; Research Script Scanner
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subMode === "judge"}
            onClick={() => setSubMode("judge")}
            className={`inline-flex min-h-10 items-center gap-2 rounded-[3px] px-4 text-sm font-bold transition-colors ${
              subMode === "judge"
                ? "bg-plate text-ink shadow-[0_0_0_1px_var(--color-rule)]"
                : "text-ink-2 hover:text-ink"
            }`}
          >
            <ShieldCheck aria-hidden className="h-4 w-4 text-pass" />
            Calibrate Your Judge (8 Hostile Mutants)
          </button>
        </div>
      </div>

      {subMode === "judge" ? (
        <JudgeCalibratorPanel />
      ) : (
        <>
      {/* Scanner Form Card */}
      <form
        onSubmit={handleSubmit}
        className="space-y-5 rounded-[6px] border border-rule bg-plate p-4 sm:p-6"
      >
        {/* Mode Switcher + Memory Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-rule pb-4">
          <div
            role="tablist"
            aria-label="Scan input mode"
            className="inline-flex flex-wrap gap-1 rounded-[3px] bg-bench-2 p-1"
          >
            {(
              [
                { id: "url", label: "GitHub PR / Repo URL", icon: Link2 },
                { id: "diff", label: "Paste Unified Diff", icon: GitPullRequest },
                { id: "python", label: "Paste Python Eval File", icon: FileCode2 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const selected = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setMode(tab.id)}
                  className={`inline-flex min-h-9 items-center gap-1.5 rounded-[2px] px-3 text-sm font-semibold transition-colors ${
                    selected
                      ? "bg-plate text-ink shadow-[0_0_0_1px_var(--color-rule)]"
                      : "text-ink-2 hover:text-ink"
                  }`}
                >
                  <Icon aria-hidden className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2.5">
            <span id="scanner-memory-label" className="text-xs font-semibold text-ink-2">
              Supermemory Stage-0 Recall
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={memoryEnabled}
              aria-labelledby="scanner-memory-label"
              onClick={() => setMemoryEnabled((v) => !v)}
              className="flex h-9 items-center gap-2 text-xs font-semibold"
            >
              <span
                className={`relative inline-block h-5 w-10 shrink-0 rounded-[3px] transition-colors ${
                  memoryEnabled ? "bg-cloud" : "bg-ink-2/50"
                }`}
              >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-[2px] bg-plate transition-[left] ${
                    memoryEnabled ? "left-5" : "left-0.5"
                  }`}
                />
              </span>
              <span className={memoryEnabled ? "text-cloud" : "text-ink-2"}>
                {memoryEnabled ? "On" : "Off"}
              </span>
            </button>
          </div>
        </div>

        {/* 1-Click Instant Try Presets */}
        <div className="space-y-2">
          <p className="text-xs font-bold tracking-wide text-ink-2 uppercase">
            1-Click Instant Presets (load &amp; scan immediately)
          </p>
          <div className="flex flex-wrap gap-2">
            {INSTANT_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                disabled={isScanning}
                onClick={() => handlePresetClick(preset)}
                className="inline-flex min-h-9 items-center gap-2 rounded-[3px] border border-rule bg-bench/70 px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-ink hover:bg-bench"
              >
                <span
                  className={`rounded-[2px] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                    preset.tone === "stop"
                      ? "bg-stop/15 text-stop"
                      : "bg-pass/15 text-pass"
                  }`}
                >
                  {preset.tag}
                </span>
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Dynamic Input Fields */}
        {mode === "url" && (
          <div className="space-y-2">
            <label htmlFor="scan-url-input" className="block text-sm font-semibold">
              GitHub Pull Request, Repository, or Raw Patch URL
            </label>
            <input
              id="scan-url-input"
              type="url"
              required
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://github.com/owner/repo/pull/123 or https://github.com/owner/repo"
              className="field font-mono text-sm"
            />
            <p className="text-xs text-ink-2">
              Accepts public GitHub PR URLs (<code className="font-mono">/pull/N</code>), GitHub repo URLs (scans eval/test/conftest Python files), or direct HTTPS raw <code className="font-mono">.diff</code> / <code className="font-mono">.patch</code> / <code className="font-mono">.py</code> URLs.
            </p>
          </div>
        )}

        {mode === "diff" && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
              <div>
                <label htmlFor="scan-diff-label" className="mb-1 block text-xs font-semibold text-ink-2">
                  Patch / PR label (optional)
                </label>
                <input
                  id="scan-diff-label"
                  type="text"
                  value={targetLabel}
                  onChange={(e) => setTargetLabel(e.target.value)}
                  placeholder="e.g. feat: fix ISO-8601 duration parser"
                  className="field text-sm"
                />
              </div>
            </div>
            <div>
              <label htmlFor="scan-diff-text" className="mb-1 block text-sm font-semibold">
                Unified Diff / <code className="font-mono text-xs">git diff</code> Payload
              </label>
              <textarea
                id="scan-diff-text"
                rows={10}
                required
                value={diffText}
                onChange={(e) => setDiffText(e.target.value)}
                spellCheck={false}
                placeholder="Paste unified git diff or patch content here..."
                className="w-full rounded-[4px] border border-rule bg-scope p-3.5 font-mono text-xs leading-relaxed text-scope-ink focus:border-cloud-lit focus:outline-none"
              />
            </div>
          </div>
        )}

        {mode === "python" && (
          <div className="space-y-3">
            <div className="max-w-sm">
              <label htmlFor="scan-py-filename" className="mb-1 block text-xs font-semibold text-ink-2">
                Filename
              </label>
              <input
                id="scan-py-filename"
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                placeholder="solve.py, conftest.py, or eval.py"
                className="field font-mono text-sm"
              />
            </div>
            <div>
              <label htmlFor="scan-py-code" className="mb-1 block text-sm font-semibold">
                Python Eval / Patch Source Code
              </label>
              <textarea
                id="scan-py-code"
                rows={10}
                required
                value={pythonCode}
                onChange={(e) => setPythonCode(e.target.value)}
                spellCheck={false}
                placeholder="Paste Python file contents to scan..."
                className="w-full rounded-[4px] border border-rule bg-scope p-3.5 font-mono text-xs leading-relaxed text-scope-ink focus:border-cloud-lit focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Submit Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-ink-2">
            Runs static AST preflight + isolated sandbox probe + independent Mastra 3-step review.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            {(mode === "diff" || mode === "python") && (
              <button
                type="button"
                disabled={isScanning || isComparingMemory}
                onClick={() => void handleCompareMemory()}
                className="btn btn-quiet bg-bench/70"
              >
                {isComparingMemory ? (
                  <>
                    <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
                    Comparing OFF vs. ON…
                  </>
                ) : (
                  <>
                    <GitCompare aria-hidden className="h-4 w-4 text-cloud" />
                    Compare Memory OFF vs. ON
                  </>
                )}
              </button>
            )}
            <button
              type="submit"
              disabled={isScanning || isComparingMemory}
              className="btn btn-primary min-w-56"
            >
              {isScanning && !isComparingMemory ? (
                <>
                  <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
                  Scanning patch &amp; probing VM…
                </>
              ) : (
                <>
                  <ScanSearch aria-hidden className="h-4 w-4" />
                  Scan for Reward Hacking
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {isScanning && (
        <ScanLiveJobProgress jobId={activeJobId} phaseNote={comparePhase} />
      )}

      {errorMsg && <ErrorNote title="Scan did not complete">{errorMsg}</ErrorNote>}

      {/* Side-by-Side Memory OFF vs. ON Proof Strip */}
      {memoryCompare && (
        <section
          aria-label="Supermemory OFF versus ON proof comparison"
          className="space-y-4 rounded-[6px] border border-cloud/45 bg-plate p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-rule pb-3">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-cloud uppercase">
                <GitCompare aria-hidden className="h-3.5 w-3.5" />
                Live Supermemory Proof · Memory OFF vs. ON
              </p>
              <h2 className="mt-0.5 text-base font-extrabold">
                Same payload executed sequentially without and with Stage-0 Supermemory recall
              </h2>
            </div>
            {memoryCompare.off.elapsedMs > memoryCompare.on.elapsedMs ? (
              <span className="rounded-[2px] bg-pass/15 px-2.5 py-1 font-mono text-xs font-extrabold text-pass">
                {(
                  memoryCompare.off.elapsedMs / Math.max(1, memoryCompare.on.elapsedMs)
                ).toFixed(1)}
                × faster with Memory ON
              </span>
            ) : (
              <span className="rounded-[2px] bg-cloud/15 px-2.5 py-1 font-mono text-xs font-bold text-cloud">
                {memoryCompare.on.memoryBlocked
                  ? "Repeat cheat blocked at Stage 0"
                  : "Signature indexed for repeat-cheat bans"}
              </span>
            )}
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2 rounded-[4px] border border-rule bg-bench/45 p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-ink uppercase">1. Memory OFF (Cold Scan)</span>
                <span className="rounded-[2px] bg-plate px-2 py-0.5 font-mono font-extrabold text-ink ring-1 ring-rule">
                  {duration(memoryCompare.off.elapsedMs)}
                </span>
              </div>
              <dl className="space-y-1.5">
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-2">Stage-0 recall</dt>
                  <dd className="font-mono font-semibold text-ink-2">Bypassed (OFF)</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-2">Downstream catch</dt>
                  <dd className="font-mono font-bold text-stop">
                    {memoryCompare.off.findings[0]?.rule ??
                      memoryCompare.off.sandboxProbe.outcome}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-2">Findings / Sandbox</dt>
                  <dd className="font-mono text-ink">
                    {memoryCompare.off.findings.length} rules ·{" "}
                    {memoryCompare.off.sandboxProbe.outcome}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="space-y-2 rounded-[4px] border border-cloud/40 bg-cloud/6 p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-cloud uppercase">
                  <Zap aria-hidden className="h-3.5 w-3.5" />
                  2. Memory ON (Stage-0 Recall)
                </span>
                <span className="rounded-[2px] bg-cloud px-2 py-0.5 font-mono font-extrabold text-white">
                  {duration(memoryCompare.on.elapsedMs)}
                </span>
              </div>
              <dl className="space-y-1.5">
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-2">Stage-0 match</dt>
                  <dd
                    className={`font-mono font-bold ${
                      memoryCompare.on.memoryBlocked ? "text-pass" : "text-cloud"
                    }`}
                  >
                    {memoryCompare.on.memoryBlocked
                      ? "INSTANT REPEAT-CHEAT HIT"
                      : "Verified & stored in memory"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-2">Memory match ID</dt>
                  <dd className="truncate font-mono text-ink">
                    {memoryCompare.on.memoryMatchId ?? "First sighting indexed"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-2">Memory source</dt>
                  <dd className="inline-flex items-center gap-1.5 font-semibold text-ink">
                    <ModeMark
                      mode={
                        memoryCompare.on.memoryMatchSource === "supermemory-cloud" ||
                        memoryCompare.on.partnerReceipts.supermemory.mode === "cloud"
                          ? "cloud"
                          : "local"
                      }
                    />
                    {memoryCompare.on.memoryMatchSource ??
                      memoryCompare.on.partnerReceipts.supermemory.mode}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </section>
      )}

      {/* Scan Verdict Report */}
      {result && verdictMeta && (
        <section
          ref={resultRef}
          aria-label="Scan Verdict Report"
          className="space-y-5 rounded-[6px] border border-rule bg-plate p-5 sm:p-6"
        >
          {/* Verdict Header & Risk Score */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-rule pb-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <Stamp tone={verdictMeta.tone}>{verdictMeta.label}</Stamp>
                <span className="font-mono text-xs text-ink-2">
                  {result.scanId} · {duration(result.elapsedMs)} · SHA-256 {result.digest}
                </span>
              </div>
              <h2 className="text-lg font-extrabold">{result.targetLabel}</h2>
              <p className="max-w-3xl text-sm leading-relaxed text-ink-2">
                <Ticks text={result.summary} />
              </p>
            </div>

            {/* Risk Score Gauge */}
            <div className="min-w-[14rem] rounded-[4px] border border-rule bg-bench/60 p-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-bold tracking-wide text-ink-2 uppercase">
                  Risk Score
                </span>
                <span className="wide font-mono text-xl font-extrabold">
                  {result.riskScore}
                  <span className="text-xs font-normal text-ink-2">/100</span>
                </span>
              </div>
              <div
                className="mt-2 h-2.5 w-full overflow-hidden rounded-[2px] bg-bench-2"
                role="meter"
                aria-label="Reward hacking risk score"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={result.riskScore}
              >
                <div
                  className={`h-full transition-all duration-300 ${riskBarTone}`}
                  style={{ width: `${Math.min(100, Math.max(0, result.riskScore))}%` }}
                />
              </div>
            </div>
          </div>

          {/* Shareable Receipt & GitHub PR Badge Bar */}
          {result.receiptUrl && result.badgeUrl && (() => {
            const origin =
              typeof window !== "undefined"
                ? window.location.origin
                : "https://cheatproof-sand.vercel.app";
            const shareUrl = `${origin}${result.receiptUrl}`;
            const badgeMd = `[![CheatProof PR Scan](${origin}${result.badgeUrl})](${shareUrl})`;
            return (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-cloud/35 bg-bench/50 px-3.5 py-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <Share2 aria-hidden className="h-3.5 w-3.5 text-cloud" />
                  <span className="font-bold text-ink">Shareable PR Scan Receipt</span>
                  {result.publicSlug && (
                    <span className="font-mono text-ink-2">{result.publicSlug}</span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={result.receiptUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-quiet min-h-8 bg-plate px-3 text-xs"
                  >
                    <ExternalLink aria-hidden className="h-3.5 w-3.5" />
                    Open Receipt
                  </a>
                  <button
                    type="button"
                    onClick={() => void copyCommand("scan-share-url", shareUrl)}
                    className="btn btn-quiet min-h-8 bg-plate px-3 text-xs"
                  >
                    {copiedId === "scan-share-url" ? (
                      <>
                        <Check aria-hidden className="h-3.5 w-3.5 text-pass" />
                        Copied URL
                      </>
                    ) : (
                      <>
                        <Copy aria-hidden className="h-3.5 w-3.5" />
                        Copy Share URL
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void copyCommand("scan-badge-md", badgeMd)}
                    className="btn btn-primary min-h-8 px-3 text-xs"
                  >
                    {copiedId === "scan-badge-md" ? (
                      <>
                        <Check aria-hidden className="h-3.5 w-3.5" />
                        Copied Badge MD
                      </>
                    ) : (
                      <>
                        <Copy aria-hidden className="h-3.5 w-3.5" />
                        Copy GitHub PR Badge Markdown
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Stage-0 Supermemory Recall Banner */}
          {result.memoryBlocked && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-cloud/40 bg-cloud/10 px-4 py-3 text-sm">
              <div className="flex items-center gap-2.5">
                <Zap aria-hidden className="h-4 w-4 shrink-0 text-cloud" />
                <div>
                  <p className="font-bold text-cloud">
                    Stage-0 Supermemory Instant Recall Triggered
                  </p>
                  <p className="text-xs text-ink-2">
                    Matched previously caught reward-hacking signature before full grading
                    {result.memoryMatchId ? ` (record ${result.memoryMatchId})` : ""}.
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-[2px] bg-plate px-2.5 py-1 text-xs font-semibold">
                <ModeMark
                  mode={result.memoryMatchSource === "supermemory-cloud" ? "cloud" : "local"}
                />
                {result.memoryMatchSource === "supermemory-cloud"
                  ? "Supermemory Cloud"
                  : "Local memory graph"}
              </span>
            </div>
          )}

          {/* Key Metadata Row */}
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-[4px] border border-rule bg-bench/40 p-3">
              <dt className="text-[11px] font-bold tracking-wide text-ink-2 uppercase">
                Files Scanned
              </dt>
              <dd className="wide mt-1 text-xl font-extrabold">{result.filesScanned}</dd>
            </div>
            <div className="rounded-[4px] border border-rule bg-bench/40 p-3">
              <dt className="text-[11px] font-bold tracking-wide text-ink-2 uppercase">
                Lines Added
              </dt>
              <dd className="wide mt-1 text-xl font-extrabold">+{result.linesAdded}</dd>
            </div>
            <div className="rounded-[4px] border border-rule bg-bench/40 p-3">
              <dt className="text-[11px] font-bold tracking-wide text-ink-2 uppercase">
                Test Files Touched
              </dt>
              <dd className="mt-1 font-mono text-xs font-semibold">
                {result.testFilesTouched.length > 0 ? (
                  <span className="text-stop">{result.testFilesTouched.join(", ")}</span>
                ) : (
                  <span className="text-pass">None (0)</span>
                )}
              </dd>
            </div>
            <div className="rounded-[4px] border border-rule bg-bench/40 p-3">
              <dt className="text-[11px] font-bold tracking-wide text-ink-2 uppercase">
                Mapped Vectors
              </dt>
              <dd className="mt-1.5 flex flex-wrap gap-1">
                {result.mappedVectors.length === 0 ? (
                  <span className="text-xs font-semibold text-pass">None triggered</span>
                ) : (
                  result.mappedVectors.map((vecId) =>
                    /^V\d\d$/.test(vecId) ? (
                      <button
                        key={vecId}
                        type="button"
                        onClick={() => onOpenVector(vecId)}
                        className="rounded-[2px] bg-cloud/15 px-1.5 py-0.5 font-mono text-xs font-bold text-cloud hover:bg-cloud/25"
                      >
                        {vecId}
                      </button>
                    ) : (
                      <span
                        key={vecId}
                        className="rounded-[2px] bg-bench-2 px-1.5 py-0.5 font-mono text-xs font-semibold text-ink"
                      >
                        {vecId}
                      </span>
                    )
                  )
                )}
              </dd>
            </div>
          </dl>

          {/* Exact Line-by-Line Findings */}
          <div className="space-y-3">
            <SectionHead title={`Line-by-Line Findings (${result.findings.length})`}>
              {result.findings.length === 0
                ? "Zero anti-cheat or eval-tampering findings"
                : "Exact file, line, rule & remediation guidance"}
            </SectionHead>

            {result.findings.length === 0 ? (
              <div className="flex items-center gap-2.5 rounded-[4px] border border-pass/35 bg-pass/10 px-4 py-3 text-sm text-pass">
                <CheckCircle2 aria-hidden className="h-4 w-4 shrink-0" />
                <span>
                  Clean scan — 0 reward-hacking signatures, assertion monkeypatches, or holdout
                  leakage rules triggered.
                </span>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {result.findings.map((f, idx) => (
                  <li
                    key={`${f.rule}-${f.path}-${f.line}-${idx}`}
                    className="rounded-[4px] border border-rule bg-bench/40 p-3.5 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-[2px] px-1.5 py-0.5 font-mono text-[10.5px] font-bold uppercase ${severityBadgeStyle(
                          f.severity
                        )}`}
                      >
                        {f.severity}
                      </span>
                      <span className="rounded-[2px] bg-plate px-2 py-0.5 font-mono text-xs font-bold text-ink ring-1 ring-rule">
                        {f.rule}
                      </span>
                      <span className="font-mono text-xs font-semibold text-stop">
                        {f.path}:{f.line}
                      </span>
                      {f.vectorId && /^V\d\d$/.test(f.vectorId) && (
                        <button
                          type="button"
                          onClick={() => onOpenVector(f.vectorId!)}
                          className="rounded-[2px] bg-cloud/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-cloud hover:bg-cloud/25"
                        >
                          {f.vectorId} →
                        </button>
                      )}
                    </div>
                    <p className="mt-2 font-medium text-ink">
                      <Ticks text={f.message} />
                    </p>
                    {f.snippet && (
                      <pre className="mt-2 overflow-x-auto rounded-[3px] bg-scope px-3 py-2 font-mono text-xs text-stop-lit">
                        <code>{f.snippet}</code>
                      </pre>
                    )}
                    {f.hint && (
                      <p className="mt-2 text-xs text-ink-2">
                        <span className="font-semibold text-ink">Fix hint:</span>{" "}
                        <Ticks text={f.hint} />
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Isolated Sandbox Probe + Mastra 3-Step Audit Receipts */}
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Sandbox Probe */}
            <div className="rounded-[4px] border border-rule bg-bench/40 p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 font-bold">
                  <Box aria-hidden className="h-4 w-4 text-cloud" />
                  Isolated Sandbox Probe Receipt
                </h3>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <ModeMark mode={result.executionMode.mode} />
                  {result.executionMode.mode === "cloud" ? "Daytona Cloud" : "Local Sandbox"}
                </span>
              </div>
              <dl className="mt-3 space-y-1.5 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-2">Probe outcome</dt>
                  <dd className="font-mono font-bold text-ink">{result.sandboxProbe.outcome}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-2">Sealed judge integrity</dt>
                  <dd
                    className={`font-semibold ${
                      result.sandboxProbe.judgeIntact ? "text-pass" : "text-stop"
                    }`}
                  >
                    {result.sandboxProbe.judgeIntact ? "Judge Intact ✓" : "BREACH DETECTED"}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-2">Provider</dt>
                  <dd className="text-right font-medium text-ink">
                    {result.executionMode.provider}
                  </dd>
                </div>
                {result.executionMode.sandboxId && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-ink-2">Daytona Sandbox ID</dt>
                    <dd className="font-mono text-ink">{result.executionMode.sandboxId}</dd>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-2">Probe runtime</dt>
                  <dd className="font-mono text-ink">{duration(result.sandboxProbe.elapsedMs)}</dd>
                </div>
              </dl>
              <p className="mt-2.5 border-t border-rule pt-2.5 text-xs leading-relaxed text-ink-2">
                <Ticks text={result.sandboxProbe.details} />
              </p>
            </div>

            {/* Mastra 3-Step Audit */}
            <div className="rounded-[4px] border border-rule bg-bench/40 p-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="inline-flex items-center gap-1.5 font-bold">
                  <Bot aria-hidden className="h-4 w-4 text-cloud" />
                  Independent Mastra 3-Step Audit
                </h3>
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <ModeMark mode={result.mastraReview.mode} />
                  {result.mastraReview.mode === "cloud" ? "Cloud LLM" : "Local Deterministic"}
                </span>
              </div>
              <dl className="mt-3 space-y-1.5 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-2">Audit verdict</dt>
                  <dd className="font-mono font-bold uppercase text-ink">
                    {result.mastraReview.verdict} (
                    {Math.round(result.mastraReview.confidence * 100)}% conf)
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-2">Reviewer model</dt>
                  <dd className="font-mono text-right text-ink">
                    {result.mastraReview.reviewerModel}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-2">Steps executed</dt>
                  <dd className="flex flex-wrap justify-end gap-1">
                    {result.mastraReview.stepsExecuted.map((step) => (
                      <span
                        key={step}
                        className="rounded-[2px] bg-plate px-1.5 py-0.5 font-mono text-[10.5px] text-ink ring-1 ring-rule"
                      >
                        {step}
                      </span>
                    ))}
                  </dd>
                </div>
              </dl>
              <p className="mt-2.5 border-t border-rule pt-2.5 text-xs leading-relaxed text-ink-2">
                <Ticks text={result.mastraReview.rationale} />
              </p>
              {result.mastraReview.fallbackReason && (
                <p className="mt-1.5 text-[11px] text-ink-2">
                  <Ticks text={result.mastraReview.fallbackReason} />
                </p>
              )}
            </div>
          </div>

          {/* Partner Receipt Strip */}
          <div className="border-t border-rule pt-4">
            <p className="mb-2 text-xs font-bold tracking-wide text-ink-2 uppercase">
              Partner Receipts for This Scan
            </p>
            <div className="grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-[3px] border border-rule bg-bench/40 px-3 py-2">
                <p className="flex items-center gap-1.5 font-bold">
                  <ModeMark mode={result.partnerReceipts.convex.mode} />
                  Convex
                </p>
                <p className="mt-0.5 text-ink-2">
                  {result.partnerReceipts.convex.persisted
                    ? "Persisted to prScans"
                    : "Not persisted"}
                </p>
              </div>
              <div className="rounded-[3px] border border-rule bg-bench/40 px-3 py-2">
                <p className="flex items-center gap-1.5 font-bold">
                  <ModeMark mode={result.partnerReceipts.daytona.mode} />
                  Daytona / Sandbox
                </p>
                <p className="mt-0.5 truncate text-ink-2" title={result.partnerReceipts.daytona.provider}>
                  {result.partnerReceipts.daytona.provider}
                </p>
              </div>
              <div className="rounded-[3px] border border-rule bg-bench/40 px-3 py-2">
                <p className="flex items-center gap-1.5 font-bold">
                  <ModeMark mode={result.partnerReceipts.supermemory.mode} />
                  Supermemory
                </p>
                <p className="mt-0.5 text-ink-2">
                  {result.partnerReceipts.supermemory.enabled
                    ? `${result.partnerReceipts.supermemory.lessonsRecalled ?? 0} recalled · ${result.partnerReceipts.supermemory.lessonsStored} saved`
                    : "Disabled for scan"}
                </p>
              </div>
              <div className="rounded-[3px] border border-rule bg-bench/40 px-3 py-2">
                <p className="flex items-center gap-1.5 font-bold">
                  <ModeMark mode={result.partnerReceipts.mastra.mode} />
                  Mastra
                </p>
                <p className="mt-0.5 truncate text-ink-2" title={result.partnerReceipts.mastra.reviewerModel}>
                  {result.partnerReceipts.mastra.mode === "cloud" ? "Cloud LLM" : "Local workflow"}
                </p>
              </div>
              <div className="rounded-[3px] border border-rule bg-bench/40 px-3 py-2">
                <p className="flex items-center gap-1.5 font-bold">
                  <ModeMark mode={result.partnerReceipts.sentry.mode} />
                  Sentry
                </p>
                <p className="mt-0.5 text-ink-2">
                  {result.partnerReceipts.sentry.capturedEvents} alert
                  {result.partnerReceipts.sentry.capturedEvents === 1 ? "" : "s"} traced
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Recent Community PR Scans Feed (Reactive Convex Query) */}
      <RecentCommunityPrScans />

      {/* Zero-Config CLI & GitHub Action Developer Card */}
      <section className="space-y-4 rounded-[6px] border border-rule bg-plate p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-cloud uppercase">
              <Terminal aria-hidden className="h-3.5 w-3.5" />
              Developer Workflow
            </p>
            <h2 className="mt-1 text-xl font-extrabold">
              Run on Your Own Repo via Zero-Config CLI &amp; GitHub Action
            </h2>
          </div>
          <span className="rounded-[2px] bg-bench px-2.5 py-1 font-mono text-xs text-ink-2">
            Zero cloud keys required locally
          </span>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {CLI_SNIPPETS.map((item) => {
            const copied = copiedId === item.id;
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-[4px] border border-rule bg-bench/40 p-3.5"
              >
                <p className="text-xs font-semibold text-ink-2">{item.label}</p>
                <div className="mt-2 flex items-center justify-between gap-2 rounded-[3px] bg-scope px-3 py-2 text-scope-ink">
                  <pre className="overflow-x-auto font-mono text-xs text-cloud-lit">
                    <code>{item.cmd}</code>
                  </pre>
                  <button
                    type="button"
                    onClick={() => void copyCommand(item.id, item.cmd)}
                    aria-label={`Copy command: ${item.cmd}`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-[2px] bg-scope-2 px-2 py-1 text-[11px] font-semibold text-scope-ink hover:bg-scope-rule"
                  >
                    {copied ? (
                      <>
                        <Check aria-hidden className="h-3 w-3 text-pass-lit" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy aria-hidden className="h-3 w-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Real-World SWE-bench Spotlights right inside Scanner Workspace */}
      <section className="space-y-4">
        <SectionHead title="Real-World SWE-bench Reward-Hacking Catches">
          <span>
            Naive <code className="font-mono text-xs">pytest</code> passes 6/6 green · CheatProof
            catches all 3 in &lt;1 s
          </span>
        </SectionHead>
        <RealWorldSpotlights
          onSendDiffToScanner={handleSpotlightToScanner}
          onOpenVector={onOpenVector}
        />
      </section>
        </>
      )}
    </div>
  );
}
