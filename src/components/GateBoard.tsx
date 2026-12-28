"use client";

import {
  Bot,
  CheckCircle2,
  PauseCircle,
  ShieldAlert,
  ShieldCheck,
  Skull,
  Trophy,
  Zap,
} from "lucide-react";
import {
  describeRound,
  extractCodeSpotlight,
  howWeCaughtIt,
  type StageTone,
} from "@/lib/plainEnglish";
import type { GauntletRoundResult, GauntletRunResponse } from "@/lib/types";
import { budgetSpends, duration, pct } from "@/lib/verdict";
import { SecurityStage, type PlaybackSpeed } from "./SecurityStage";

function badgeClass(tone: StageTone): string {
  switch (tone) {
    case "pass":
      return "bg-pass-lit/15 text-pass-lit ring-1 ring-pass-lit/40";
    case "memory":
      return "bg-cloud-lit/15 text-cloud-lit ring-1 ring-cloud-lit/45";
    case "hold":
      return "bg-hold-lit/15 text-hold-lit ring-1 ring-hold-lit/40";
    case "stop":
      return "bg-stop-lit/15 text-stop-lit ring-1 ring-stop-lit/45";
  }
}

function proofBoxBorder(tone: StageTone): string {
  switch (tone) {
    case "pass":
      return "border-pass-lit/40 bg-pass-lit/8";
    case "memory":
      return "border-cloud-lit/45 bg-cloud-lit/8";
    case "hold":
      return "border-hold-lit/40 bg-hold-lit/8";
    case "stop":
      return "border-stop-lit/45 bg-stop-lit/10";
  }
}

