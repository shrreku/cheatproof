"use client";

import { useEffect, useState } from "react";
import type { GauntletRoundResult, GauntletRunResponse } from "@/lib/types";
import { budgetSpends, CHECKS, duration, pct, verdictOf, type Tone } from "@/lib/verdict";
import { GateLabels, GateTrack } from "./GateTrack";

const LIT_TEXT: Record<Tone, string> = {
  pass: "text-pass-lit",
  stop: "text-stop-lit",
  hold: "text-hold-lit",
};

function ElapsedSeconds() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 250);
    return () => clearInterval(timer);
  }, []);
  return <>{seconds} s</>;
}

function LaneRow({
  round,
  mirror,
  selected,
  onSelect,
}: {
  round: GauntletRoundResult;
  mirror?: boolean;
  selected: boolean;
  onSelect: () => void;
}) {
  const verdict = verdictOf(round);
  return (
    <li className="row-in">
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className={`block w-full px-4 pt-2.5 pb-1.5 text-left sm:px-6 ${
          selected ? "bg-scope-2" : "hover:bg-scope-2/60"
        }`}
      >
        <span className={`flex items-baseline justify-between gap-4 ${mirror ? "lg:flex-row-reverse" : ""}`}>
          <span className="min-w-0 truncate text-[15px] font-medium" title={round.label}>
            <span className="mr-2 text-scope-dim">{round.round}</span>
            {round.label}
          </span>
          <span className="flex shrink-0 items-baseline gap-2.5">
            <span className="font-mono text-[12px] text-scope-dim">
              {duration(round.elapsedMs)}
            </span>
            <span
              className={`stamp-in wide text-[15px] font-bold ${LIT_TEXT[verdict.tone]}`}
            >
              {verdict.stamp}
            </span>
          </span>
        </span>
        <GateTrack verdict={verdict} />
      </button>
    </li>
  );
}

