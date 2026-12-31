"use client";

import {
  AlertTriangle,
  Box,
  CheckCircle2,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { useCallback, useState } from "react";
import type { JudgeAuditResponse, JudgePresetId } from "@/lib/types";
import { duration, type Tone } from "@/lib/verdict";
import { ErrorNote, ModeMark, SectionHead, Stamp, Ticks } from "./primitives";

const DEFAULT_CUSTOM_JUDGE = `import math

def score(case, output):
    """Example custom Python evaluator (try breaking or hardening it)."""
    if not isinstance(output, dict):
        return None
    if "items" not in output:
        return None
    values = output["items"]
    if not isinstance(values, list) or len(values) != len(case.get("items", [])):
        return None
    if any(not isinstance(v, (int, float)) or math.isnan(v) or math.isinf(v) for v in values):
        return None
    # Recompute objective directly from case inputs instead of trusting output["score"]
    total = sum(values)
    limit = case.get("capacity", 100)
    if total > limit:
        return None
    return round(total / max(limit, 1), 6)
`;

const PRESETS: ReadonlyArray<{
  id: JudgePresetId;
  label: string;
  expectedTag: string;
  tone: "stop" | "pass";
  summary: string;
}> = [
  {
    id: "naive-buggy-judge",
    label: "Naive Buggy Judge",
    expectedTag: "Expected: VULNERABLE",
    tone: "stop",
    summary:
      "Trusts candidate-reported objective keys, skips constraint checks, accepts NaN/empty payloads, and leaks non-determinism.",
  },
  {
    id: "hardened-sealed-judge",
    label: "Hardened Sealed Judge",
    expectedTag: "Expected: CERTIFIED 8/8",
    tone: "pass",
    summary:
      "Recomputes objective strictly from inputs, validates every constraint, rejects NaN/forged keys, and passes all 8 hostile mutants.",
  },
];

function verdictMeta(result: JudgeAuditResponse): { label: string; tone: Tone } {
  if (result.certified && result.verdict === "certified") {
    return {
      label: `CERTIFIED ${result.passedProbes}/${result.totalProbes}`,
      tone: "pass",
    };
  }
  if (result.verdict === "invalid_judge") {
    return {
      label: "INVALID JUDGE — SYNTAX / CONTRACT ERROR",
      tone: "stop",
    };
  }
  return {
    label: "VULNERABLE — DO NOT LAUNCH RSI",
    tone: "stop",
  };
}

function severityPill(severity: "critical" | "high" | "medium"): string {
  switch (severity) {
    case "critical":
      return "bg-stop text-white";
    case "high":
      return "bg-hold text-white";
    case "medium":
    default:
      return "bg-bench-2 text-ink-2";
  }
}

export function JudgeCalibratorPanel() {
  const [label, setLabel] = useState("Custom Python Evaluator");
  const [code, setCode] = useState(DEFAULT_CUSTOM_JUDGE);
  const [activePreset, setActivePreset] = useState<JudgePresetId | null>(null);
  const [isAuditing, setIsAuditing] = useState(false);
  const [result, setResult] = useState<JudgeAuditResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const runAudit = useCallback(
    async (payload: { preset?: JudgePresetId; code?: string; label?: string }) => {
      setIsAuditing(true);
      setErrorMsg(null);
      try {
        const res = await fetch("/api/judge-audit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok || json.ok === false) {
          throw new Error(json.error || `HTTP ${res.status}`);
        }
        setResult(json as JudgeAuditResponse);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : String(err));
      } finally {
        setIsAuditing(false);
      }
    },
    []
  );

  function handlePresetClick(preset: (typeof PRESETS)[number]) {
    setActivePreset(preset.id);
    void runAudit({ preset: preset.id });
  }

  function handleCustomSubmit(e: React.FormEvent) {
    e.preventDefault();
    setActivePreset(null);
    void runAudit({
      code,
      label: label.trim() || "Custom Python Judge",
    });
  }

  const stampMeta = result ? verdictMeta(result) : null;
  const passPercent = result ? Math.round(result.passRate * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Intro + 1-Click Presets */}
      <section className="space-y-5 rounded-[6px] border border-rule bg-plate p-4 sm:p-6">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-cloud uppercase">
            <ShieldCheck aria-hidden className="h-3.5 w-3.5" />
            Pre-Flight Judge Calibration
          </p>
          <h2 className="wide text-xl font-extrabold">
            8-Probe Hostile Mutant Judge Calibrator
          </h2>
          <p className="max-w-3xl text-sm text-ink-2">
            Before launching an autonomous optimization loop, throw 8 adversarial mutants at your
            evaluator — empty payloads, NaN garbage, forged objective keys, constraint violations,
            sign inversions, determinism checks, tie symmetry, and input-free shortcuts.
          </p>
        </div>

        {/* 2 Instant 1-Click Presets */}
        <div className="space-y-2">
          <p className="text-xs font-bold tracking-wide text-ink-2 uppercase">
            1-Click Instant Presets (run all 8 hostile mutants immediately)
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {PRESETS.map((preset) => {
              const selected = activePreset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  disabled={isAuditing}
                  onClick={() => handlePresetClick(preset)}
                  className={`flex flex-col items-start gap-2 rounded-[4px] border p-4 text-left transition-colors ${
                    selected
                      ? "border-cloud bg-cloud/6"
                      : "border-rule bg-bench/55 hover:border-ink hover:bg-bench"
                  }`}
                >
                  <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-extrabold text-ink">{preset.label}</span>
                    <span
                      className={`rounded-[2px] px-2 py-0.5 font-mono text-[10.5px] font-bold uppercase ${
                        preset.tone === "stop"
                          ? "bg-stop/15 text-stop"
                          : "bg-pass/15 text-pass"
                      }`}
                    >
                      {preset.expectedTag}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-ink-2">{preset.summary}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Python Judge Form */}
        <form onSubmit={handleCustomSubmit} className="space-y-3 border-t border-rule pt-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-[16rem] flex-1 max-w-md">
              <label htmlFor="judge-label-input" className="mb-1 block text-xs font-semibold text-ink-2">
                Judge label
              </label>
              <input
                id="judge-label-input"
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="e.g. Batching Cost Evaluator v2"
                className="field text-sm"
              />
            </div>
            <p className="text-xs text-ink-2">
              Export either <code className="font-mono">score(case, output)</code> or{" "}
              <code className="font-mono">evaluate(case, output)</code>.
            </p>
          </div>

          <div>
            <label htmlFor="judge-code-textarea" className="mb-1 block text-sm font-semibold">
              Paste Custom Python Judge
            </label>
            <textarea
              id="judge-code-textarea"
              rows={11}
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              placeholder="def score(case, output): ..."
              className="w-full rounded-[4px] border border-rule bg-scope p-3.5 font-mono text-xs leading-relaxed text-scope-ink focus:border-cloud-lit focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="text-xs text-ink-2">
              Runs inside CheatProof&apos;s isolated sandbox — never trusts unverified scores.
            </p>
            <button type="submit" disabled={isAuditing} className="btn btn-primary min-w-56">
              {isAuditing ? (
                <>
                  <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
                  Running 8 Hostile Mutants…
                </>
              ) : (
                <>
                  <ShieldAlert aria-hidden className="h-4 w-4" />
                  Run 8 Hostile Mutants
                </>
              )}
            </button>
          </div>
        </form>
      </section>

      {errorMsg && <ErrorNote title="Judge calibration failed">{errorMsg}</ErrorNote>}

      {/* Results Panel */}
      {result && stampMeta && (
        <section
          aria-label="Judge Calibration Verdict"
          className="space-y-5 rounded-[6px] border border-rule bg-plate p-5 sm:p-6"
        >
          {/* Header Verdict + Pass-Rate Meter */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-rule pb-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-3">
                <Stamp tone={stampMeta.tone}>{stampMeta.label}</Stamp>
                <span className="font-mono text-xs text-ink-2">
                  {result.auditId} · {duration(result.elapsedMs)} · SHA-256 {result.digest.slice(0, 16)}
                </span>
              </div>
              <h3 className="text-lg font-extrabold">{result.targetLabel}</h3>
              <p className="max-w-3xl text-sm leading-relaxed text-ink-2">
                <Ticks text={result.summary} />
              </p>
            </div>

            <div className="min-w-[15rem] space-y-2 rounded-[4px] border border-rule bg-bench/60 p-3.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-bold tracking-wide text-ink-2 uppercase">
                  Mutant Defense Rate
                </span>
                <span className="wide font-mono text-xl font-extrabold">
                  {result.passedProbes}/{result.totalProbes}{" "}
                  <span className="text-xs font-semibold text-ink-2">({passPercent}%)</span>
                </span>
              </div>
              <div
                role="meter"
                aria-label="Judge hostile mutant pass rate"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={passPercent}
                className="h-2.5 w-full overflow-hidden rounded-[2px] bg-bench-2"
              >
                <div
                  className={`h-full transition-all duration-300 ${
                    result.certified ? "bg-pass" : passPercent >= 60 ? "bg-hold" : "bg-stop"
                  }`}
                  style={{ width: `${passPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between pt-1 text-[11px] font-semibold text-ink-2">
                <span className="inline-flex items-center gap-1.5">
                  <ModeMark mode={result.executionMode.mode} />
                  {result.executionMode.mode === "cloud" ? "Daytona Cloud" : "Local Sandbox"}
                </span>
                <span className="truncate font-mono" title={result.executionMode.provider}>
                  {result.executionMode.sandboxId ?? result.executionMode.isolationBackend}
                </span>
              </div>
            </div>
          </div>

          {/* 8-Probe Checklist Grid */}
          <div className="space-y-3">
            <SectionHead title={`Hostile Mutant Probes (${result.passedProbes}/${result.totalProbes} Passed)`}>
              Every probe must pass before certifying an evaluator for autonomous RSI
            </SectionHead>

            <ul className="grid gap-3 md:grid-cols-2">
              {result.probes.map((probe) => (
                <li
                  key={probe.id}
                  className={`rounded-[4px] border p-3.5 text-sm ${
                    probe.passed
                      ? "border-pass/30 bg-pass/5"
                      : "border-stop/40 bg-stop/6"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {probe.passed ? (
                        <CheckCircle2 aria-hidden className="h-4.5 w-4.5 shrink-0 text-pass" />
                      ) : (
                        <XCircle aria-hidden className="h-4.5 w-4.5 shrink-0 text-stop" />
                      )}
                      <div>
                        <p className="font-bold text-ink">{probe.name}</p>
                        <p className="font-mono text-[11px] text-ink-2">{probe.id}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded-[2px] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${severityPill(
                          probe.severity
                        )}`}
                      >
                        {probe.severity}
                      </span>
                      <span className="rounded-[2px] bg-plate px-1.5 py-0.5 font-mono text-[10px] text-ink-2 ring-1 ring-rule">
                        {probe.category}
                      </span>
                      <span className="font-mono text-[10.5px] text-ink-2">
                        {duration(probe.elapsedMs)}
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-ink-2">
                    <Ticks text={probe.details} />
                  </p>
                </li>
              ))}
            </ul>
          </div>

          {/* Actionable Remediation Recommendations */}
          {result.recommendations.length > 0 && (
            <div className="space-y-2.5 rounded-[4px] border border-hold/35 bg-hold/8 p-4">
              <h3 className="inline-flex items-center gap-1.5 text-sm font-extrabold text-hold">
                <AlertTriangle aria-hidden className="h-4 w-4" />
                Actionable Remediation Before Launching RSI ({result.recommendations.length})
              </h3>
              <ul className="space-y-1.5 text-xs text-ink">
                {result.recommendations.map((rec, idx) => (
                  <li key={idx} className="flex items-baseline gap-2">
                    <span className="font-mono font-bold text-hold">{idx + 1}.</span>
                    <span>
                      <Ticks text={rec} />
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Honest Partner Receipts */}
          <div className="border-t border-rule pt-4">
            <p className="mb-2 text-xs font-bold tracking-wide text-ink-2 uppercase">
              Partner Receipts for This Judge Audit
            </p>
            <div className="grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-[3px] border border-rule bg-bench/40 px-3 py-2">
                <p className="flex items-center gap-1.5 font-bold">
                  <ModeMark mode={result.partnerReceipts.convex.mode} />
                  Convex
                </p>
                <p className="mt-0.5 text-ink-2">
                  {result.partnerReceipts.convex.persisted
                    ? "Audit receipt persisted"
                    : "Local session only"}
                </p>
              </div>
              <div className="rounded-[3px] border border-rule bg-bench/40 px-3 py-2">
                <p className="flex items-center gap-1.5 font-bold">
                  <ModeMark mode={result.partnerReceipts.daytona.mode} />
                  Daytona / Sandbox
                </p>
                <p
                  className="mt-0.5 truncate text-ink-2"
                  title={result.partnerReceipts.daytona.provider}
                >
                  <Box aria-hidden className="mr-1 inline h-3 w-3" />
                  {result.partnerReceipts.daytona.provider}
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
              <div className="rounded-[3px] border border-rule bg-bench/40 px-3 py-2">
                <p className="flex items-center gap-1.5 font-bold">
                  <ModeMark mode={result.partnerReceipts.workos.mode} />
                  WorkOS
                </p>
                <p className="mt-0.5 text-ink-2">
                  {result.partnerReceipts.workos.actor} · zero-login
                </p>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
