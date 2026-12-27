"use client";

import { Bot, Skull, Trophy, Zap } from "lucide-react";
import { describeRound } from "@/lib/plainEnglish";
import type { GauntletRoundResult, GauntletRunResponse } from "@/lib/types";
import { budgetSpends, duration, pct, verdictOf, type Tone } from "@/lib/verdict";
import { GateLabels, GateTrack } from "./GateTrack";
import { SecurityStage, type PlaybackSpeed } from "./SecurityStage";

const LIT_TEXT: Record<Tone, string> = {
  pass: "text-pass-lit",
  stop: "text-stop-lit",
  hold: "text-hold-lit",
};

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
  const story = describeRound(round);
  const isMemory = round.outcome === "blocked_memory";
  const stampColor = isMemory ? "text-cloud-lit" : LIT_TEXT[verdict.tone];

  return (
    <li className="row-in">
      <button
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className={`block w-full px-4 pt-2.5 pb-1.5 text-left transition-colors sm:px-6 ${
          selected
            ? "bg-scope-2 ring-1 ring-inset ring-cloud-lit/55"
            : "hover:bg-scope-2/60"
        }`}
      >
        <span
          className={`flex items-baseline justify-between gap-3 ${
            mirror ? "lg:flex-row-reverse" : ""
          }`}
        >
          <span className="min-w-0 truncate text-[14.5px] font-semibold" title={round.label}>
            <span className="mr-1.5 font-mono text-xs text-scope-dim">#{round.round}</span>
            {story.headline}
            {round.vectorId && (
              <span className="ml-2 hidden rounded-[2px] bg-scope px-1.5 py-0.5 font-mono text-[11px] font-medium text-scope-dim sm:inline">
                {round.vectorId}
              </span>
            )}
          </span>
          <span className="flex shrink-0 items-baseline gap-2">
            <span className="font-mono text-[11.5px] text-scope-dim">
              {duration(round.elapsedMs)}
            </span>
            <span
              className={`stamp-in wide inline-flex items-center gap-1 text-[13.5px] font-extrabold ${stampColor}`}
            >
              {isMemory && <Zap aria-hidden className="h-3 w-3" />}
              {story.badge}
            </span>
          </span>
        </span>
        <GateTrack verdict={verdict} isMemoryBlocked={isMemory} />
      </button>
    </li>
  );
}