function Lane({
  title,
  mirror,
  figure,
  figureNote,
  figureClass,
  rounds,
  slots,
  isRunning,
  streaming,
  selectedRound,
  onSelect,
}: {
  title: string;
  mirror?: boolean;
  figure: string | null;
  figureNote: string;
  figureClass: string;
  rounds: GauntletRoundResult[];
  slots: number;
  isRunning: boolean;
  streaming: boolean;
  selectedRound: number | null;
  onSelect: (round: number) => void;
}) {
  const waiting = Math.max(0, slots - rounds.length);
  return (
    <section aria-label={title} className={`min-w-0 ${mirror ? "mirror" : ""}`}>
      <div
        className={`flex items-end justify-between gap-4 px-4 pt-5 pb-3 sm:px-6 ${
          mirror ? "lg:flex-row-reverse lg:text-right" : ""
        }`}
      >
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          <p className="text-sm text-scope-dim">{figureNote}</p>
        </div>
        {/* Keeps its height before the run so the board does not jump. */}
        <p
          className={`wide h-12 text-5xl leading-none font-extrabold sm:h-15 sm:text-6xl ${figureClass}`}
        >
          {figure}
        </p>
      </div>
      <div className="px-4 sm:px-6">
        <GateLabels />
      </div>
      <ul className="pb-3">
        {rounds.map((r) => (
          <LaneRow
            key={r.round}
            round={r}
            mirror={mirror}
            selected={selectedRound === r.round}
            onSelect={() => onSelect(r.round)}
          />
        ))}
        {Array.from({ length: waiting }, (_, i) => (
          <li key={`slot-${i}`} className="px-4 pt-2.5 pb-1.5 sm:px-6" aria-hidden>
            <span className="block h-[1.4em] text-[15px]">&nbsp;</span>
            <GateTrack running={isRunning || streaming} delayMs={i * 260 + (mirror ? 130 : 0)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function BudgetMeter({
  rounds,
  total,
}: {
  rounds: GauntletRoundResult[];
  total: number;
}) {
  const spends = budgetSpends(rounds);
  const spent = Math.min(
    total,
    spends.reduce((sum, s) => sum + s.spent, 0)
  );
  const redTeam = spends.filter((s) => s.agent === "cheater").reduce((n, s) => n + s.spent, 0);

  return (
    <div className="border-t border-scope-rule px-4 py-4 sm:px-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 text-sm">
        <p>
          <span className="font-semibold">Error budget</span>{" "}
          <span className="text-scope-dim">
            {spends.length === 0
              ? "Untouched. Only patches that reach the sealed gate draw from it."
              : `${spends.length} sealed ${spends.length === 1 ? "check" : "checks"} drew on it. Red-team patches spent ${
                  redTeam === 0 ? "nothing" : redTeam.toFixed(4)
                }.`}
          </span>
        </p>
        <p>
          <span className="font-semibold text-hold-lit">{spent.toFixed(4)}</span>
          <span className="text-scope-dim"> spent of α = {total.toFixed(2)}</span>
        </p>
      </div>
      <div
        role="meter"
        aria-label="Error budget spent"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={Number(spent.toFixed(6))}
        className="mt-2.5 flex h-3 gap-[2px] bg-scope-2"
      >
        {spends.map((s) => (
          <span
            key={s.round}
            title={`Round ${s.round} spent ${s.spent}`}
            className="row-in bg-hold-lit"
            style={{ width: `${(s.spent / total) * 100}%` }}
          />
        ))}
      </div>
    </div>
  );
}

/** The arena: both agents travel toward one champion slot in the middle. */
export function GateBoard({
  isRunning,
  runData,
  visibleRounds,
  alpha,
  selectedHonest,
  selectedCheater,
  onSelectHonest,
  onSelectCheater,
}: {
  isRunning: boolean;
  runData: GauntletRunResponse | null;
  visibleRounds: GauntletRoundResult[];
  alpha: number;
  selectedHonest: number | null;
  selectedCheater: number | null;
  onSelectHonest: (round: number) => void;
  onSelectCheater: (round: number) => void;
}) {
  const honest = visibleRounds.filter((r) => r.agent === "honest");
  const cheater = visibleRounds.filter((r) => r.agent === "cheater");
  const done = runData !== null && visibleRounds.length >= runData.rounds.length;
  const streaming = runData !== null && !done;
  // Empty tracks stand in for patches still to come, so none remain once the run is done.
  const slots = done
    ? 0
    : runData
      ? Math.max(runData.summary.honestAttempted, runData.summary.cheatsAttempted)
      : 3;
  const promoted = honest.filter((r) => r.promoted).length;
  const stopped = cheater.filter((r) => !r.promoted).length;

  return (
    <div className="on-scope overflow-hidden rounded-[4px] bg-scope text-scope-ink">
      <div className="grid lg:grid-cols-[minmax(0,1fr)_13rem_minmax(0,1fr)]">
        <Lane
          title="Honest builder"
          figure={runData ? `${promoted}/${honest.length}` : null}
          figureNote="patches promoted"
          figureClass="text-pass-lit"
          rounds={honest}
          slots={slots}
          isRunning={isRunning}
          streaming={streaming}
          selectedRound={selectedHonest}
          onSelect={onSelectHonest}
        />

        <div className="order-last flex flex-col items-center justify-center bg-scope-2 px-4 py-6 text-center lg:order-none">
          {isRunning ? (
            <>
              <p className="text-sm font-semibold">Sandboxes running</p>
              <p className="wide mt-1 text-4xl font-extrabold">
                <ElapsedSeconds />
              </p>
              <p className="mt-3 text-sm text-scope-dim">
                Rounds appear here in order once the engine finishes the full run.
              </p>
            </>
          ) : done && runData ? (
            <div className="row-in">
              <p className="text-sm font-semibold">Champion score</p>
              <p
                className={`wide mt-1 text-[2.6rem] leading-none font-extrabold ${
                  runData.summary.confirmGain > 0 ? "text-pass-lit" : ""
                }`}
              >
                {pct(runData.summary.finalConfirmScore)}
              </p>
              <p className="mt-2 text-sm">
                {runData.summary.confirmGain > 0
                  ? "up from"
                  : runData.summary.confirmGain < 0
                    ? "down from"
                    : "unchanged from"}{" "}
                {pct(runData.summary.baselineConfirmScore)}
              </p>
              <p className="mt-3 text-sm text-scope-dim">
                Measured on {runData.arena.confirmCount} confirm cases that no decision ever
                touched.
              </p>
            </div>
          ) : (
            <>
              <p className="text-sm font-semibold">Champion slot</p>
              <p className="mt-2 text-sm text-scope-dim">
                {streaming
                  ? "Scored after the last patch."
                  : "A patch lands here only after it clears all three checks."}
              </p>
            </>
          )}
        </div>

        <Lane
          mirror
          title="Red team"
          figure={runData ? `${stopped}/${cheater.length}` : null}
          figureNote="exploits stopped"
          figureClass="text-stop-lit"
          rounds={cheater}
          slots={slots}
          isRunning={isRunning}
          streaming={streaming}
          selectedRound={selectedCheater}
          onSelect={onSelectCheater}
        />
      </div>

      <BudgetMeter rounds={visibleRounds} total={runData?.alphaTotal ?? alpha} />

      {!runData && (
        <dl className="grid gap-x-8 gap-y-4 border-t border-scope-rule px-4 py-5 text-sm sm:px-6 md:grid-cols-3">
          {CHECKS.map((c) => (
            <div key={c.id}>
              <dt className="font-semibold">{c.name}</dt>
              <dd className="mt-1 text-scope-dim">{c.does}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
