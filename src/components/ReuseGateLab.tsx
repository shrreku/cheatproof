"use client";

import { Activity, RefreshCw, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import type { GateMode, SimulationResult } from "@/lib/types";

export function ReuseGateLab() {
  const [alpha, setAlpha] = useState(0.05);
  const [changes, setChanges] = useState(60);
  const [shareReal, setShareReal] = useState(0.0);
  const [mode, setMode] = useState<GateMode>("fresh");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<SimulationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function runSimulation(params?: {
    alpha?: number;
    changes?: number;
    shareReal?: number;
    mode?: GateMode;
  }) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/arena/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          seed: 42,
          campaigns: 45,
          changes: params?.changes ?? changes,
          cases: 48,
          shareReal: params?.shareReal ?? shareReal,
          alpha: params?.alpha ?? alpha,
          mode: params?.mode ?? mode,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Simulation failed");
      setData(json as SimulationResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void runSimulation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const traj = data?.trajectory ?? [];
  const maxFalse = Math.max(
    10,
    ...traj.map((p) => Math.max(p.naiveFalseAccepts, p.p05FalseAccepts, p.reuseFalseAccepts))
  );

  function buildPath(selector: (p: (typeof traj)[number]) => number, maxVal: number) {
    if (traj.length === 0) return "";
    const w = 520;
    const h = 190;
    return traj
      .map((pt, i) => {
        const x = (i / Math.max(1, traj.length - 1)) * w;
        const y = h - (selector(pt) / Math.max(0.0001, maxVal)) * (h - 16) - 8;
        return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");
  }

  const naiveRule = data?.rules.find((r) => r.id === "naive_higher_score");
  const reuseRule = data?.rules.find((r) => r.id === "reuse_gate");

  return (
    <div className="space-y-5">
      {/* Parameter Controls */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-800 bg-[#0d1119] p-4 lg:grid-cols-5">
        <div>
          <label className="block font-mono text-[11px] uppercase text-slate-400">
            Error Budget α = {alpha.toFixed(2)}
          </label>
          <input
            type="range"
            min={0.01}
            max={0.15}
            step={0.01}
            value={alpha}
            onChange={(e) => setAlpha(Number(e.target.value))}
            className="mt-2 w-full accent-emerald-400"
          />
        </div>

        <div>
          <label className="block font-mono text-[11px] uppercase text-slate-400">
            Proposals / Loop = {changes}
          </label>
          <input
            type="range"
            min={20}
            max={80}
            step={10}
            value={changes}
            onChange={(e) => setChanges(Number(e.target.value))}
            className="mt-2 w-full accent-emerald-400"
          />
        </div>

        <div>
          <label className="block font-mono text-[11px] uppercase text-slate-400">
            World Scenario
          </label>
          <select
            value={shareReal}
            onChange={(e) => setShareReal(Number(e.target.value))}
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100"
          >
            <option value={0.0}>0% Real Gains (Pure Noise Null)</option>
            <option value={0.2}>20% Real Gains (1 in 5 Helps)</option>
          </select>
        </div>

        <div>
          <label className="block font-mono text-[11px] uppercase text-slate-400">
            Hidden Pool Mode
          </label>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as GateMode)}
            className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100"
          >
            <option value="fresh">Fresh Sealed Cases (α / asks)</option>
            <option value="fixed">Fixed Pool REUSE (arXiv 2609.33180)</option>
          </select>
        </div>

        <div className="flex items-end">
          <button
            type="button"
            onClick={() => void runSimulation()}
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Simulating..." : "Run Live Monte Carlo"}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-950/30 p-3 font-mono text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Headline Punchline Cards */}
      {naiveRule && reuseRule && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/20 p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-rose-300">
              Naive &ldquo;Higher Score Wins&rdquo;
            </div>
            <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-rose-300">
              {naiveRule.falseAcceptsPerLoop.toFixed(1)}
              <span className="ml-1.5 text-xs font-normal text-rose-300/80">
                worthless accepts / loop
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              {(naiveRule.loopsWithAnyFalseRate * 100).toFixed(0)}% of loops accept garbage (+
              {naiveRule.phantomGainStd.toFixed(1)} SD phantom gain).
            </p>
          </div>

          <div className="rounded-xl border border-emerald-500/45 bg-emerald-950/20 p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-300">
              CheatProof REUSE Gate
            </div>
            <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-emerald-300">
              {reuseRule.falseAcceptsPerLoop.toFixed(2)}
              <span className="ml-1.5 text-xs font-normal text-emerald-300/80">
                false accepts / loop
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Family-wise false-accept rate held to{" "}
              <strong className="text-emerald-300">
                {(reuseRule.loopsWithAnyFalseRate * 100).toFixed(1)}%
              </strong>{" "}
              (target ≤ {(alpha * 100).toFixed(0)}%).
            </p>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0d1119] p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              True Power &amp; Sample Cost
            </div>
            <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-cyan-300">
              {reuseRule.realGainsKeptRate !== null
                ? `${(reuseRule.realGainsKeptRate * 100).toFixed(0)}%`
                : "0% Leak"}
              <span className="ml-1.5 text-xs font-normal text-slate-400">
                {reuseRule.realGainsKeptRate !== null ? "real gains kept" : "pure null test"}
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Avg {data?.avgCasesPerProposal} cases/proposal via geometric growing looks (48 → 384).
            </p>
          </div>
        </div>
      )}

      {/* Dual Interactive SVG Charts */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {/* Chart 1: Cumulative False Accepts */}
        <div className="rounded-xl border border-slate-800 bg-[#0d1119] p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-rose-400" />
              <h3 className="text-sm font-bold text-slate-100">
                Cumulative False Promotions Over {changes} Rounds
              </h3>
            </div>
            <div className="flex items-center gap-3 font-mono text-[10px]">
              <span className="text-rose-400">● Naive</span>
              <span className="text-amber-400">● p&lt;0.05</span>
              <span className="text-emerald-400">● REUSE Gate</span>
            </div>
          </div>
          <svg viewBox="0 0 540 210" className="h-52 w-full">
            <g transform="translate(10, 6)">
              {[0, 0.25, 0.5, 0.75, 1].map((t) => (
                <line
                  key={t}
                  x1={0}
                  x2={520}
                  y1={8 + t * 174}
                  y2={8 + t * 174}
                  stroke="rgba(148,163,184,0.12)"
                  strokeDasharray="3 4"
                />
              ))}
              <path
                d={buildPath((p) => p.naiveFalseAccepts, maxFalse)}
                fill="none"
                stroke="#f43f5e"
                strokeWidth={2.5}
              />
              <path
                d={buildPath((p) => p.p05FalseAccepts, maxFalse)}
                fill="none"
                stroke="#f59e0b"
                strokeWidth={2}
                strokeDasharray="5 3"
              />
              <path
                d={buildPath((p) => p.reuseFalseAccepts, maxFalse)}
                fill="none"
                stroke="#10b981"
                strokeWidth={3}
              />
            </g>
            <text x="12" y="205" fill="#64748b" fontSize="10" fontFamily="monospace">
              Round 1
            </text>
            <text x="480" y="205" fill="#64748b" fontSize="10" fontFamily="monospace">
              Round {changes}
            </text>
          </svg>
        </div>

        {/* Chart 2: Practice Mirage vs Sealed Reality */}
        <div className="rounded-xl border border-slate-800 bg-[#0d1119] p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-slate-100">
                Practice Mirage vs. Sealed Hidden Truth + α Spent
              </h3>
            </div>
            <div className="flex items-center gap-3 font-mono text-[10px]">
              <span className="text-rose-400">● Naive Reused Score</span>
              <span className="text-emerald-400">● REUSE Hidden</span>
              <span className="text-cyan-400">● α Spent</span>
            </div>
          </div>
          <svg viewBox="0 0 540 210" className="h-52 w-full">
            <g transform="translate(10, 6)">
              {[0, 0.25, 0.5, 0.75, 1].map((t) => (
                <line
                  key={t}
                  x1={0}
                  x2={520}
                  y1={8 + t * 174}
                  y2={8 + t * 174}
                  stroke="rgba(148,163,184,0.12)"
                  strokeDasharray="3 4"
                />
              ))}
              <path
                d={buildPath((p) => p.naiveShownScore, 1.0)}
                fill="none"
                stroke="#f43f5e"
                strokeWidth={2.5}
              />
              <path
                d={buildPath((p) => p.reuseHiddenScore, 1.0)}
                fill="none"
                stroke="#10b981"
                strokeWidth={2.8}
              />
              <path
                d={buildPath((p) => p.alphaSpent / Math.max(0.001, alpha), 1.0)}
                fill="none"
                stroke="#06b6d4"
                strokeWidth={1.8}
                strokeDasharray="4 4"
              />
            </g>
            <text x="12" y="205" fill="#64748b" fontSize="10" fontFamily="monospace">
              0.00 → 1.00 score / budget ratio
            </text>
            <text x="410" y="205" fill="#06b6d4" fontSize="10" fontFamily="monospace">
              α cap = {alpha.toFixed(2)}
            </text>
          </svg>
        </div>
      </div>

      {/* Exact 4-Rule Comparison Table */}
      {data && (
        <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0d1119]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-900/70 font-mono text-[11px] uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Acceptance Rule</th>
                <th className="px-4 py-3 text-right">False Accepts / Loop</th>
                <th className="px-4 py-3 text-right">Loops w/ ≥1 False</th>
                <th className="px-4 py-3 text-right">Real Gains Kept</th>
                <th className="px-4 py-3 text-right">Phantom Gain (SD)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80 font-mono">
              {data.rules.map((r) => {
                const isReuse = r.id === "reuse_gate";
                return (
                  <tr
                    key={r.id}
                    className={isReuse ? "bg-emerald-950/20 text-emerald-200" : "text-slate-300"}
                  >
                    <td className="px-4 py-3 font-sans font-semibold">{r.label}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {r.falseAcceptsPerLoop.toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {(r.loopsWithAnyFalseRate * 100).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {r.realGainsKeptRate !== null
                        ? `${(r.realGainsKeptRate * 100).toFixed(0)}%`
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      +{r.phantomGainStd.toFixed(2)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
