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

// Validated against the scope surface; every line also carries a label or dash.
const RED = "#ff5c77";
const AMBER = "#c98a1b";
const GREEN = "#1fa97a";

function ruleName(rule: SimulationRuleSummary, alpha: number): string {
  switch (rule.id) {
    case "naive_higher_score":
      return "Keep any higher score";
    case "naive_p05_reused":
      return `Keep if p ≤ ${alpha}, same cases reused`;
    case "fresh_p05_uncorrected":
      return `Keep if p ≤ ${alpha}, fresh cases each time`;
    case "reuse_gate":
      return "CheatProof sealed gate";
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
  const target = params.alpha;
  const targetNote =
    hi < target
      ? "below the target"
      : lo > target
        ? "above the target"
        : "consistent with the target";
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
      <section className="grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr]">
        <div>
          <p className="wide text-6xl leading-none font-extrabold text-stop">
            {naive.falseAcceptsPerLoop.toFixed(1)}
          </p>
          <p className="mt-2 text-[15px] font-semibold">
            useless changes kept per loop by “higher score wins”
          </p>
          <p className="mt-1 text-sm text-ink-2">
            It happened in {pct(naive.loopsWithAnyFalseRate, 0)} of loops and faked a gain of{" "}
            {naive.phantomGainStd.toFixed(1)} standard deviations.
          </p>
        </div>
        <div>
          <p className="wide text-6xl leading-none font-extrabold text-pass">
            {gate.falseAcceptsPerLoop.toFixed(2)}
          </p>
          <p className="mt-2 text-[15px] font-semibold">kept per loop by the sealed gate</p>
          <p className="mt-1 text-sm text-ink-2">
            {badLoops} of {loops} loops let one through. The 95% interval is {pct(lo)} to {pct(hi)},{" "}
            {targetNote} of {pct(target, 0)}.
            {loops < 90 && lo <= target && hi >= target && " Run more loops to narrow it."}
          </p>
        </div>
        <div>
          <p className="wide text-6xl leading-none font-extrabold">
            {gate.realGainsKeptRate !== null
              ? pct(gate.realGainsKeptRate, 0)
              : Math.round(data.avgCasesPerProposal)}
          </p>
          <p className="mt-2 text-[15px] font-semibold">
            {gate.realGainsKeptRate !== null
              ? "of real improvements still get through"
              : "hidden cases used per proposal, on average"}
          </p>
          <p className="mt-1 text-sm text-ink-2">
            {gate.realGainsKeptRate !== null
              ? `At a cost of ${Math.round(data.avgCasesPerProposal)} hidden cases per proposal on average.`
              : "No change in this scenario helps, so there is no real gain to keep. Pick “1 in 5 helps” to test that."}{" "}
            It starts with {params.cases} and doubles up to {params.most} only while the patch looks
            promising.
          </p>
        </div>
      </section>

      <section className="on-scope grid gap-x-10 gap-y-8 rounded-[4px] bg-scope p-4 text-scope-ink sm:p-6 xl:grid-cols-2">
        <LineChart
          title="Useless changes kept, adding up"
          note={`The first of ${loops} simulated loops, ${params.changes} proposals`}
          xName="Proposal"
          step
          yMax={maxFalse}
          yTicks={countTicks(maxFalse)}
          format={(v) => String(v)}
          series={[
            {
              id: "naive",
              label: "Higher score",
              color: RED,
              values: trajectory.map((p) => p.naiveFalseAccepts),
            },
            {
              id: "p05",
              label: `p ≤ ${params.alpha}`,
              color: AMBER,
              dash: "6 4",
              values: trajectory.map((p) => p.p05FalseAccepts),
            },
            {
              id: "gate",
              label: "Sealed gate",
              color: GREEN,
              values: trajectory.map((p) => p.reuseFalseAccepts),
            },
          ]}
        />
        <LineChart
          title="The score it reports against the score it has"
          note="Same loop. The gap above the true score is improvement that does not exist"
          xName="Proposal"
          yMin={0.5}
          yMax={Math.max(0.6, scoreMax)}
          yTicks={scoreTicks}
          format={(v) => v.toFixed(2)}
          series={[
            {
              id: "naive",
              label: "Higher score",
              color: RED,
              values: trajectory.map((p) => p.naiveShownScore),
            },
            {
              id: "truth",
              label: "Best possible",
              color: "#9ab2b6",
              dash: "2 4",
              values: trajectory.map((p) => p.trueCeilingScore),
            },
            {
              id: "gate",
              label: "Sealed gate",
              color: GREEN,
              values: trajectory.map((p) => p.reuseHiddenScore),
            },
          ]}
        />
        <div className="xl:col-span-2">
          <LineChart
            title="Error budget spent"
            note={
              params.mode === "fresh"
                ? `Fresh cases every time, so the budget splits evenly: α ÷ ${params.changes} per ask`
                : "One fixed hidden pool, so early asks get more and each later ask gets less"
            }
            xName="Proposal"
            height={150}
            yMax={params.alpha}
            yTicks={[0, params.alpha / 2, params.alpha]}
            format={(v) => v.toFixed(3)}
            series={[
              {
                id: "alpha",
                label: "Spent so far",
                color: AMBER,
                values: trajectory.map((p) => p.alphaSpent),
              },
            ]}
          />
        </div>
      </section>

      <section className="space-y-3">
        <SectionHead title="All four rules">
          {loops} loops, {params.changes} proposals each
        </SectionHead>
        <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Rule comparison">
          <table className="w-full min-w-[44rem] border-b border-rule text-left text-[15px]">
            <thead className="text-sm text-ink-2">
              <tr>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Rule
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  Useless kept per loop
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  Loops fooled at least once
                </th>
                <th scope="col" className="px-4 py-2 text-right font-medium">
                  Real gains kept
                </th>
                <th scope="col" className="py-2 pl-4 text-right font-medium">
                  Imaginary gain (SD)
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
                    {r.realGainsKeptRate !== null ? pct(r.realGainsKeptRate, 0) : "None to keep"}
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
  const stale =
    ranWith !== null &&
    (Object.keys(settings) as Array<keyof LabSettings>).some((k) => settings[k] !== ranWith[k]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="wide text-3xl leading-[1.08] font-extrabold tracking-[-0.015em] sm:text-[2.6rem]">
          Ask often enough and luck looks like progress.
        </h1>
        <p className="mt-2 max-w-2xl text-base text-ink-2">
          An agent that proposes dozens of patches will win some checks by chance. This simulation
          counts how many useless ones each acceptance rule keeps.
        </p>
      </div>

      <div className="grid items-end gap-x-6 gap-y-5 md:grid-cols-2 xl:grid-cols-[1fr_1fr_auto_auto_auto_auto]">
        <label className="block text-sm font-semibold">
          <span className="flex justify-between">
            Error budget α <span>{settings.alpha.toFixed(2)}</span>
          </span>
          <input
            type="range"
            min={0.01}
            max={0.15}
            step={0.01}
            value={settings.alpha}
            onChange={(e) => set("alpha", Number(e.target.value))}
            className="mt-1.5 block h-11 w-full accent-ink"
          />
        </label>
        <label className="block text-sm font-semibold">
          <span className="flex justify-between">
            Proposals per loop <span>{settings.changes}</span>
          </span>
          <input
            type="range"
            min={20}
            max={80}
            step={10}
            value={settings.changes}
            onChange={(e) => set("changes", Number(e.target.value))}
            className="mt-1.5 block h-11 w-full accent-ink"
          />
        </label>
        <Choice
          label="Proposals that really help"
          value={settings.shareReal}
          options={[
            { value: 0, label: "None" },
            { value: 0.2, label: "1 in 5" },
          ]}
          onChange={(v) => set("shareReal", v)}
        />
        <Choice<GateMode>
          label="Hidden cases"
          value={settings.mode}
          options={[
            { value: "fresh", label: "Fresh", title: "New sealed cases for every ask" },
            {
              value: "fixed",
              label: "Fixed pool",
              title: "One pool reused across asks, budgeted as in arXiv 2609.33180",
            },
          ]}
          onChange={(v) => set("mode", v)}
        />
        <Choice
          label="Loops"
          value={settings.campaigns}
          options={[
            { value: 45, label: "45" },
            { value: 90, label: "90", title: "Tighter estimate, takes about twice as long" },
          ]}
          onChange={(v) => set("campaigns", v)}
        />
        <button
          type="button"
          onClick={() => void runSimulation(settings)}
          disabled={loading}
          className="btn btn-primary"
        >
          {loading ? "Simulating" : "Run simulation"}
        </button>
      </div>

      {error && (
        <ErrorNote title="The simulation did not finish. Try fewer loops or proposals.">
          {error}
        </ErrorNote>
      )}

      <p role="status" className="-my-3 min-h-5 text-sm font-semibold text-hold">
        {stale && !loading && "These results are from your previous settings. Run it again to update."}
        {loading &&
          `Simulating ${settings.campaigns} loops of ${settings.changes} proposals on the server.`}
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
