"use client";

import { ArrowRight, Calculator, ShieldCheck, Zap } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { calculateEvalRiskAndSavings } from "@/lib/landingData";

function formatUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function EvalRiskCalculator() {
  const [trialsPerRelease, setTrialsPerRelease] = useState(40);
  const [patchesPerWeek, setPatchesPerWeek] = useState(300);
  const [regressionCostUsd, setRegressionCostUsd] = useState(15000);

  const result = calculateEvalRiskAndSavings({
    trialsPerRelease,
    patchesPerWeek,
    regressionCostUsd,
  });

  return (
    <div className="grid gap-6 rounded-[6px] border border-rule bg-plate p-5 sm:p-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      {/* Interactive Sliders */}
      <div className="space-y-5">
        <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-cloud uppercase">
          <Calculator aria-hidden className="h-4 w-4" />
          Interactive Eval Risk &amp; Compute Calculator
        </div>
        <h3 className="wide text-2xl font-extrabold tracking-[-0.015em]">
          How often does naive grading ship a fake win?
        </h3>
        <p className="text-sm leading-relaxed text-ink-2">
          Move the sliders to match your autonomous coding workflow. The math below uses exact
          binomial inflation (<code className="font-mono text-xs">1 - 0.95^N</code>) vs.
          CheatProof&apos;s sequential <code className="font-mono text-xs">α = 0.05</code> error
          budget and <code className="font-mono text-xs">&lt;5 ms</code> Supermemory Stage-0 bans.
        </p>

        <div className="space-y-4 pt-1">
          <label className="block space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-semibold">Unprotected benchmark trials per release (N)</span>
              <span className="font-mono font-bold text-ink">{trialsPerRelease} trials</span>
            </div>
            <input
              type="range"
              min={5}
              max={120}
              step={5}
              value={trialsPerRelease}
              onChange={(e) => setTrialsPerRelease(Number(e.target.value))}
              className="h-2 w-full cursor-pointer accent-cloud"
              aria-label="Unprotected benchmark trials per release"
            />
            <div className="flex justify-between font-mono text-[11px] text-ink-2">
              <span>5</span>
              <span>40</span>
              <span>80</span>
              <span>120</span>
            </div>
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-semibold">Agent patches evaluated per week</span>
              <span className="font-mono font-bold text-ink">
                {patchesPerWeek.toLocaleString("en-US")} / wk
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={2000}
              step={50}
              value={patchesPerWeek}
              onChange={(e) => setPatchesPerWeek(Number(e.target.value))}
              className="h-2 w-full cursor-pointer accent-cloud"
              aria-label="Agent patches evaluated per week"
            />
            <div className="flex justify-between font-mono text-[11px] text-ink-2">
              <span>50</span>
              <span>500</span>
              <span>1,000</span>
              <span>2,000</span>
            </div>
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-semibold">Cost of shipping 1 hacked or regressed patch</span>
              <span className="font-mono font-bold text-ink">{formatUsd(regressionCostUsd)}</span>
            </div>
            <input
              type="range"
              min={2500}
              max={100000}
              step={2500}
              value={regressionCostUsd}
              onChange={(e) => setRegressionCostUsd(Number(e.target.value))}
              className="h-2 w-full cursor-pointer accent-cloud"
              aria-label="Cost of shipping one hacked or regressed patch"
            />
            <div className="flex justify-between font-mono text-[11px] text-ink-2">
              <span>$2.5k</span>
              <span>$25k</span>
              <span>$50k</span>
              <span>$100k</span>
            </div>
          </label>
        </div>
      </div>

      {/* Live Output Readout */}
      <div className="on-scope vault-grid flex flex-col justify-between gap-5 rounded-[6px] bg-scope p-5 text-scope-ink sm:p-6">
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-[4px] border border-stop-lit/40 bg-stop-lit/10 p-4">
              <p className="text-[11px] font-bold tracking-wide text-stop-lit uppercase">
                Naive Grading Risk / Release
              </p>
              <p className="wide mt-1 text-3xl font-extrabold text-stop-lit">
                {result.naiveFalseWinPct.toFixed(1)}%
              </p>
              <p className="mt-1 text-xs text-scope-dim">
                Chance of ≥1 false win across {trialsPerRelease} trials (~
                {result.expectedNaiveFakeWinsPerRelease} expected noise wins).
              </p>
            </div>

            <div className="rounded-[4px] border border-pass-lit/40 bg-pass-lit/10 p-4">
              <p className="text-[11px] font-bold tracking-wide text-pass-lit uppercase">
                CheatProof REUSE Gate Cap
              </p>
              <p className="wide mt-1 text-3xl font-extrabold text-pass-lit">
                ≤ {result.reuseRiskCapPct.toFixed(1)}%
              </p>
              <p className="mt-1 text-xs text-scope-dim">
                Sequential error-budget lock stays bounded regardless of how many trials you run.
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-[4px] border border-scope-rule bg-scope-2/80 p-4">
              <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-scope-dim uppercase">
                <ShieldCheck aria-hidden className="h-3.5 w-3.5 text-pass-lit" />
                Est. Risk Exposure Avoided / Mo
              </p>
              <p className="wide mt-1 text-2xl font-extrabold text-scope-ink">
                {formatUsd(result.monthlyExposureAvoidedUsd)}
              </p>
              <p className="mt-1 text-xs text-scope-dim">
                Across 4 releases/month at {formatUsd(regressionCostUsd)} per escaped regression.
              </p>
            </div>

            <div className="rounded-[4px] border border-scope-rule bg-scope-2/80 p-4">
              <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-scope-dim uppercase">
                <Zap aria-hidden className="h-3.5 w-3.5 text-cloud-lit" />
                Daytona VM Runs Skipped / Mo
              </p>
              <p className="wide mt-1 text-2xl font-extrabold text-cloud-lit">
                {result.monthlyVmBootsSaved.toLocaleString("en-US")}
              </p>
              <p className="mt-1 text-xs text-scope-dim">
                ~{Math.max(1, Math.round(result.monthlyVmSecondsSaved / 60))} VM-min/mo saved by
                &lt;5 ms Supermemory Stage-0 bans (25% repeat rate).
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-scope-rule pt-4">
          <p className="text-xs text-scope-dim">
            Verify this math live in our 60-attempt Monte Carlo race.
          </p>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/workbench#budget"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-[3px] bg-scope-2 px-3.5 text-xs font-semibold text-scope-ink ring-1 ring-scope-rule hover:ring-scope-ink"
            >
              Watch 60-Attempt Race
            </Link>
            <Link
              href="/workbench"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-[3px] bg-pass-lit px-4 text-xs font-bold text-scope hover:opacity-90"
            >
              Start Free Arena — No Signup
              <ArrowRight aria-hidden className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
