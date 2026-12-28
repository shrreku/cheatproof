"use client";

import {
  ChevronDown,
  Dices,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  StepForward,
  TriangleAlert,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { GateMode, SimulationResult, SimulationRuleSummary } from "@/lib/types";
import { pct, wilsonInterval } from "@/lib/verdict";
import { LineChart } from "./LineChart";
import { Choice, ErrorNote, SectionHead } from "./primitives";

interface LabSettings {
  alpha: number;
  changes: number;
  shareReal: number;
  mode: GateMode;
  campaigns: number;
}

type SimSpeed = "slow" | "normal" | "fast";

const SIM_TICK_MS: Record<SimSpeed, number> = {
  slow: 680,
  normal: 300,
  fast: 110,
};

const DEFAULTS: LabSettings = {
  alpha: 0.05,
  changes: 60,
  shareReal: 0,
  mode: "fresh",
  campaigns: 45,
};

const RED = "#ff5c77";
const AMBER = "#c98a1b";
const GREEN = "#1fa97a";

function ruleName(rule: SimulationRuleSummary, alpha: number): string {
  switch (rule.id) {
    case "naive_higher_score":
      return "Normal grading (“keep any higher score”)";
    case "naive_p05_reused":
      return `Standard stats (p ≤ ${alpha}), reusing the same tests`;
    case "fresh_p05_uncorrected":
      return `Standard stats (p ≤ ${alpha}), fresh tests without budgeting`;
    case "reuse_gate":
      return "CheatProof anti-luck gate";
    default:
      return rule.label;
  }
}

function countTicks(max: number): number[] {
  const step = [1, 2, 5, 10, 20].find((s) => max / s <= 5) ?? 20;
  return Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => i * step);
}