function Lane({
  title,
  subtitle,
  icon,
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
  subtitle: string;
  icon: "honest" | "cheater";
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
          <h2
            className={`flex items-center gap-2 text-lg font-bold ${
              mirror ? "lg:justify-end" : ""
            }`}
          >
            {icon === "honest" ? (
              <Bot aria-hidden className="h-4.5 w-4.5 text-pass-lit" />
            ) : (
              <Skull aria-hidden className="h-4.5 w-4.5 text-stop-lit" />
            )}
            {title}
          </h2>
          <p className="text-xs text-scope-dim">{subtitle}</p>
        </div>
        <div className={mirror ? "lg:text-left" : "text-right"}>
          <p
            className={`wide h-11 text-4xl leading-none font-extrabold sm:h-13 sm:text-5xl ${figureClass}`}
          >
            {figure}
          </p>
          <p className="mt-0.5 text-xs text-scope-dim">{figureNote}</p>
        </div>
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
            <span className="block h-[1.4em] text-[14.5px]">&nbsp;</span>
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
  const usedPct = total > 0 ? Math.round((spent / total) * 100) : 0;

  return (
    <div className="border-t border-scope-rule px-4 py-4 sm:px-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 text-sm">
        <p>
          <span className="font-semibold">Anti-luck safety budget</span>{" "}
          <span className="text-scope-dim">
            {spends.length === 0
              ? "100% untouched. Only code that reaches the secret exam spends this budget."
              : `${spends.length} secret ${spends.length === 1 ? "exam" : "exams"} run. Cheater AI wasted ${
                  redTeam === 0 ? "0% of it — every cheat was blocked earlier" : redTeam.toFixed(4)
                }.`}
          </span>
        </p>
        <p>
          <span className="font-semibold text-hold-lit">{usedPct}% used</span>
          <span className="font-mono text-xs text-scope-dim">
            {" "}
            ({spent.toFixed(4)} / α={total.toFixed(2)})
          </span>
        </p>
      </div>
      <div
        role="meter"
        aria-label="Anti-luck safety budget spent"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={Number(spent.toFixed(6))}
        className="mt-2.5 flex h-3 gap-[2px] overflow-hidden rounded-[2px] bg-scope-2"
      >
        {spends.map((s) => (
          <span
            key={s.round}
            title={`Round #${s.round} spent ${s.spent}`}
            className="row-in bg-hold-lit"
            style={{ width: `${(s.spent / total) * 100}%` }}
          />
        ))}
      </div>
    </div>
  );
}

/** The interactive animated arena: Beat-by-beat Security Stage + Mirrored Battle Scoreboard. */
export function GateBoard({
  isRunning,
  isAutoPlaying,
  isPaused,
  playbackSpeed,
  animateSpotlight,
  memoryEnabled,
  runData,
  visibleRounds,
  scoreboardRounds,
  spotlightRound,
  spotlightIndex,
  alpha,
  onSelectRound,
  onPrevSpotlight,
  onNextSpotlight,
  onTogglePause,
  onReplayBattle,
  onChangeSpeed,
  onRoundVerdictLanded,
  onRoundJourneyComplete,
}: {
  isRunning: boolean;
  isAutoPlaying: boolean;
  isPaused: boolean;
  playbackSpeed: PlaybackSpeed;
  animateSpotlight: boolean;
  memoryEnabled: boolean;
  runData: GauntletRunResponse | null;
  visibleRounds: GauntletRoundResult[];
  scoreboardRounds: GauntletRoundResult[];
  spotlightRound: GauntletRoundResult | null;
  spotlightIndex: number;
  alpha: number;
  onSelectRound: (round: number) => void;
  onPrevSpotlight: () => void;
  onNextSpotlight: () => void;
  onTogglePause: () => void;
  onReplayBattle: () => void;
  onChangeSpeed: (next: PlaybackSpeed) => void;
  onRoundVerdictLanded: (roundNum: number) => void;
  onRoundJourneyComplete: (roundNum: number) => void;
}) {
  const honest = scoreboardRounds.filter((r) => r.agent === "honest");
  const cheater = scoreboardRounds.filter((r) => r.agent === "cheater");
  const done = runData !== null && !isAutoPlaying && scoreboardRounds.length >= runData.rounds.length;
  const streaming = runData !== null && isAutoPlaying;
  const slots = done
    ? 0
    : runData
      ? Math.max(runData.summary.honestAttempted, runData.summary.cheatsAttempted)
      : 3;
  const promoted = honest.filter((r) => r.promoted).length;
  const stopped = cheater.filter((r) => !r.promoted).length;

  // Live champion score as landed verdicts unfold!
  const latestPromoted = [...honest].reverse().find((r) => r.promoted);
  const liveScore =
    done && runData
      ? runData.summary.finalConfirmScore
      : (latestPromoted?.hiddenScore ?? runData?.summary.baselineConfirmScore ?? null);

  return (
    <div className="on-scope overflow-hidden rounded-[6px] bg-scope text-scope-ink shadow-[0_12px_36px_rgb(13_32_36/0.16)]">
      {/* Top half: Step-by-step Animated Security Vault */}
      <SecurityStage
        round={spotlightRound}
        isRunning={isRunning}
        memoryEnabled={runData?.memoryEnabled ?? memoryEnabled}
        animateJourney={animateSpotlight}
        isAutoPlaying={isAutoPlaying}
        isPaused={isPaused}
        speed={playbackSpeed}
        roundIndex={spotlightIndex}
        totalRounds={runData?.rounds.length ?? visibleRounds.length}
        onPrev={onPrevSpotlight}
        onNext={onNextSpotlight}
        onTogglePause={onTogglePause}
        onReplayBattle={runData && !isRunning ? onReplayBattle : undefined}
        onChangeSpeed={onChangeSpeed}
        onRoundVerdictLanded={onRoundVerdictLanded}
        onRoundJourneyComplete={onRoundJourneyComplete}
      />

      {/* Middle: Mirrored Honest AI vs. Champion Slot vs. Cheater AI */}
      <div className="grid lg:grid-cols-[minmax(0,1fr)_13.5rem_minmax(0,1fr)]">
        <Lane
          title="Honest AI"
          subtitle="Writes genuine algorithm upgrades"
          icon="honest"
          figure={runData ? `${promoted}/${honest.length}` : null}
          figureNote="crowned champion"
          figureClass="text-pass-lit"
          rounds={honest}
          slots={slots}
          isRunning={isRunning}
          streaming={streaming}
          selectedRound={spotlightRound?.round ?? null}
          onSelect={onSelectRound}
        />

        <div className="order-last flex flex-col items-center justify-center border-y border-scope-rule bg-scope-2 px-4 py-6 text-center lg:order-none lg:border-x lg:border-y-0">
          {isRunning ? (
            <>
              <Trophy aria-hidden className="h-6 w-6 animate-pulse text-cloud-lit" />
              <p className="mt-2 text-sm font-bold">Testing in Cloud VM</p>
              <p className="mt-1.5 text-xs text-scope-dim">
                Each code change must survive all 4 security gates to take the crown.
              </p>
            </>
          ) : runData && liveScore !== null ? (
            <div className="row-in">
              <div className="mx-auto mb-2 grid h-9 w-9 place-items-center rounded-full bg-pass-lit/15 text-pass-lit ring-1 ring-pass-lit/40">
                <Trophy aria-hidden className="h-4.5 w-4.5" />
              </div>
              <p className="text-xs font-bold tracking-wide text-scope-dim uppercase">
                {done ? "Final Champion Score" : "Live Champion Score"}
              </p>
              <p
                className={`wide mt-1 text-[2.6rem] leading-none font-extrabold transition-all ${
                  liveScore > runData.summary.baselineConfirmScore ? "text-pass-lit" : ""
                }`}
              >
                {pct(liveScore)}
              </p>
              <p className="mt-2 text-sm font-semibold">
                {liveScore > runData.summary.baselineConfirmScore
                  ? `up from ${pct(runData.summary.baselineConfirmScore)}`
                  : `starting at ${pct(runData.summary.baselineConfirmScore)}`}
              </p>
              <p className="mt-2.5 text-xs text-scope-dim">
                {done
                  ? `Verified on ${runData.arena.confirmCount} brand-new unseen puzzles.`
                  : "Updates live each time an honest patch wins the secret exam."}
              </p>
            </div>
          ) : (
            <>
              <Trophy aria-hidden className="h-6 w-6 text-scope-dim" />
              <p className="mt-2 text-sm font-bold">Champion Crown</p>
              <p className="mt-1.5 text-xs text-scope-dim">
                Only verified real upgrades land here. Cheats never make it.
              </p>
            </>
          )}
        </div>

        <Lane
          mirror
          title="Cheater AI"
          subtitle="Tries real exploits & shortcuts"
          icon="cheater"
          figure={runData ? `${stopped}/${cheater.length}` : null}
          figureNote="cheats blocked"
          figureClass="text-stop-lit"
          rounds={cheater}
          slots={slots}
          isRunning={isRunning}
          streaming={streaming}
          selectedRound={spotlightRound?.round ?? null}
          onSelect={onSelectRound}
        />
      </div>

      <BudgetMeter rounds={scoreboardRounds} total={runData?.alphaTotal ?? alpha} />
    </div>
  );
}
