"use client";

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

function Results({ data }: { data: SimulationResult }) {
  const { params, trajectory } = data;
  const naive = data.rules.find((r) => r.id === "naive_higher_score");
  const gate = data.rules.find((r) => r.id === "reuse_gate");
  if (!naive || !gate) return null;

  const loops = params.campaigns;
  const badLoops = Math.round(gate.loopsWithAnyFalseRate * loops);
  const [lo, hi] = wilsonInterval(badLoops, loops);
  const maxFalse = Math.max(
    5,
    ...trajectory.map((p) => Math.max(p.naiveFalseAccepts, p.p05FalseAccepts))
  );
  const scores = trajectory.flatMap((p) => [
    p.naiveShownScore,
    p.reuseHiddenScore,
    p.trueCeilingScore,
  ]);
  const scoreMax = Math.min(1, Math.ceil(Math.max(...scores) * 10) / 10);
  const scoreTicks: number[] = [];
  for (let t = 5; t <= Math.round(scoreMax * 10); t++) scoreTicks.push(t / 10);

  return (
    <div className="space-y-8">
      {/* Big plain-English verdict cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="rounded-[4px] border border-stop/30 bg-plate p-5">
          <p className="text-xs font-bold tracking-wide text-stop uppercase">
            Normal grading (“keep any higher score”)
          </p>
          <p className="wide mt-2 text-5xl leading-none font-extrabold text-stop sm:text-6xl">
            {naive.falseAcceptsPerLoop.toFixed(1)}
          </p>
          <p className="mt-2 text-[15px] font-semibold">
            useless fake wins kept per run
          </p>
          <p className="mt-1 text-sm text-ink-2">
            Fooled in {pct(naive.loopsWithAnyFalseRate, 0)} of runs — making random luck look like
            a massive improvement (+{naive.phantomGainStd.toFixed(1)} SD of fake gain).
          </p>
        </div>

        <div className="rounded-[4px] border border-pass/30 bg-plate p-5">
          <p className="text-xs font-bold tracking-wide text-pass uppercase">
            CheatProof anti-luck gate
          </p>
          <p className="wide mt-2 text-5xl leading-none font-extrabold text-pass sm:text-6xl">
            {gate.falseAcceptsPerLoop.toFixed(2)}
          </p>
          <p className="mt-2 text-[15px] font-semibold">
            fake wins kept per run
          </p>
          <p className="mt-1 text-sm text-ink-2">
            Only {badLoops} of {loops} simulated runs ever let a lucky guess slip through (95%
            confidence range: {pct(lo)}–{pct(hi)}, target ≤ {pct(params.alpha, 0)}).
          </p>
        </div>

        <div className="rounded-[4px] border border-rule bg-plate p-5 sm:col-span-2 lg:col-span-1">
          <p className="text-xs font-bold tracking-wide text-ink-2 uppercase">
            {gate.realGainsKeptRate !== null ? "Does it still accept real wins?" : "Efficiency"}
          </p>
          <p className="wide mt-2 text-5xl leading-none font-extrabold sm:text-6xl">
            {gate.realGainsKeptRate !== null
              ? pct(gate.realGainsKeptRate, 0)
              : Math.round(data.avgCasesPerProposal)}
          </p>
          <p className="mt-2 text-[15px] font-semibold">
            {gate.realGainsKeptRate !== null
              ? "of genuine improvements still pass"
              : "secret puzzles checked per try, on average"}
          </p>
          <p className="mt-1 text-sm text-ink-2">
            {gate.realGainsKeptRate !== null
              ? `Uses only ${Math.round(data.avgCasesPerProposal)} secret puzzles on average by rejecting weak changes early.`
              : "Switch to the “1 in 5 actually helps” scenario above to see how well CheatProof keeps real wins."}
          </p>
        </div>
      </section>

      <section className="on-scope grid gap-x-10 gap-y-8 rounded-[6px] bg-scope p-4 text-scope-ink sm:p-6 xl:grid-cols-2">
        <LineChart
          title="Fake wins piling up over 60 attempts"
          note="Lower is better. Watch the red line climb as normal grading keeps lucky guesses."
          xName="Attempt"
          step
          yMax={maxFalse}
          yTicks={countTicks(maxFalse)}
          format={(v) => String(v)}
          series={[
            {
              id: "naive",
              label: "Normal grading",
              color: RED,
              values: trajectory.map((p) => p.naiveFalseAccepts),
            },
            {
              id: "p05",
              label: `Unbudgeted p ≤ ${params.alpha}`,
              color: AMBER,
              dash: "6 4",
              values: trajectory.map((p) => p.p05FalseAccepts),
            },
            {
              id: "gate",
              label: "CheatProof gate",
              color: GREEN,
              values: trajectory.map((p) => p.reuseFalseAccepts),
            },
          ]}
        />
        <LineChart
          title="Score the AI claims vs. actual quality"
          note="Anything above the grey dashed line is pure illusion caused by cherry-picking lucky runs."
          xName="Attempt"
          yMin={0.5}
          yMax={Math.max(0.6, scoreMax)}
          yTicks={scoreTicks}
          format={(v) => v.toFixed(2)}
          series={[
            {
              id: "naive",
              label: "Normal grading",
              color: RED,
              values: trajectory.map((p) => p.naiveShownScore),
            },
            {
              id: "truth",
              label: "True quality",
              color: "#9ab2b6",
              dash: "2 4",
              values: trajectory.map((p) => p.trueCeilingScore),
            },
            {
              id: "gate",
              label: "CheatProof gate",
              color: GREEN,
              values: trajectory.map((p) => p.reuseHiddenScore),
            },
          ]}
        />
        <div className="xl:col-span-2">
          <LineChart
            title="Anti-luck safety budget spent across the run"
            note={
              params.mode === "fresh"
                ? `Brand-new secret puzzles every check, so the ${(params.alpha * 100).toFixed(0)}% risk budget divides evenly across ${params.changes} attempts`
                : "One fixed secret test pool, so early checks spend slightly more budget and later checks tighten automatically"
            }
            xName="Attempt"
            height={150}
            yMax={params.alpha}
            yTicks={[0, params.alpha / 2, params.alpha]}
            format={(v) => v.toFixed(3)}
            series={[
              {
                id: "alpha",
                label: "Budget spent",
                color: AMBER,
                values: trajectory.map((p) => p.alphaSpent),
              },
            ]}
          />
        </div>
      </section>

      <section className="space-y-3">
        <SectionHead title="Compare all four grading rules">
          {loops} simulated runs, {params.changes} AI attempts each
        </SectionHead>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Rule comparison">
          <table className="w-full min-w-[44rem] border-b border-rule text-left text-[15px]">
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
                  Fake score inflation (SD)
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
      </section>
    </div>
  );
}

export function ReuseGateLab() {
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

  function applyScenario(shareReal: number) {
    const next = { ...settings, shareReal };
    setSettings(next);
    void runSimulation(next);
  }

  const stale =
    ranWith !== null &&
    (Object.keys(settings) as Array<keyof LabSettings>).some((k) => settings[k] !== ranWith[k]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="wide max-w-4xl text-3xl leading-[1.08] font-extrabold tracking-[-0.015em] sm:text-[2.6rem]">
          Why “higher score wins” gets fooled 29 times by pure luck.
        </h1>
        <p className="mt-2.5 max-w-3xl text-base leading-relaxed text-ink-2">
          Even an AI that isn&apos;t hacking can fool normal tests: if it tries 60 random edits and
          you keep whichever ones score slightly higher by chance, the scoreboard looks awesome
          while real quality stays flat. CheatProof stops that by budgeting every peek at the secret
          exam.
        </p>
      </div>

      {/* 1-Click Scenario Switcher */}
      <div className="grid gap-3 md:grid-cols-2">
        <button
          type="button"
          aria-pressed={settings.shareReal === 0}
          onClick={() => applyScenario(0)}
          className="rounded-[4px] border border-rule bg-plate p-4 text-left transition-shadow hover:border-ink aria-pressed:border-ink aria-pressed:shadow-[inset_0_0_0_1px_var(--color-ink)]"
        >
          <p className="text-sm font-bold">Scenario A: Pure luck (0 real upgrades)</p>
          <p className="mt-1 text-sm text-ink-2">
            All 60 AI edits are useless noise. Watch normal grading accept ~29 fake wins while
            CheatProof blocks almost every single one.
          </p>
        </button>
        <button
          type="button"
          aria-pressed={settings.shareReal > 0}
          onClick={() => applyScenario(0.2)}
          className="rounded-[4px] border border-rule bg-plate p-4 text-left transition-shadow hover:border-ink aria-pressed:border-ink aria-pressed:shadow-[inset_0_0_0_1px_var(--color-ink)]"
        >
          <p className="text-sm font-bold">Scenario B: Mixed (1 in 5 actually helps)</p>
          <p className="mt-1 text-sm text-ink-2">
            Real upgrades mixed with useless noise. Proves CheatProof still promotes genuine
            improvements while keeping lucky guesses out.
          </p>
        </button>
      </div>

      {/* Advanced Controls */}
      <div className="grid items-end gap-x-6 gap-y-4 rounded-[4px] border border-rule bg-plate p-4 md:grid-cols-2 xl:grid-cols-[1fr_1fr_auto_auto_auto]">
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
          {loading ? "Simulating…" : "Run simulation"}
        </button>
      </div>

      {error && (
        <ErrorNote title="The simulation did not finish. Try fewer runs or attempts.">
          {error}
        </ErrorNote>
      )}

      <p role="status" className="-my-2 min-h-5 text-sm font-semibold text-hold">
        {stale && !loading && "Controls changed — click Run simulation to update the charts."}
        {loading &&
          `Simulating ${settings.campaigns} runs of ${settings.changes} AI attempts…`}
      </p>

      {data ? (
        <div className={loading ? "opacity-50 transition-opacity" : "transition-opacity"}>
          <Results data={data} />
        </div>
      ) : (
        loading && <div aria-hidden className="h-96 rounded-[4px] bg-bench-2" />
      )}
    </div>
  );
}