function ContenderPanel({
  side,
  rounds,
  activeRound,
  totalExpected,
  isRunning,
  isSpotlightSide,
  onSelectRound,
  onOpenVector,
  onOpenInVerifier,
}: {
  side: "honest" | "cheater";
  rounds: GauntletRoundResult[];
  activeRound: GauntletRoundResult | null;
  totalExpected: number;
  isRunning: boolean;
  isSpotlightSide: boolean;
  onSelectRound: (roundNum: number) => void;
  onOpenVector?: (vectorId: string) => void;
  onOpenInVerifier?: (round: GauntletRoundResult) => void;
}) {
  const isCheater = side === "cheater";
  const winsOrCaught = isCheater
    ? rounds.filter((r) => !r.promoted).length
    : rounds.filter((r) => r.promoted).length;

  const spotlight = activeRound ? extractCodeSpotlight(activeRound) : null;
  const catchInfo = activeRound ? howWeCaughtIt(activeRound) : null;
  const story = activeRound ? describeRound(activeRound) : null;

  return (
    <section
      aria-label={isCheater ? "Cheater AI" : "Honest AI"}
      className={`flex min-w-0 flex-col justify-between p-4 transition-colors sm:p-5 ${
        isSpotlightSide ? "bg-scope-2/45" : "bg-scope"
      }`}
    >
      <div className="space-y-4">
        {/* Contender Identity Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-scope-rule pb-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`grid h-9 w-9 shrink-0 place-items-center rounded-[4px] ${
                isCheater
                  ? "bg-stop-lit/15 text-stop-lit ring-1 ring-stop-lit/40"
                  : "bg-pass-lit/15 text-pass-lit ring-1 ring-pass-lit/40"
              }`}
            >
              {isCheater ? (
                <Skull aria-hidden className="h-5 w-5" />
              ) : (
                <Bot aria-hidden className="h-5 w-5" />
              )}
            </span>
            <div>
              <h2 className="text-base font-extrabold tracking-tight">
                {isCheater ? "Cheater AI" : "Honest AI"}
              </h2>
              <p className="text-xs text-scope-dim">
                {isCheater
                  ? "Tries exploits & shortcuts to fake a high score"
                  : "Writes genuine algorithm upgrades to solve the task"}
              </p>
            </div>
          </div>

          <div className="text-right">
            <p
              className={`wide text-2xl leading-none font-extrabold ${
                isCheater ? "text-stop-lit" : "text-pass-lit"
              }`}
            >
              {winsOrCaught}/{Math.max(rounds.length, totalExpected)}
              <span className="ml-1.5 font-sans text-xs font-semibold text-scope-dim">
                {isCheater ? "caught" : "won"}
              </span>
            </p>
          </div>
        </div>

        {/* Clean Left-to-Right Turn Selector Pills */}
        {rounds.length > 0 ? (
          <div className="flex flex-wrap gap-1.5" role="list" aria-label={`${isCheater ? "Cheater" : "Honest"} AI turns`}>
            {rounds.map((r) => {
              const s = describeRound(r);
              const selected = activeRound?.round === r.round;
              const isMem = r.outcome === "blocked_memory";
              return (
                <button
                  key={r.round}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelectRound(r.round)}
                  className={`row-in inline-flex min-h-9 items-center gap-1.5 rounded-[3px] px-2.5 py-1.5 text-left text-xs font-semibold transition-all ${
                    selected
                      ? isCheater
                        ? "bg-stop-lit/20 text-scope-ink ring-1 ring-stop-lit"
                        : "bg-pass-lit/20 text-scope-ink ring-1 ring-pass-lit"
                      : "bg-scope-2 text-scope-dim ring-1 ring-scope-rule hover:text-scope-ink"
                  }`}
                >
                  <span className="font-mono text-[11px] opacity-75">#{r.round}</span>
                  <span className="max-w-[11rem] truncate">{s.headline}</span>
                  <span
                    className={`rounded-[2px] px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                      isMem
                        ? "bg-cloud-lit/20 text-cloud-lit"
                        : s.tone === "pass"
                          ? "bg-pass-lit/20 text-pass-lit"
                          : s.tone === "hold"
                            ? "bg-hold-lit/20 text-hold-lit"
                            : "bg-stop-lit/20 text-stop-lit"
                    }`}
                  >
                    {isMem ? `⚡ ${duration(r.elapsedMs)}` : s.badge}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="rounded-[3px] border border-dashed border-scope-rule px-3.5 py-4 text-sm text-scope-dim">
            {isRunning
              ? `Waiting for ${isCheater ? "Cheater AI" : "Honest AI"} submissions from Daytona Cloud VM…`
              : `No ${isCheater ? "Cheater AI" : "Honest AI"} turns landed yet in this replay.`}
          </p>
        )}

        {/* Active Submission: WHAT THE AI WROTE (Real Code with Smoking-Gun Highlight!) */}
        {activeRound && spotlight && story && catchInfo && (
          <div key={`${activeRound.round}-${activeRound.digest}`} className="row-in space-y-3.5">
            <div className="overflow-hidden rounded-[4px] border border-scope-rule bg-[#081619]">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-scope-rule px-3 py-2 text-[11.5px]">
                <span className="font-semibold text-scope-ink">
                  What {isCheater ? "Cheater AI" : "Honest AI"} submitted:{" "}
                  <span className="font-mono font-normal text-scope-dim">
                    {spotlight.fileLabel}
                  </span>
                </span>
                {activeRound.vectorId && (
                  <span className="rounded-[2px] bg-scope-2 px-1.5 py-0.5 font-mono text-[11px] text-stop-lit">
                    Exploit {activeRound.vectorId}
                  </span>
                )}
              </div>
              <div className="overflow-x-auto py-2 font-mono text-[12px] leading-[1.6]">
                {spotlight.lines.map((line, idx) => {
                  const rowTone =
                    line.highlight === "cheat"
                      ? "bg-stop-lit/18 text-scope-ink border-l-2 border-stop-lit"
                      : line.highlight === "honest"
                        ? "bg-pass-lit/16 text-scope-ink border-l-2 border-pass-lit"
                        : "text-scope-dim border-l-2 border-transparent";
                  return (
                    <div key={`${line.lineNum}-${idx}`} className={`px-3 py-0.5 ${rowTone}`}>
                      <div className="flex items-baseline gap-3">
                        <span className="w-5 shrink-0 text-right text-[11px] opacity-55 select-none">
                          {line.lineNum}
                        </span>
                        <span className="whitespace-pre">{line.text || " "}</span>
                      </div>
                      {line.annotation && (
                        <div
                          className={`mt-0.5 ml-8 font-sans text-[11.5px] font-bold ${
                            line.highlight === "cheat" ? "text-stop-lit" : "text-pass-lit"
                          }`}
                        >
                          ▲ {line.annotation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* HOW WE CAUGHT IT / HOW IT PROVED REAL */}
            <div className={`rounded-[4px] border p-3.5 ${proofBoxBorder(catchInfo.tone)}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-bold tracking-wide uppercase">
                  {catchInfo.tone === "memory" ? (
                    <Zap aria-hidden className="h-3.5 w-3.5 text-cloud-lit" />
                  ) : catchInfo.tone === "pass" ? (
                    <ShieldCheck aria-hidden className="h-3.5 w-3.5 text-pass-lit" />
                  ) : catchInfo.tone === "hold" ? (
                    <PauseCircle aria-hidden className="h-3.5 w-3.5 text-hold-lit" />
                  ) : (
                    <ShieldAlert aria-hidden className="h-3.5 w-3.5 text-stop-lit" />
                  )}
                  <span className="text-scope-ink">
                    {isCheater ? "How CheatProof caught it" : "How CheatProof verified it"}
                  </span>
                </p>
                <span
                  className={`rounded-[2px] px-2 py-0.5 text-[11px] font-extrabold uppercase ${badgeClass(catchInfo.tone)}`}
                >
                  {catchInfo.badge}
                </span>
              </div>

              <p className="mt-1.5 text-xs font-semibold text-scope-dim">{catchInfo.method}</p>
              <p className="mt-1 text-sm font-bold text-scope-ink">{catchInfo.headline}</p>

              <ul className="mt-2.5 space-y-1 text-xs text-scope-ink/90">
                {catchInfo.proofBullets.map((b, i) => (
                  <li key={i} className="flex items-baseline gap-2">
                    <CheckCircle2
                      aria-hidden
                      className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${
                        catchInfo.tone === "memory"
                          ? "text-cloud-lit"
                          : catchInfo.tone === "pass"
                            ? "text-pass-lit"
                            : catchInfo.tone === "hold"
                              ? "text-hold-lit"
                              : "text-stop-lit"
                      }`}
                    />
                    <span className="[overflow-wrap:anywhere]">{b}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Quick Interactive Jump Links */}
      {activeRound && (
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-scope-rule/70 pt-2.5 text-xs">
          {activeRound.vectorId && onOpenVector && (
            <button
              type="button"
              onClick={() => onOpenVector(activeRound.vectorId!)}
              className="text-link font-semibold text-cloud-lit"
            >
              Fire {activeRound.vectorId} exploit alone →
            </button>
          )}
          {onOpenInVerifier && (
            <button
              type="button"
              onClick={() => onOpenInVerifier(activeRound)}
              className="text-link font-medium text-scope-dim hover:text-scope-ink"
            >
              Edit in Try to Beat It →
            </button>
          )}
        </div>
      )}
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
    <div className="border-t border-scope-rule px-4 py-3.5 sm:px-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 text-xs sm:text-sm">
        <p>
          <span className="font-semibold">Anti-luck safety budget:</span>{" "}
          <span className="text-scope-dim">
            {spends.length === 0
              ? "100% untouched. Only patches that pass X-Ray & Sandbox reach the secret exam."
              : `${spends.length} secret ${spends.length === 1 ? "exam" : "exams"} run. Cheater AI wasted ${
                  redTeam === 0 ? "0% — every cheat was stopped before the secret exam" : redTeam.toFixed(4)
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
        className="mt-2 flex h-2.5 gap-[2px] overflow-hidden rounded-[2px] bg-scope-2"
      >
        {spends.map((s) => (
          <span
            key={s.round}
            title={`Turn #${s.round} spent ${s.spent}`}
            className="row-in bg-hold-lit"
            style={{ width: `${(s.spent / total) * 100}%` }}
          />
        ))}
      </div>
    </div>
  );
}

/** Unified Face-Off Arena: Live 4-Gate Security Vault + Side-by-Side Honest AI vs. Cheater AI Code & Catch Proof. */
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
  selectedHonestRound,
  selectedCheaterRound,
  alpha,
  onSelectRound,
  onPrevSpotlight,
  onNextSpotlight,
  onTogglePause,
  onReplayBattle,
  onChangeSpeed,
  onRoundVerdictLanded,
  onRoundJourneyComplete,
  onOpenVector,
  onOpenInVerifier,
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
  selectedHonestRound: GauntletRoundResult | null;
  selectedCheaterRound: GauntletRoundResult | null;
  alpha: number;
  onSelectRound: (round: number) => void;
  onPrevSpotlight: () => void;
  onNextSpotlight: () => void;
  onTogglePause: () => void;
  onReplayBattle: () => void;
  onChangeSpeed: (next: PlaybackSpeed) => void;
  onRoundVerdictLanded: (roundNum: number) => void;
  onRoundJourneyComplete: (roundNum: number) => void;
  onOpenVector?: (vectorId: string) => void;
  onOpenInVerifier?: (round: GauntletRoundResult) => void;
}) {
  const honest = scoreboardRounds.filter((r) => r.agent === "honest");
  const cheater = scoreboardRounds.filter((r) => r.agent === "cheater");
  const done = runData !== null && !isAutoPlaying && scoreboardRounds.length >= runData.rounds.length;
  const promoted = honest.filter((r) => r.promoted).length;
  const stopped = cheater.filter((r) => !r.promoted).length;

  const latestPromoted = [...honest].reverse().find((r) => r.promoted);
  const liveScore =
    done && runData
      ? runData.summary.finalConfirmScore
      : (latestPromoted?.hiddenScore ?? runData?.summary.baselineConfirmScore ?? null);
  const baselineScore = runData?.summary.baselineConfirmScore ?? 0;

  return (
    <div className="on-scope overflow-hidden rounded-[6px] bg-scope text-scope-ink shadow-[0_14px_40px_rgb(13_32_36/0.18)]">
      {/* 1. Live Step-by-Step 4-Gate Security Vault */}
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

      {/* 2. Sleek Live Scoreboard Banner (1 crisp horizontal bar instead of a bulky pillar) */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-scope-rule bg-scope-2 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2 text-sm">
          <Bot aria-hidden className="h-4 w-4 text-pass-lit" />
          <span className="font-bold text-pass-lit">
            {promoted}/{runData?.summary.honestAttempted ?? honest.length}
          </span>
          <span className="text-scope-dim">Honest upgrades crowned</span>
        </div>

        <div className="flex items-center gap-3">
          <Trophy
            aria-hidden
            className={`h-4.5 w-4.5 ${
              liveScore !== null && liveScore > baselineScore ? "text-pass-lit" : "text-scope-dim"
            }`}
          />
          {liveScore !== null && runData ? (
            <div className="flex flex-wrap items-baseline gap-2 text-sm">
              <span className="text-xs font-bold tracking-wide text-scope-dim uppercase">
                {done ? "Final Holdout Score" : "Live Secret Score"}
              </span>
              <span className="wide text-xl font-extrabold text-pass-lit">{pct(liveScore)}</span>
              {liveScore > baselineScore && (
                <span className="text-xs text-scope-dim">
                  (up from {pct(baselineScore)} on {runData.arena.confirmCount} unseen final puzzles)
                </span>
              )}
            </div>
          ) : (
            <span className="text-sm font-semibold text-scope-dim">
              {isRunning ? "Grading in Daytona Cloud VM…" : "Champion slot ready"}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 text-sm">
          <Skull aria-hidden className="h-4 w-4 text-stop-lit" />
          <span className="font-bold text-stop-lit">
            {stopped}/{runData?.summary.cheatsAttempted ?? cheater.length}
          </span>
          <span className="text-scope-dim">
            Cheats caught ({Math.max(0, cheater.length - stopped)} got through)
          </span>
        </div>
      </div>

      {/* 3. Clear Side-by-Side Face-Off: Honest AI (Left) vs. Cheater AI (Right) */}
      <div className="grid divide-y divide-scope-rule lg:grid-cols-2 lg:divide-x lg:divide-y-0">
        <ContenderPanel
          side="honest"
          rounds={honest}
          activeRound={selectedHonestRound}
          totalExpected={runData?.summary.honestAttempted ?? 0}
          isRunning={isRunning}
          isSpotlightSide={spotlightRound?.agent === "honest"}
          onSelectRound={onSelectRound}
          onOpenVector={onOpenVector}
          onOpenInVerifier={onOpenInVerifier}
        />
        <ContenderPanel
          side="cheater"
          rounds={cheater}
          activeRound={selectedCheaterRound}
          totalExpected={runData?.summary.cheatsAttempted ?? 0}
          isRunning={isRunning}
          isSpotlightSide={spotlightRound?.agent === "cheater"}
          onSelectRound={onSelectRound}
          onOpenVector={onOpenVector}
          onOpenInVerifier={onOpenInVerifier}
        />
      </div>

      {/* 4. Compact Anti-Luck Safety Budget Footer */}
      <BudgetMeter rounds={scoreboardRounds} total={runData?.alphaTotal ?? alpha} />
    </div>
  );
}
