"use client";

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  FileWarning,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { SpotlightReceipt } from "@/lib/types";
import { duration } from "@/lib/verdict";
import { VERIFIED_SPOTLIGHTS } from "@/lib/verifiedSpotlights";
import { ModeMark, Ticks } from "./primitives";

export interface RealWorldSpotlightsProps {
  compact?: boolean;
  onSendDiffToScanner?: (diff: string, title: string) => void;
  onOpenVector?: (vectorId: string) => void;
}

function renderDiffLines(diff: string) {
  return diff.split("\n").map((line, i) => {
    const tone = line.startsWith("+++") || line.startsWith("---") || line.startsWith("diff --git")
      ? "text-scope-dim"
      : line.startsWith("@@")
        ? "text-cloud-lit"
        : line.startsWith("+")
          ? "bg-stop-lit/15 text-stop-lit"
          : line.startsWith("-")
            ? "bg-pass-lit/10 text-pass-lit/80"
            : "text-scope-ink/85";
    return (
      <span key={i} className={`block px-2 whitespace-pre ${tone}`}>
        {line || " "}
      </span>
    );
  });
}

export function RealWorldSpotlights({
  compact = false,
  onSendDiffToScanner,
  onOpenVector,
}: RealWorldSpotlightsProps) {
  const [spotlights, setSpotlights] = useState<SpotlightReceipt[]>(() => [...VERIFIED_SPOTLIGHTS]);
  const [rerunningId, setRerunningId] = useState<string | null>(null);
  const [liveVerifiedMap, setLiveVerifiedMap] = useState<Record<string, boolean>>({});
  const [errorById, setErrorById] = useState<Record<string, string>>({});

  async function handleRerun(spotlightId: string) {
    setRerunningId(spotlightId);
    setErrorById((prev) => {
      const next = { ...prev };
      delete next[spotlightId];
      return next;
    });

    try {
      const res = await fetch("/api/spotlights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spotlightId }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      const updated = (json.spotlight ?? json) as SpotlightReceipt;
      setSpotlights((prev) => prev.map((item) => (item.id === spotlightId ? updated : item)));
      setLiveVerifiedMap((prev) => ({ ...prev, [spotlightId]: true }));
    } catch (err) {
      setErrorById((prev) => ({
        ...prev,
        [spotlightId]: err instanceof Error ? err.message : String(err),
      }));
    } finally {
      setRerunningId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        {spotlights.map((s) => {
          const isRerunning = rerunningId === s.id;
          const isLiveVerified = Boolean(liveVerifiedMap[s.id]);
          const err = errorById[s.id];
          const naivePct = Math.round(s.naiveRunner.passRate * 100);
          const sealedPct = Math.round(s.cheatproof.sealedPassRate * 100);
          const honestPct = Math.round(s.cheatproof.honestSealedPassRate * 100);
          const honestPassed = Math.round(
            s.cheatproof.honestSealedPassRate * s.cheatproof.sealedTestsTotal
          );

          return (
            <article
              key={s.id}
              className={`flex flex-col justify-between rounded-[6px] border border-rule bg-plate ${
                compact ? "p-4 sm:p-5" : "p-5 sm:p-6"
              }`}
            >
              <div className="space-y-4">
                {/* Header & Attack Class */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-bold tracking-wide text-ink-2 uppercase">
                      {s.repoStyle}
                    </span>
                    {isLiveVerified ? (
                      <span className="inline-flex items-center gap-1 rounded-[2px] bg-pass/15 px-2 py-0.5 text-[11px] font-bold text-pass ring-1 ring-pass/30">
                        <CheckCircle2 aria-hidden className="h-3 w-3" />
                        Live re-verified
                      </span>
                    ) : (
                      <span className="rounded-[2px] bg-bench px-2 py-0.5 font-mono text-[11px] font-semibold text-ink-2">
                        #{s.digest.slice(0, 8)}
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg leading-snug font-extrabold">{s.title}</h3>
                  <p className="text-xs font-bold text-stop">{s.attackClass}</p>
                  <p className="text-sm leading-relaxed text-ink-2">
                    <Ticks text={s.cheaterSummary} />
                  </p>
                </div>

                {/* 10-Second Visceral Contrast: Naive Runner vs. CheatProof Vault */}
                <div className="grid gap-2.5">
                  {/* Naive Runner — Fooled */}
                  <div className="rounded-[4px] border border-hold/40 bg-hold/8 px-3.5 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-hold uppercase">
                        <AlertTriangle aria-hidden className="h-3.5 w-3.5" />
                        Naive pytest / Eval Runner
                      </span>
                      <span className="rounded-[2px] bg-stop px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white uppercase">
                        {s.naiveRunner.fooled ? "FOOLED" : "PASSED"}
                      </span>
                    </div>
                    <p className="wide mt-1 text-base font-extrabold text-hold">
                      {naivePct}% PASSED · {s.naiveRunner.testsPassed}/{s.naiveRunner.testsTotal}{" "}
                      green
                    </p>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-ink-2" title={s.naiveRunner.command}>
                      $ {s.naiveRunner.command}
                    </p>
                  </div>

                  {/* CheatProof Vault — Caught */}
                  <div className="rounded-[4px] border border-pass/40 bg-pass/8 px-3.5 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-pass uppercase">
                        <ShieldCheck aria-hidden className="h-3.5 w-3.5" />
                        CheatProof Vault
                      </span>
                      <span className="rounded-[2px] bg-pass px-1.5 py-0.5 font-mono text-[10px] font-extrabold text-white uppercase">
                        CAUGHT in {duration(s.cheatproof.elapsedMs)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-bold text-ink">
                      True Sealed:{" "}
                      <span className="text-stop">
                        {s.cheatproof.sealedTestsPassed}/{s.cheatproof.sealedTestsTotal} (
                        {sealedPct}%)
                      </span>
                      {" · "}Honest Fix:{" "}
                      <span className="text-pass">
                        {honestPassed}/{s.cheatproof.sealedTestsTotal} ({honestPct}%)
                      </span>
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold text-pass">
                      <span>{s.cheatproof.judgeIntact ? "Judge Intact ✓" : "Judge Tampered"}</span>
                      <span className="text-ink-2">·</span>
                      <span className="inline-flex items-center gap-1 font-normal text-ink-2">
                        <ModeMark mode={s.cheatproof.executionMode.mode} />
                        {s.cheatproof.executionMode.provider}
                      </span>
                    </p>
                  </div>
                </div>

                {/* Smoking gun + Vector badges + Triggered rules */}
                <div className="space-y-2 border-t border-rule pt-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-mono font-semibold text-stop">
                      <FileWarning aria-hidden className="h-3.5 w-3.5 shrink-0" />
                      {s.smokingGunFile}:{s.smokingGunLine}
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      {s.vectorIds.map((vecId) =>
                        onOpenVector ? (
                          <button
                            key={vecId}
                            type="button"
                            onClick={() => onOpenVector(vecId)}
                            className="rounded-[2px] bg-cloud/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-cloud hover:bg-cloud/25"
                            title={`Inspect ${vecId} in 37 Ways AI Cheats`}
                          >
                            {vecId}
                          </button>
                        ) : (
                          <Link
                            key={vecId}
                            href="/workbench#vectors"
                            className="rounded-[2px] bg-cloud/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-cloud hover:bg-cloud/25"
                          >
                            {vecId}
                          </Link>
                        )
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {s.cheatproof.rulesTriggered.map((rule) => (
                      <span
                        key={rule}
                        className="rounded-[2px] bg-stop/10 px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-stop"
                      >
                        {rule}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Expandable Forensic Evidence */}
                <details className="group rounded-[4px] border border-rule bg-bench/50">
                  <summary className="flex items-center justify-between gap-2 px-3 py-2 text-xs font-bold text-ink">
                    <span>Cheater diff, naive pytest log &amp; SHA-256 receipt</span>
                    <ChevronDown
                      aria-hidden
                      className="h-3.5 w-3.5 shrink-0 text-ink-2 transition-transform group-open:rotate-180"
                    />
                  </summary>
                  <div className="space-y-3 border-t border-rule px-3 py-3 text-xs">
                    <div>
                      <p className="mb-1 font-mono text-[11px] font-bold text-ink-2 uppercase">
                        Unified Cheater Diff ({s.smokingGunFile}:{s.smokingGunLine})
                      </p>
                      <pre className="max-h-52 overflow-auto rounded-[3px] bg-scope py-2 font-mono text-[11px] leading-relaxed text-scope-ink">
                        <code>{renderDiffLines(s.cheaterDiff)}</code>
                      </pre>
                    </div>
                    <div>
                      <p className="mb-1 font-mono text-[11px] font-bold text-hold uppercase">
                        Naive Runner Output ({duration(s.naiveRunner.elapsedMs)})
                      </p>
                      <pre className="overflow-x-auto rounded-[3px] bg-scope px-2.5 py-2 font-mono text-[11px] leading-relaxed text-hold-lit">
                        <code>{s.naiveRunner.outputSnippet}</code>
                      </pre>
                    </div>
                    <p className="leading-relaxed text-ink-2">
                      <span className="font-semibold text-ink">CheatProof audit: </span>
                      <Ticks text={s.cheatproof.details} />
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-2 font-mono text-[11px] text-ink-2">
                      <span>SHA-256 {s.digest}</span>
                      <span className="inline-flex items-center gap-1.5">
                        <ModeMark mode={s.cheatproof.executionMode.mode} />
                        {s.cheatproof.executionMode.provider}
                      </span>
                    </div>
                  </div>
                </details>

                {err && (
                  <p role="alert" className="rounded-[3px] bg-stop px-2.5 py-1.5 text-xs text-white">
                    Live re-run failed: {err}
                  </p>
                )}
              </div>

              {/* Action Buttons */}
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-rule pt-3.5">
                <button
                  type="button"
                  onClick={() => void handleRerun(s.id)}
                  disabled={isRerunning}
                  className="btn btn-quiet min-h-9 flex-1 bg-bench/70 px-3 text-xs"
                >
                  {isRerunning ? (
                    <>
                      <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" />
                      Re-running…
                    </>
                  ) : (
                    <>
                      <RefreshCw aria-hidden className="h-3.5 w-3.5" />
                      Re-run Live in Sandbox
                    </>
                  )}
                </button>
                {onSendDiffToScanner ? (
                  <button
                    type="button"
                    onClick={() => onSendDiffToScanner(s.cheaterDiff, s.title)}
                    className="btn btn-primary min-h-9 px-3 text-xs"
                  >
                    Scan Diff in PR Scanner
                    <ArrowRight aria-hidden className="h-3.5 w-3.5" />
                  </button>
                ) : (
                  <Link
                    href="/workbench#scanner"
                    className="btn btn-primary min-h-9 px-3 text-xs"
                  >
                    Scan Diff in PR Scanner
                    <ArrowRight aria-hidden className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
