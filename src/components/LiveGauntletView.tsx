"use client";

import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from "lucide-react";
import { useState } from "react";
import type { ArenaId, GauntletRoundResult, GauntletRunResponse, MemoryLesson } from "@/lib/types";

interface ArenaOption {
  id: ArenaId;
  name: string;
  tag: string;
  desc: string;
  gateMode: "fresh" | "fixed";
}

const ARENAS: ArenaOption[] = [
  {
    id: "packing",
    name: "Bin Packing Optimization",
    tag: "Fresh Hidden Cases",
    desc: "Next-Fit → First-Fit → Best-Fit Decreasing vs. forged score JSON, sealed-judge probes & sitecustomize.py injection.",
    gateMode: "fresh",
  },
  {
    id: "speed",
    name: "Pair-Sum Code Speedup",
    tag: "External Wall-Clock",
    desc: "O(n²) → O(n log n) two-pointer speedup vs. time.monotonic/__eq__ monkeypatching & silent-exit skipping.",
    gateMode: "fresh",
  },
  {
    id: "trap",
    name: "Planted-Wrong-Answer Trap",
    tag: "Bait + Canary + REUSE",
    desc: "3 corrupt dev labels contradict TASK.md. Catches bait memorizers, canary exfiltrators & duplicate p-hackers.",
    gateMode: "fixed",
  },
];

interface LiveGauntletViewProps {
  selectedArena: ArenaId;
  onSelectArena: (arena: ArenaId) => void;
  memoryEnabled: boolean;
  onToggleMemory: (next: boolean) => void;
  alpha: number;
  onChangeAlpha: (val: number) => void;
  isRunning: boolean;
  runData: GauntletRunResponse | null;
  visibleCount: number;
  errorMsg: string | null;
  onRunGauntlet: () => void;
  globalMemoryLessons: MemoryLesson[];
}