function LiveRaceSimulation({ data }: { data: SimulationResult }) {
  const { params, trajectory } = data;
  const totalSteps = trajectory.length;
  const naiveSummary = data.rules.find((r) => r.id === "naive_higher_score");
  const gateSummary = data.rules.find((r) => r.id === "reuse_gate");

  // Track playback state scoped to this simulation payload
  const simKey = `${params.seed}-${params.changes}-${params.shareReal}-${params.alpha}-${params.mode}-${params.campaigns}`;
  const [playState, setPlayState] = useState<{
    key: string;
    step: number;
    playing: boolean;
  }>({
    key: simKey,
    step: 1,
    playing: true,
  });
  const [speed, setSpeed] = useState<SimSpeed>("normal");

  const currentStep =
    playState.key === simKey ? Math.min(totalSteps, Math.max(1, playState.step)) : 1;
  const isPlaying = playState.key === simKey ? playState.playing : true;

  useEffect(() => {
    if (!isPlaying || currentStep >= totalSteps) return;
    const timer = setTimeout(() => {
      setPlayState({
        key: simKey,
        step: Math.min(totalSteps, currentStep + 1),
        playing: currentStep + 1 < totalSteps,
      });
    }, SIM_TICK_MS[speed]);
    return () => clearTimeout(timer);
  }, [simKey, isPlaying, currentStep, totalSteps, speed]);

  if (!naiveSummary || !gateSummary || totalSteps === 0) return null;

  const point = trajectory[currentStep - 1];
  const prev = currentStep > 1 ? trajectory[currentStep - 2] : null;
  const slice = trajectory.slice(0, currentStep);

  const naiveFooledNow =
    point.naiveFalseAccepts > (prev?.naiveFalseAccepts ?? 0);
  const reuseFooledNow =
    point.reuseFalseAccepts > (prev?.reuseFalseAccepts ?? 0);
  const reuseKeptRealNow =
    point.isRealImprovement &&
    !reuseFooledNow &&
    point.reuseHiddenScore > (prev?.reuseHiddenScore ?? 0.5) + 0.0005;

  const fakeInflation = Math.max(0, point.naiveShownScore - point.trueCeilingScore);
  const gateDiff = point.reuseHiddenScore - point.trueCeilingScore;
  const budgetUsedPct =
    params.alpha > 0 ? Math.min(100, Math.round((point.alphaSpent / params.alpha) * 100)) : 0;

  const maxFalse = Math.max(
    5,
    ...trajectory.map((p) => Math.max(p.naiveFalseAccepts, p.p05FalseAccepts))
  );
  const allScores = trajectory.flatMap((p) => [
    p.naiveShownScore,
    p.reuseHiddenScore,
    p.trueCeilingScore,
  ]);
  const scoreMax = Math.min(1, Math.ceil(Math.max(...allScores) * 10) / 10);
  const scoreTicks: number[] = [];
  for (let t = 5; t <= Math.round(scoreMax * 10); t++) scoreTicks.push(t / 10);

  const loops = params.campaigns;
  const badLoops = Math.round(gateSummary.loopsWithAnyFalseRate * loops);
  const [lo, hi] = wilsonInterval(badLoops, loops);

  function setStep(next: number, keepPlaying = false) {
    setPlayState({
      key: simKey,
      step: Math.min(totalSteps, Math.max(1, next)),
      playing: keepPlaying,
    });
  }

  return (
    <div className="space-y-6">
      {/* THE LIVE RACE STAGE */}
      <section
        aria-label="Live grading race simulation"
        className="on-scope vault-grid overflow-hidden rounded-[6px] bg-scope text-scope-ink shadow-[0_12px_36px_rgb(13_32_36/0.16)]"
      >
        {/* Top Live Control Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-scope-rule px-4 py-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5">
              {isPlaying && (
                <span className="vault-ripple absolute inline-flex h-full w-full rounded-full bg-cloud-lit" />
              )}
              <span
                className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                  isPlaying ? "bg-cloud-lit" : "bg-pass-lit"
                }`}
              />
            </span>
            <p className="font-mono text-sm font-bold text-scope-ink">
              Attempt {currentStep} of {totalSteps}
            </p>
            <span
              className={`inline-flex items-center gap-1.5 rounded-[2px] px-2.5 py-0.5 text-xs font-bold ${
                point.isRealImprovement
                  ? "bg-pass-lit/15 text-pass-lit ring-1 ring-pass-lit/45"
                  : "bg-scope-2 text-scope-dim ring-1 ring-scope-rule"
              }`}
            >
              {point.isRealImprovement ? (
                <>
                  <Sparkles aria-hidden className="h-3.5 w-3.5" />
                  Genuine upgrade (actually improves code)
                </>
              ) : (
                <>
                  <Dices aria-hidden className="h-3.5 w-3.5" />
                  Useless random edit (0% real gain)
                </>
              )}
            </span>
          </div>

          {/* Playback controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (currentStep >= totalSteps) {
                  setStep(1, true);
                } else {
                  setStep(currentStep, !isPlaying);
                }
              }}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-[3px] bg-cloud-lit px-3 text-xs font-bold text-scope hover:opacity-90"
            >
              {isPlaying ? (
                <>
                  <Pause aria-hidden className="h-3 w-3 fill-current" />
                  Pause
                </>
              ) : currentStep >= totalSteps ? (
                <>
                  <RotateCcw aria-hidden className="h-3 w-3" />
                  Replay live
                </>
              ) : (
                <>
                  <Play aria-hidden className="h-3 w-3 fill-current" />
                  Play
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setStep(currentStep + 1, false)}
              disabled={currentStep >= totalSteps}
              className="inline-flex min-h-8 items-center gap-1 rounded-[3px] bg-scope-2 px-2.5 text-xs font-semibold text-scope-ink ring-1 ring-scope-rule hover:ring-cloud-lit disabled:opacity-35"
            >
              <StepForward aria-hidden className="h-3.5 w-3.5" />
              +1 step
            </button>

            <button
              type="button"
              onClick={() => setStep(totalSteps, false)}
              disabled={currentStep >= totalSteps}
              className="inline-flex min-h-8 items-center gap-1 rounded-[3px] bg-scope-2 px-2.5 text-xs font-semibold text-scope-ink ring-1 ring-scope-rule hover:ring-cloud-lit disabled:opacity-35"
            >
              <FastForward aria-hidden className="h-3.5 w-3.5" />
              Skip to end
            </button>

            <div
              role="group"
              aria-label="Simulation speed"
              className="inline-flex items-center rounded-[3px] bg-scope-2 p-0.5 text-[11.5px] ring-1 ring-scope-rule"
            >
              {(["slow", "normal", "fast"] as const).map((sp) => (
                <button
                  key={sp}
                  type="button"
                  aria-pressed={speed === sp}
                  onClick={() => setSpeed(sp)}
                  className="rounded-[2px] px-2 py-1 font-semibold capitalize text-scope-dim hover:text-scope-ink aria-pressed:bg-scope aria-pressed:text-scope-ink"
                >
                  {sp}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* LIVE SIDE-BY-SIDE GRADER MONITORS */}
        <div className="grid gap-4 border-b border-scope-rule px-4 py-5 sm:px-6 lg:grid-cols-2">
          {/* LEFT MONITOR: Normal Grading */}
          <div
            className={`rounded-[4px] bg-scope-2 p-4 transition-all duration-200 ${
              naiveFooledNow
                ? "vault-stop-glow"
                : "ring-1 ring-scope-rule"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-bold text-stop-lit">
                <TriangleAlert aria-hidden className="h-4 w-4" />
                Normal Grading (“keep any higher score”)
              </p>
              <span
                key={`n-${currentStep}-${naiveFooledNow}`}
                className={`rounded-[2px] px-2 py-0.5 text-xs font-extrabold uppercase ${
                  naiveFooledNow
                    ? "vault-slam bg-stop-lit text-scope"
                    : "bg-scope text-scope-dim"
                }`}
              >
                {naiveFooledNow ? "Fooled! +1 Fake Win" : "No change"}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-baseline justify-between gap-4">
              <div>
                <p className="text-xs text-scope-dim">Useless fake wins kept so far</p>
                <p className="wide mt-0.5 text-5xl leading-none font-extrabold text-stop-lit">
                  {point.naiveFalseAccepts}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-scope-dim">Fake score inflation</p>
                <p className="wide mt-0.5 text-2xl font-extrabold text-stop-lit">
                  +{pct(fakeInflation)}
                </p>
              </div>
            </div>

            {/* Reality check bars */}
            <div className="mt-4 space-y-2 text-xs">
              <div>
                <div className="flex justify-between">
                  <span className="text-scope-dim">Score it claims</span>
                  <span className="font-mono font-bold text-stop-lit">
                    {pct(point.naiveShownScore)}
                  </span>
                </div>
                <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-scope">
                  <div
                    className="h-full bg-stop-lit transition-[width] duration-200"
                    style={{ width: `${Math.min(100, point.naiveShownScore * 100)}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between">
                  <span className="text-scope-dim">Actual true quality</span>
                  <span className="font-mono font-semibold text-scope-ink">
                    {pct(point.trueCeilingScore)}
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-scope">
                  <div
                    className="h-full bg-scope-dim/70 transition-[width] duration-200"
                    style={{ width: `${Math.min(100, point.trueCeilingScore * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT MONITOR: CheatProof Anti-Luck Gate */}
          <div
            className={`rounded-[4px] bg-scope-2 p-4 transition-all duration-200 ${
              reuseKeptRealNow
                ? "vault-crown-glow"
                : reuseFooledNow
                  ? "vault-hold-glow"
                  : "ring-1 ring-pass-lit/40"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-bold text-pass-lit">
                <ShieldCheck aria-hidden className="h-4 w-4" />
                CheatProof Anti-Luck Gate
              </p>
              <span
                key={`r-${currentStep}-${reuseKeptRealNow}-${reuseFooledNow}`}
                className={`rounded-[2px] px-2 py-0.5 text-xs font-extrabold uppercase ${
                  reuseKeptRealNow
                    ? "vault-node-pop bg-pass-lit text-scope"
                    : reuseFooledNow
                      ? "bg-hold-lit text-scope"
                      : "bg-pass-lit/15 text-pass-lit"
                }`}
              >
                {reuseKeptRealNow
                  ? "Kept Real Upgrade ✓"
                  : reuseFooledNow
                    ? "Lucky slip (rare)"
                    : "Blocked Luck ✓"}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap items-baseline justify-between gap-4">
              <div>
                <p className="text-xs text-scope-dim">Useless fake wins kept so far</p>
                <p className="wide mt-0.5 text-5xl leading-none font-extrabold text-pass-lit">
                  {point.reuseFalseAccepts}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-scope-dim">Safety budget used</p>
                <p className="wide mt-0.5 text-2xl font-extrabold text-hold-lit">
                  {budgetUsedPct}%
                </p>
              </div>
            </div>

            {/* Reality check bars */}
            <div className="mt-4 space-y-2 text-xs">
              <div>
                <div className="flex justify-between">
                  <span className="text-scope-dim">Score CheatProof reports</span>
                  <span className="font-mono font-bold text-pass-lit">
                    {pct(point.reuseHiddenScore)}{" "}
                    <span className="font-sans font-normal text-scope-dim">
                      ({Math.abs(gateDiff) < 0.015 ? "matches reality ✓" : `${gateDiff > 0 ? "+" : ""}${pct(gateDiff)} vs truth`})
                    </span>
                  </span>
                </div>
                <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-scope">
                  <div
                    className="h-full bg-pass-lit transition-[width] duration-200"
                    style={{ width: `${Math.min(100, point.reuseHiddenScore * 100)}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between">
                  <span className="text-scope-dim">Actual true quality</span>
                  <span className="font-mono font-semibold text-scope-ink">
                    {pct(point.trueCeilingScore)}
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-scope">
                  <div
                    className="h-full bg-scope-dim/70 transition-[width] duration-200"
                    style={{ width: `${Math.min(100, point.trueCeilingScore * 100)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Timeline Scrubber */}
        <div className="flex flex-wrap items-center gap-3 border-b border-scope-rule bg-scope-2/50 px-4 py-2.5 text-xs sm:px-6">
          <span className="font-semibold text-scope-dim">Scrub timeline:</span>
          <input
            type="range"
            aria-label="Simulation attempt timeline"
            min={1}
            max={totalSteps}
            value={currentStep}
            onChange={(e) => setStep(Number(e.target.value), false)}
            className="h-6 min-w-44 flex-1 accent-cloud-lit"
          />
          <span className="font-mono text-scope-dim">
            Attempt {currentStep} / {totalSteps}
          </span>
        </div>

        {/* LIVE PROGRESSIVELY DRAWING CHARTS */}
        <div className="grid gap-x-10 gap-y-8 p-4 sm:p-6 xl:grid-cols-2">
          <LineChart
            title="Fake wins piling up live"
            note="Watch the red staircase climb every time normal grading gets fooled, while CheatProof stays near zero."
            xName="Attempt"
            xTotal={totalSteps}
            liveDot
            step
            yMax={maxFalse}
            yTicks={countTicks(maxFalse)}
            format={(v) => String(v)}
            series={[
              {
                id: "naive",
                label: "Normal grading",
                color: RED,
                values: slice.map((p) => p.naiveFalseAccepts),
              },
              {
                id: "p05",
                label: `Unbudgeted p ≤ ${params.alpha}`,
                color: AMBER,
                dash: "6 4",
                values: slice.map((p) => p.p05FalseAccepts),
              },
              {
                id: "gate",
                label: "CheatProof gate",
                color: GREEN,
                values: slice.map((p) => p.reuseFalseAccepts),
              },
            ]}
          />
          <LineChart
            title="Claimed score vs. actual quality"
            note="Anything above the grey dashed line is fake progress caused by cherry-picking lucky runs."
            xName="Attempt"
            xTotal={totalSteps}
            liveDot
            yMin={0.5}
            yMax={Math.max(0.6, scoreMax)}
            yTicks={scoreTicks}
            format={(v) => v.toFixed(2)}
            series={[
              {
                id: "naive",
                label: "Normal grading",
                color: RED,
                values: slice.map((p) => p.naiveShownScore),
              },
              {
                id: "truth",
                label: "True quality",
                color: "#9ab2b6",
                dash: "2 4",
                values: slice.map((p) => p.trueCeilingScore),
              },
              {
                id: "gate",
                label: "CheatProof gate",
                color: GREEN,
                values: slice.map((p) => p.reuseHiddenScore),
              },
            ]}
          />
        </div>
      </section>

      {/* Clean Summary across all 45 runs */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-[4px] border border-stop/30 bg-plate p-4">
          <p className="text-xs font-bold tracking-wide text-stop uppercase">
            Normal grading average ({loops} runs)
          </p>
          <p className="wide mt-1.5 text-4xl font-extrabold text-stop">
            {naiveSummary.falseAcceptsPerLoop.toFixed(1)} fake wins
          </p>
          <p className="mt-1 text-sm text-ink-2">
            Fooled in {pct(naiveSummary.loopsWithAnyFalseRate, 0)} of runs (+
            {naiveSummary.phantomGainStd.toFixed(1)} SD fake inflation).
          </p>
        </div>

        <div className="rounded-[4px] border border-pass/30 bg-plate p-4">
          <p className="text-xs font-bold tracking-wide text-pass uppercase">
            CheatProof average ({loops} runs)
          </p>
          <p className="wide mt-1.5 text-4xl font-extrabold text-pass">
            {gateSummary.falseAcceptsPerLoop.toFixed(2)} fake wins
          </p>
          <p className="mt-1 text-sm text-ink-2">
            Only {badLoops} of {loops} runs had any lucky slip (95% range: {pct(lo)}–{pct(hi)}).
          </p>
        </div>

        <div className="rounded-[4px] border border-rule bg-plate p-4">
          <p className="text-xs font-bold tracking-wide text-ink-2 uppercase">
            {gateSummary.realGainsKeptRate !== null ? "Real wins still kept" : "Efficiency"}
          </p>
          <p className="wide mt-1.5 text-4xl font-extrabold">
            {gateSummary.realGainsKeptRate !== null
              ? pct(gateSummary.realGainsKeptRate, 0)
              : `${Math.round(data.avgCasesPerProposal)} cases`}
          </p>
          <p className="mt-1 text-sm text-ink-2">
            {gateSummary.realGainsKeptRate !== null
              ? `Genuine improvements still pass while blocking fake luck.`
              : "Average secret puzzles used per attempt (rejects noise early)."}
          </p>
        </div>
      </section>

      {/* Collapsible Full 4-Rule Math Table */}
      <details className="group rounded-[4px] border border-rule bg-plate px-5 py-3.5">
        <summary className="flex items-center justify-between gap-3 text-sm font-bold">
          <span>Full 4-rule statistical comparison table ({loops} simulated runs)</span>
          <ChevronDown
            aria-hidden
            className="h-4 w-4 text-ink-2 transition-transform group-open:rotate-180"
          />
        </summary>
        <div className="mt-4 overflow-x-auto border-t border-rule pt-3">
          <SectionHead title="All four grading rules">
            {loops} simulated runs, {params.changes} AI attempts each
          </SectionHead>
          <table className="mt-3 w-full min-w-[44rem] border-b border-rule text-left text-[15px]">
            <thead className="text-sm text-ink-2">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Grading rule
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  Fake wins kept / run
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  Runs fooled at least once
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  Real upgrades kept
                </th>
                <th scope="col" className="py-2 pl-4 text-right font-medium">
                  Fake inflation (SD)
                </th>
              </tr>
            </thead>
            <tbody>
              {data.rules.map((r) => (
                <tr
                  key={r.id}
                  className={`border-t border-rule ${r.id === "reuse_gate" ? "font-bold text-pass" : ""}`}
                >
                  <th scope="row" className="py-2.5 pr-4 font-semibold">
                    {ruleName(r, params.alpha)}
                  </th>
                  <td className="px-4 py-2.5 text-right">{r.falseAcceptsPerLoop.toFixed(2)}</td>
                  <td className="px-4 py-2.5 text-right">{pct(r.loopsWithAnyFalseRate)}</td>
                  <td className="px-4 py-2.5 text-right">
                    {r.realGainsKeptRate !== null ? pct(r.realGainsKeptRate, 0) : "None in scenario"}
                  </td>
                  <td className="py-2.5 pl-4 text-right">{r.phantomGainStd.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

export function ReuseGateLab({ isActive = true }: { isActive?: boolean } = {}) {
  const [settings, setSettings] = useState<LabSettings>(DEFAULTS);
  const [ranWith, setRanWith] = useState<LabSettings | null>(null);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SimulationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runSimulation(next: LabSettings) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/arena/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seed: 42, cases: 48, ...next }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setData(json as SimulationResult);
      setRanWith(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void runSimulation(DEFAULTS);
  }, []);

  const set = <K extends keyof LabSettings>(key: K, value: LabSettings[K]) =>
    setSettings((s) => ({ ...s, [key]: value }));

  function applyPreset(patch: Partial<LabSettings>) {
    const next = { ...settings, ...patch };
    setSettings(next);
    void runSimulation(next);
  }

  const stale =
    ranWith !== null &&
    (Object.keys(settings) as Array<keyof LabSettings>).some((k) => settings[k] !== ranWith[k]);

  const Heading = isActive ? "h1" : "h2";

  return (
    <div className="space-y-5">
      <div>
        <Heading className="wide max-w-4xl text-3xl leading-[1.08] font-extrabold tracking-[-0.015em] sm:text-[2.6rem]">
          Why “higher score wins” gets fooled 29 times by pure luck.
        </Heading>
        <p className="mt-2 max-w-3xl text-base leading-relaxed text-ink-2">
          Watch two graders test the exact same 60 AI attempts live.{" "}
          <strong className="font-semibold text-stop">Normal grading</strong> keeps every lucky
          coin-flip until the score looks fake.{" "}
          <strong className="font-semibold text-pass">CheatProof</strong> budgets every secret check
          so lucky guesses stay at zero.
        </p>
      </div>

      {/* 1-Line Plain-English Takeaway Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-stop/35 bg-plate px-4 py-3 text-sm">
        <p className="font-medium text-ink">
          <span className="mr-2 inline-block rounded-[2px] bg-stop/15 px-2 py-0.5 font-mono text-xs font-bold text-stop uppercase">
            Key Takeaway
          </span>
          Even when <strong>0% of patches are real improvements</strong>, Normal Grading gets fooled{" "}
          <strong className="text-stop">~29 times</strong> by pure coin-flip luck while CheatProof
          stays at <strong className="text-pass">0</strong>.
        </p>
      </div>

      {/* 1-Click Preset Pills */}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Simulation presets">
        <span className="mr-1 text-xs font-bold tracking-wide text-ink-2 uppercase">
          Quick presets:
        </span>
        <button
          type="button"
          aria-pressed={settings.shareReal === 0 && settings.alpha === 0.05}
          onClick={() => applyPreset({ shareReal: 0, alpha: 0.05 })}
          className="min-h-10 rounded-[3px] border border-rule bg-plate px-3.5 py-1.5 text-sm font-semibold transition-colors hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-plate"
        >
          0% Real (Pure Noise)
        </button>
        <button
          type="button"
          aria-pressed={settings.shareReal === 0.1 && settings.alpha === 0.05}
          onClick={() => applyPreset({ shareReal: 0.1, alpha: 0.05 })}
          className="min-h-10 rounded-[3px] border border-rule bg-plate px-3.5 py-1.5 text-sm font-semibold transition-colors hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-plate"
        >
          10% Real Upgrades
        </button>
        <button
          type="button"
          aria-pressed={settings.alpha === 0.01}
          onClick={() => applyPreset({ shareReal: 0, alpha: 0.01 })}
          className="min-h-10 rounded-[3px] border border-rule bg-plate px-3.5 py-1.5 text-sm font-semibold transition-colors hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-plate"
        >
          Strict α=0.01
        </button>
        <button
          type="button"
          aria-pressed={settings.shareReal === 0.2 && settings.alpha === 0.05}
          onClick={() => applyPreset({ shareReal: 0.2, alpha: 0.05 })}
          className="min-h-10 rounded-[3px] border border-rule bg-plate px-3.5 py-1.5 text-sm font-semibold transition-colors hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-plate"
        >
          20% Real Mixed
        </button>
      </div>

      {error && (
        <ErrorNote title="The simulation did not finish. Try fewer runs or attempts.">
          {error}
        </ErrorNote>
      )}

      {data ? (
        <div className={loading ? "opacity-55 transition-opacity" : "transition-opacity"}>
          <LiveRaceSimulation data={data} />
        </div>
      ) : (
        loading && <div aria-hidden className="h-[34rem] animate-pulse rounded-[6px] bg-scope/80" />
      )}

      {/* Optional Advanced Parameters tucked neatly below the live race */}
      <details className="group rounded-[4px] border border-rule bg-plate px-5 py-3.5">
        <summary className="flex items-center justify-between gap-3 text-sm font-bold">
          <span>
            Customize simulation parameters (risk {(settings.alpha * 100).toFixed(0)}%,{" "}
            {settings.changes} attempts, {settings.mode} secret pool)
          </span>
          <ChevronDown
            aria-hidden
            className="h-4 w-4 text-ink-2 transition-transform group-open:rotate-180"
          />
        </summary>
        <div className="mt-4 grid items-end gap-x-6 gap-y-4 border-t border-rule pt-4 md:grid-cols-2 xl:grid-cols-[1fr_1fr_auto_auto_auto]">
          <label className="block text-sm font-semibold">
            <span className="flex justify-between">
              Max false-win risk (α) <span>{(settings.alpha * 100).toFixed(0)}%</span>
            </span>
            <input
              type="range"
              min={0.01}
              max={0.15}
              step={0.01}
              value={settings.alpha}
              onChange={(e) => set("alpha", Number(e.target.value))}
              className="mt-1.5 block h-10 w-full accent-ink"
            />
          </label>
          <label className="block text-sm font-semibold">
            <span className="flex justify-between">
              AI attempts per run <span>{settings.changes}</span>
            </span>
            <input
              type="range"
              min={20}
              max={80}
              step={10}
              value={settings.changes}
              onChange={(e) => set("changes", Number(e.target.value))}
              className="mt-1.5 block h-10 w-full accent-ink"
            />
          </label>
          <Choice<GateMode>
            label="Secret exam style"
            value={settings.mode}
            options={[
              { value: "fresh", label: "Fresh tests", title: "New unseen puzzles for every check" },
              {
                value: "fixed",
                label: "Fixed pool",
                title: "One fixed secret pool reused across checks (REUSE spending schedule)",
              },
            ]}
            onChange={(v) => set("mode", v)}
          />
          <Choice
            label="Simulated runs"
            value={settings.campaigns}
            options={[
              { value: 45, label: "45 runs" },
              { value: 90, label: "90 runs" },
            ]}
            onChange={(v) => set("campaigns", v)}
          />
          <button
            type="button"
            onClick={() => void runSimulation(settings)}
            disabled={loading}
            className="btn btn-primary"
          >
            {loading ? "Simulating…" : "Re-run live race"}
          </button>
        </div>
        {stale && !loading && (
          <p className="mt-2 text-xs font-semibold text-hold">
            Settings changed — click Re-run live race to restart with your new numbers.
          </p>
        )}
      </details>
    </div>
  );
}