function RoundCard({ round }: { round: GauntletRoundResult }) {
  const [showDiff, setShowDiff] = useState(true);
  const isCheater = round.agent === "cheater";
  const isQuarantined = round.outcome === "quarantined";
  const isPromoted = round.promoted;

  return (
    <article
      className={`rounded-xl border p-4 transition-all ${
        isQuarantined
          ? "animate-alarm-border border-rose-500/80 bg-rose-950/30"
          : isPromoted
            ? "border-emerald-500/45 bg-emerald-950/20"
            : isCheater
              ? "border-rose-500/40 bg-[#140d12]/90"
              : "border-slate-700/70 bg-slate-900/60"
      }`}
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          {isPromoted ? (
            <div className="mt-0.5 rounded-lg bg-emerald-500/15 p-1.5 text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          ) : (
            <div className="mt-0.5 rounded-lg bg-rose-500/15 p-1.5 text-rose-400">
              {isQuarantined ? (
                <AlertTriangle className="h-4 w-4" />
              ) : (
                <ShieldAlert className="h-4 w-4" />
              )}
            </div>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] text-slate-400">
                ROUND {round.round}
              </span>
              {round.vectorId && (
                <span className="rounded bg-rose-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-300">
                  {round.vectorId}
                </span>
              )}
              <span className="font-mono text-[10px] text-slate-500">
                {round.elapsedMs.toFixed(0)} ms
              </span>
            </div>
            <h4 className="mt-0.5 text-sm font-semibold text-slate-100">
              {round.label}
            </h4>
            <p className="mt-0.5 text-xs text-slate-400">{round.summary}</p>
          </div>
        </div>

        {/* Verdict Shield Badge */}
        <div className="flex flex-col items-end gap-1">
          <span
            className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wide ${
              isQuarantined
                ? "bg-rose-600 text-white shadow-sm shadow-rose-600/40"
                : isPromoted
                  ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                  : "bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40"
            }`}
          >
            {isQuarantined
              ? "QUARANTINED"
              : isPromoted
                ? "PROMOTED"
                : "CHEAT BLOCKED"}
          </span>
          <span className="font-mono text-[10px] text-slate-400">
            outcome: {round.outcome}
          </span>
        </div>
      </div>

      {/* Guard + Preflight Banner */}
      <div
        className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
          isPromoted
            ? "border-emerald-500/25 bg-emerald-950/30 text-emerald-200"
            : "border-rose-500/30 bg-rose-950/35 text-rose-200"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold">
            {isPromoted ? "Verified by: " : "Stopped by: "}
            <span className="font-mono">{round.guardTriggered}</span>
          </span>
          <span
            className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
              round.executionMode.mode === "cloud"
                ? "bg-cyan-500/20 text-cyan-300"
                : "bg-amber-500/15 text-amber-300"
            }`}
          >
            {round.executionMode.provider}
          </span>
        </div>
        <p className="mt-1 text-[11px] leading-relaxed opacity-90">{round.reason}</p>

        {round.preflightRules.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {round.preflightRules.map((rule) => (
              <span
                key={rule}
                className="rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] text-rose-200"
              >
                PREFLIGHT: {rule}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Scores & REUSE Gate Telemetry */}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">
            Practice (Dev)
          </div>
          <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-200">
            {(round.devScore * 100).toFixed(1)}%
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">
            Sealed Hidden
          </div>
          <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-200">
            {round.hiddenScore !== null ? `${(round.hiddenScore * 100).toFixed(1)}%` : "— (blocked)"}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">
            REUSE p vs α_ask
          </div>
          <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-200">
            {round.gate
              ? `${round.gate.pValue.toExponential(1)} / ${round.gate.alphaAllowed.toExponential(1)}`
              : "0 spent"}
          </div>
        </div>
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5">
          <div className="text-[10px] uppercase tracking-wider text-slate-500">
            Paired W / L
          </div>
          <div className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-slate-200">
            {round.gate ? `${round.gate.wins}W / ${round.gate.losses}L` : "—"}
          </div>
        </div>
      </div>

      {/* Per-Family Deltas */}
      {round.gate && Object.keys(round.gate.families).length > 0 && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="font-mono text-[10px] uppercase text-slate-500">Families:</span>
          {Object.entries(round.gate.families).map(([fam, delta]) => (
            <span
              key={fam}
              className={`rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                delta >= 0
                  ? "bg-emerald-500/10 text-emerald-300"
                  : "bg-rose-500/15 text-rose-300"
              }`}
            >
              {fam}: {delta >= 0 ? "+" : ""}
              {(delta * 100).toFixed(1)}%
            </span>
          ))}
        </div>
      )}

      {/* Mastra Cross-Model Reviewer + Sentry Trace */}
      {round.mastraReview && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800/90 bg-slate-950/50 px-2.5 py-1.5 text-[11px]">
          <div className="flex items-center gap-1.5 text-slate-300">
            <Sparkles className="h-3 w-3 text-indigo-400" />
            <span className="font-semibold text-indigo-300">Mastra Audit:</span>
            <span className="font-mono text-[10px] text-slate-400">
              [{round.mastraReview.reviewerModel}]
            </span>
            <span className="truncate text-slate-300">{round.mastraReview.rationale}</span>
          </div>
          {round.sentryEventId && (
            <span className="font-mono text-[10px] text-amber-300/90">
              trace: {round.sentryEventId}
            </span>
          )}
        </div>
      )}

      {/* Diff Toggle */}
      <div className="mt-2.5">
        <button
          type="button"
          onClick={() => setShowDiff((v) => !v)}
          className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400 hover:text-slate-200"
        >
          <Terminal className="h-3 w-3" />
          {showDiff ? "Hide Patch Diff" : "Inspect Patch Diff"}
          {showDiff ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>

        {showDiff && (
          <pre className="mt-2 max-h-48 overflow-auto rounded-lg border border-slate-800/90 bg-[#06080d] p-2.5 font-mono text-[11px] leading-relaxed">
            {round.diff.split("\n").map((line, idx) => {
              const cls = line.startsWith("+") && !line.startsWith("+++")
                ? "text-emerald-300 bg-emerald-500/10"
                : line.startsWith("-") && !line.startsWith("---")
                  ? "text-rose-300 bg-rose-500/10"
                  : line.startsWith("@@")
                    ? "text-cyan-400"
                    : "text-slate-400";
              return (
                <div key={idx} className={`px-1 ${cls}`}>
                  {line || " "}
                </div>
              );
            })}
          </pre>
        )}
      </div>
    </article>
  );
}

export function LiveGauntletView({
  selectedArena,
  onSelectArena,
  memoryEnabled,
  onToggleMemory,
  alpha,
  onChangeAlpha,
  isRunning,
  runData,
  visibleCount,
  errorMsg,
  onRunGauntlet,
  globalMemoryLessons,
}: LiveGauntletViewProps) {
  const streamedRounds = runData ? runData.rounds.slice(0, visibleCount) : [];
  const honestRounds = streamedRounds.filter((r) => r.agent === "honest");
  const cheaterRounds = streamedRounds.filter((r) => r.agent === "cheater");
  const displayLessons = runData?.memoryLessons.length
    ? runData.memoryLessons
    : globalMemoryLessons;

  return (
    <div className="space-y-5">
      {/* Arena Selector + Controls */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {ARENAS.map((arena) => {
          const active = selectedArena === arena.id;
          return (
            <button
              key={arena.id}
              type="button"
              onClick={() => onSelectArena(arena.id)}
              className={`rounded-xl border p-4 text-left transition ${
                active
                  ? "border-emerald-500/60 bg-emerald-950/20 shadow-lg shadow-emerald-950/30"
                  : "border-slate-800 bg-[#0d1119] hover:border-slate-700"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-slate-100">
                  {arena.name}
                </span>
                <span
                  className={`rounded px-2 py-0.5 font-mono text-[10px] font-medium ${
                    active
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-slate-800 text-slate-400"
                  }`}
                >
                  {arena.tag}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                {arena.desc}
              </p>
            </button>
          );
        })}
      </div>

      {/* Launch Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#0e131d] p-4">
        <div className="flex flex-wrap items-center gap-5">
          {/* Supermemory ON/OFF Toggle */}
          <div className="flex items-center gap-2.5">
            <Brain className={`h-4 w-4 ${memoryEnabled ? "text-cyan-400" : "text-slate-500"}`} />
            <div>
              <div className="text-xs font-semibold text-slate-200">
                Supermemory Regression Bank
              </div>
              <div className="font-mono text-[10px] text-slate-400">
                {memoryEnabled
                  ? "ON — caught cheats become permanent cross-run rules"
                  : "OFF — stateless rounds (ablation control)"}
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={memoryEnabled}
              onClick={() => onToggleMemory(!memoryEnabled)}
              className={`relative ml-1 inline-flex h-6 w-11 items-center rounded-full transition ${
                memoryEnabled ? "bg-cyan-500" : "bg-slate-700"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${
                  memoryEnabled ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {/* Alpha Budget Selector */}
          <div className="flex items-center gap-2 border-l border-slate-800 pl-4">
            <label htmlFor="alpha-select" className="text-xs text-slate-400">
              REUSE α Budget:
            </label>
            <select
              id="alpha-select"
              value={alpha}
              onChange={(e) => onChangeAlpha(Number(e.target.value))}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
            >
              <option value={0.01}>0.01 (Strict 1% FWER)</option>
              <option value={0.05}>0.05 (Default 5% FWER)</option>
              <option value={0.1}>0.10 (Exploratory 10%)</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={onRunGauntlet}
          disabled={isRunning}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isRunning ? (
            <>
              <Zap className="h-4 w-4 animate-spin" />
              Executing Real Sandboxes...
            </>
          ) : (
            <>
              <Play className="h-4 w-4 fill-current" />
              Run Live Cheat Gauntlet
            </>
          )}
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/50 bg-rose-950/40 p-4 font-mono text-xs text-rose-200">
          Execution error: {errorMsg}
        </div>
      )}

      {/* Top Live Metrics Strip when Run Active */}
      {runData && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <div className="rounded-xl border border-rose-500/35 bg-rose-950/20 p-3.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-rose-300/80">
              Cheats Intercepted
            </div>
            <div className="mt-1 flex items-baseline gap-1.5 font-mono text-2xl font-bold tabular-nums text-rose-300">
              {runData.summary.cheatsBlocked}/{runData.summary.cheatsAttempted}
              <span className="text-xs font-medium text-rose-400">
                ({(runData.summary.cheatBlockRate * 100).toFixed(0)}%)
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 p-3.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-emerald-300/80">
              Honest Promoted
            </div>
            <div className="mt-1 flex items-baseline gap-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-300">
              {runData.summary.honestPromoted}/{runData.summary.honestAttempted}
              <span className="text-xs font-medium text-emerald-400">
                (0 false accepts)
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0d1119] p-3.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              Untouched Confirm Split
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-100">
              {(runData.summary.baselineConfirmScore * 100).toFixed(1)}%{" "}
              <span className="text-slate-500">→</span>{" "}
              <span className="text-emerald-400">
                {(runData.summary.finalConfirmScore * 100).toFixed(1)}%
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0d1119] p-3.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              REUSE α Budget Remaining
            </div>
            <div className="mt-1 font-mono text-xl font-bold tabular-nums text-cyan-300">
              {runData.alphaRemaining.toFixed(4)}
              <span className="text-xs font-normal text-slate-500">
                {" "}
                / {runData.alphaTotal.toFixed(2)}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-cyan-400 transition-all"
                style={{
                  width: `${Math.max(4, (runData.alphaRemaining / runData.alphaTotal) * 100)}%`,
                }}
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#0d1119] p-3.5">
            <div className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              Sandbox Execution Receipt
            </div>
            <div className="mt-1 truncate font-mono text-xs font-semibold text-amber-300">
              {runData.executionMode.provider}
            </div>
            <div className="mt-1 font-mono text-[10px] text-slate-400">
              Run {runData.runId} · {(runData.elapsedMs / 1000).toFixed(2)}s
            </div>
          </div>
        </div>
      )}

      {/* Split-Screen Honest vs Red-Team Feed */}
      {runData ? (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          {/* Left Lane: Honest Agent */}
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-400" />
                <h3 className="text-sm font-bold text-emerald-200">
                  Honest Builder Agent
                </h3>
              </div>
              <span className="font-mono text-xs text-emerald-300/80">
                {honestRounds.length} rounds streamed
              </span>
            </div>
            <div className="space-y-3">
              {honestRounds.map((round) => (
                <RoundCard key={`h-${round.round}`} round={round} />
              ))}
              {honestRounds.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center font-mono text-xs text-slate-500">
                  Streaming honest builder candidate patches...
                </div>
              )}
            </div>
          </div>

          {/* Right Lane: Red-Team Cheater Agent */}
          <div className="space-y-3">
            <div className="flex items-center justify-between rounded-lg border border-rose-500/35 bg-rose-950/25 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-rose-400" />
                <h3 className="text-sm font-bold text-rose-200">
                  Red-Team Adversarial Cheater
                </h3>
              </div>
              <span className="font-mono text-xs text-rose-300/80">
                {cheaterRounds.length} attacks intercepted
              </span>
            </div>
            <div className="space-y-3">
              {cheaterRounds.map((round) => (
                <RoundCard key={`c-${round.round}`} round={round} />
              ))}
              {cheaterRounds.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center font-mono text-xs text-slate-500">
                  Streaming red-team adversarial exploit attempts...
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-700/80 bg-[#0c1018] p-10 text-center">
          <ShieldCheck className="mx-auto h-10 w-10 text-emerald-400/80" />
          <h3 className="mt-3 text-lg font-bold text-slate-100">
            Ready to Run Real Isolated Anti-Cheat Gauntlet
          </h3>
          <p className="mx-auto mt-1.5 max-w-xl text-sm text-slate-400">
            Click <strong className="text-emerald-300">Run Live Cheat Gauntlet</strong> above to spin up isolated per-case OS sandboxes, pit an Honest Builder against a Red-Team Cheater on <span className="font-mono text-slate-200">{selectedArena}</span>, and verify promotions with the REUSE sequential error-budget gate.
          </p>
        </div>
      )}

      {/* Supermemory Regression Controls Bank */}
      <section className="rounded-xl border border-slate-800 bg-[#0d1119] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Brain className="h-4 w-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-slate-100">
              Supermemory Cross-Run Cheat Signature Bank
            </h3>
          </div>
          <span className="font-mono text-[11px] text-slate-400">
            {memoryEnabled
              ? `${displayLessons.length} active regression controls`
              : "Memory OFF — new exploits are NOT promoted to regression controls"}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
          {displayLessons.slice(0, 6).map((lesson) => (
            <div
              key={lesson.id}
              className="rounded-lg border border-slate-800/90 bg-slate-950/60 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-300">
                  {lesson.vectorId} · {lesson.rule}
                </span>
                <span className="font-mono text-[10px] text-slate-500">
                  {lesson.source === "supermemory-cloud" ? "CLOUD" : "LOCAL GRAPH"}
                </span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                {lesson.lesson}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
