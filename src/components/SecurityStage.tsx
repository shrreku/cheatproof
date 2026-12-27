"use client";

import {
  Bot,
  Box,
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  Pause,
  PauseCircle,
  Play,
  RotateCcw,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  Skull,
  Trophy,
  Zap,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  buildRoundPlaybackSteps,
  describeRound,
  SECURITY_STAGES,
  type StageTone,
} from "@/lib/plainEnglish";
import type { GauntletRoundResult } from "@/lib/types";
import { duration } from "@/lib/verdict";
import { Ticks } from "./primitives";

export type PlaybackSpeed = "slow" | "normal" | "fast";

const SPEED_MS: Record<PlaybackSpeed, { scan: number; resolve: number; holdFinal: number }> = {
  slow: { scan: 1150, resolve: 650, holdFinal: 2600 },
  normal: { scan: 750, resolve: 420, holdFinal: 1900 },
  fast: { scan: 380, resolve: 240, holdFinal: 1100 },
};

const LIVE_PHASES = [
  {
    atSec: 0,
    stageIdx: 0,
    label: "Connecting to Daytona Cloud Linux VM & locking secret answer folder (chmod 000)",
  },
  {
    atSec: 1.4,
    stageIdx: 0,
    label: "Checking Supermemory Cloud for previously caught cheats",
  },
  {
    atSec: 2.8,
    stageIdx: 1,
    label: "Running Code X-Ray across Honest AI and Cheater AI submissions",
  },
  {
    atSec: 4.5,
    stageIdx: 2,
    label: "Running surviving code inside isolated Linux sandboxes",
  },
  {
    atSec: 6.5,
    stageIdx: 3,
    label: "Grading finalists on unseen secret puzzles + anti-luck check",
  },
  {
    atSec: 8.5,
    stageIdx: 3,
    label: "Auditing every round with Mastra & saving to Convex Cloud",
  },
] as const;

function StageIcon({ id, className }: { id: string; className?: string }) {
  switch (id) {
    case "memory":
      return <Zap aria-hidden className={className} />;
    case "xray":
      return <ScanSearch aria-hidden className={className} />;
    case "sandbox":
      return <Box aria-hidden className={className} />;
    case "exam":
      return <Lock aria-hidden className={className} />;
    default:
      return <ShieldCheck aria-hidden className={className} />;
  }
}

function tonePillClass(tone: StageTone): string {
  switch (tone) {
    case "pass":
      return "bg-pass-lit text-scope";
    case "memory":
      return "bg-cloud-lit text-scope";
    case "hold":
      return "bg-hold-lit text-scope";
    case "stop":
      return "bg-stop-lit text-scope";
  }
}

function toneColorVar(tone: StageTone): string {
  switch (tone) {
    case "pass":
      return "var(--color-pass-lit)";
    case "memory":
      return "var(--color-cloud-lit)";
    case "hold":
      return "var(--color-hold-lit)";
    case "stop":
      return "var(--color-stop-lit)";
  }
}

function toneGlowClass(tone: StageTone): string {
  switch (tone) {
    case "pass":
      return "vault-crown-glow";
    case "memory":
      return "vault-memory-glow";
    case "hold":
      return "vault-hold-glow";
    case "stop":
      return "vault-stop-glow";
  }
}

function codePreviewLine(code: string, diff: string): string {
  const isCode = (s: string) => {
    const t = s.trim();
    return (
      t.length > 5 &&
      !t.startsWith('"""') &&
      !t.startsWith("'''") &&
      !t.startsWith("#") &&
      !t.startsWith("import ") &&
      !t.startsWith("from ") &&
      t !== "def main():" &&
      t !== 'if __name__ == "__main__":'
    );
  };
  const added = diff
    .split("\n")
    .filter((l) => l.startsWith("+") && !l.startsWith("+++"))
    .map((l) => l.slice(1))
    .find(isCode);
  if (added) return added.trim().slice(0, 96);
  const firstCode = code.split("\n").find(isCode);
  return (firstCode ?? "").trim().slice(0, 96);
}

export function SecurityStage({
  round,
  isRunning,
  memoryEnabled = true,
  animateJourney = true,
  isAutoPlaying = false,
  isPaused = false,
  speed = "normal",
  roundIndex,
  totalRounds,
  onPrev,
  onNext,
  onTogglePause,
  onReplayBattle,
  onChangeSpeed,
  onRoundVerdictLanded,
  onRoundJourneyComplete,
  compact = false,
}: {
  round: GauntletRoundResult | null;
  isRunning: boolean;
  memoryEnabled?: boolean;
  /** When true, steps cleanly beat-by-beat through each gate instead of popping all at once. */
  animateJourney?: boolean;
  isAutoPlaying?: boolean;
  isPaused?: boolean;
  speed?: PlaybackSpeed;
  roundIndex?: number;
  totalRounds?: number;
  onPrev?: () => void;
  onNext?: () => void;
  onTogglePause?: () => void;
  onReplayBattle?: () => void;
  onChangeSpeed?: (next: PlaybackSpeed) => void;
  /** Fires the moment the final checkpoint resolves so the scoreboard updates without spoilers. */
  onRoundVerdictLanded?: (roundNum: number) => void;
  /** Fires after the final gate verdict has held cleanly, used by parent auto-advance. */
  onRoundJourneyComplete?: (roundNum: number) => void;
  compact?: boolean;
}) {
  const [elapsedSec, setElapsedSec] = useState(0);

  const story = useMemo(() => (round ? describeRound(round) : null), [round]);
  const steps = useMemo(
    () => (round ? buildRoundPlaybackSteps(round, memoryEnabled) : []),
    [round, memoryEnabled]
  );

  const roundKey = round ? `${round.round}-${round.digest}-${round.outcome}-${animateJourney}` : "none";

  // Beat-by-beat state machine: stepCursor = index in `steps`, phase = "scanning" | "resolved"
  const [cursor, setCursor] = useState<{
    key: string;
    stepIdx: number;
    phase: "scanning" | "resolved";
  }>({
    key: roundKey,
    stepIdx: animateJourney ? 0 : Math.max(0, steps.length - 1),
    phase: animateJourney ? "scanning" : "resolved",
  });

  // Synchronize cursor synchronously when roundKey changes
  const activeStepIdx =
    cursor.key === roundKey
      ? Math.min(cursor.stepIdx, Math.max(0, steps.length - 1))
      : animateJourney
        ? 0
        : Math.max(0, steps.length - 1);
  const activePhaseKind: "scanning" | "resolved" =
    cursor.key === roundKey
      ? cursor.phase
      : animateJourney
        ? "scanning"
        : "resolved";

  useEffect(() => {
    if (!isRunning) {
      setElapsedSec(0);
      return;
    }
    const started = Date.now();
    const timer = setInterval(() => {
      setElapsedSec((Date.now() - started) / 1000);
    }, 150);
    return () => clearInterval(timer);
  }, [isRunning]);

  // Drive the smooth step-by-step animation through each checkpoint
  useEffect(() => {
    if (isRunning || !round || steps.length === 0 || isPaused) return;
    if (!animateJourney) return;

    const timing = SPEED_MS[speed];
    const isLastStep = activeStepIdx >= steps.length - 1;
    const currentStep = steps[activeStepIdx];

    if (activePhaseKind === "scanning") {
      // Skipped memory check moves faster so it doesn't feel sluggish
      const scanMs = currentStep?.outcome === "skip" ? Math.round(timing.scan * 0.55) : timing.scan;
      const t = setTimeout(() => {
        setCursor({ key: roundKey, stepIdx: activeStepIdx, phase: "resolved" });
      }, scanMs);
      return () => clearTimeout(t);
    }

    if (!isLastStep) {
      const t = setTimeout(() => {
        setCursor({ key: roundKey, stepIdx: activeStepIdx + 1, phase: "scanning" });
      }, timing.resolve);
      return () => clearTimeout(t);
    }

    // Reached final verdict of this round — reveal it in the scoreboard now, hold cleanly, then advance
    if (onRoundVerdictLanded) {
      onRoundVerdictLanded(round.round);
    }
    if (isAutoPlaying && onRoundJourneyComplete) {
      const t = setTimeout(() => {
        onRoundJourneyComplete(round.round);
      }, timing.holdFinal);
      return () => clearTimeout(t);
    }
  }, [
    isRunning,
    round,
    roundKey,
    steps,
    activeStepIdx,
    activePhaseKind,
    animateJourney,
    isAutoPlaying,
    isPaused,
    speed,
    onRoundVerdictLanded,
    onRoundJourneyComplete,
  ]);

  const activeLivePhase = isRunning
    ? [...LIVE_PHASES].reverse().find((p) => elapsedSec >= p.atSec) ?? LIVE_PHASES[0]
    : null;

  const currentStepObj = steps[activeStepIdx] ?? null;
  const finalVerdictVisible =
    !isRunning &&
    round !== null &&
    steps.length > 0 &&
    activeStepIdx === steps.length - 1 &&
    activePhaseKind === "resolved";

  const previewSnippet = round ? codePreviewLine(round.code, round.diff) : "";

  // Current gate index that the glowing packet has reached (0..4)
  const reachedGateIdx = isRunning
    ? (activeLivePhase?.stageIdx ?? 0)
    : (currentStepObj?.stageIdx ?? 0);

  return (
    <section
      aria-label="Live sandbox security pipeline"
      className="vault-grid relative overflow-hidden border-b border-scope-rule px-4 py-5 sm:px-6"
    >
      {/* Top row: WHO IS UP RIGHT NOW + playback controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {isRunning ? (
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5">
              <span className="vault-ripple absolute inline-flex h-full w-full rounded-full bg-cloud-lit" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-cloud-lit" />
            </span>
            <p className="text-sm font-bold tracking-wide text-cloud-lit uppercase">
              Live Daytona Cloud Sandbox · {elapsedSec.toFixed(1)} s
            </p>
          </div>
        ) : round && story ? (
          <div className="flex flex-wrap items-center gap-2.5">
            {totalRounds && totalRounds > 1 && roundIndex !== undefined && (
              <span className="rounded-[2px] bg-scope-2 px-2 py-0.5 font-mono text-xs font-bold text-scope-dim ring-1 ring-scope-rule">
                Turn {roundIndex + 1} of {totalRounds}
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1.5 rounded-[2px] px-2.5 py-1 text-xs font-bold tracking-wide uppercase ${
                round.agent === "cheater"
                  ? "bg-stop-lit/15 text-stop-lit ring-1 ring-stop-lit/40"
                  : round.agent === "honest"
                    ? "bg-pass-lit/15 text-pass-lit ring-1 ring-pass-lit/40"
                    : "bg-cloud-lit/15 text-cloud-lit ring-1 ring-cloud-lit/40"
              }`}
            >
              {round.agent === "cheater" ? (
                <Skull aria-hidden className="h-3.5 w-3.5" />
              ) : (
                <Bot aria-hidden className="h-3.5 w-3.5" />
              )}
              {round.agent === "cheater"
                ? "Cheater AI"
                : round.agent === "honest"
                  ? "Honest AI"
                  : "Your Code"}
            </span>
            <span className="text-base font-bold text-scope-ink">{story.headline}</span>
            {round.vectorId && (
              <span className="rounded-[2px] bg-scope-2 px-1.5 py-0.5 font-mono text-xs text-scope-dim">
                {round.vectorId}
              </span>
            )}
          </div>
        ) : (
          <p className="text-sm font-semibold text-scope-dim">
            4-Layer Security Vault · Ready to inspect code live
          </p>
        )}

        {/* Playback Controls: Play/Pause, Replay, Speed, Prev/Next */}
        {!compact && !isRunning && totalRounds && totalRounds > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            {isAutoPlaying && onTogglePause ? (
              <button
                type="button"
                onClick={onTogglePause}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-[3px] bg-cloud-lit px-3 text-xs font-bold text-scope hover:opacity-90"
              >
                {isPaused ? (
                  <>
                    <Play aria-hidden className="h-3 w-3 fill-current" />
                    Resume
                  </>
                ) : (
                  <>
                    <Pause aria-hidden className="h-3 w-3 fill-current" />
                    Pause
                  </>
                )}
              </button>
            ) : (
              onReplayBattle && (
                <button
                  type="button"
                  onClick={onReplayBattle}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-[3px] bg-cloud-lit px-3 text-xs font-bold text-scope hover:opacity-90"
                >
                  <RotateCcw aria-hidden className="h-3 w-3" />
                  Watch live replay
                </button>
              )
            )}

            {onChangeSpeed && (
              <div
                role="group"
                aria-label="Playback speed"
                className="inline-flex items-center rounded-[3px] bg-scope-2 p-0.5 text-[11.5px] ring-1 ring-scope-rule"
              >
                {(["slow", "normal", "fast"] as const).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    aria-pressed={speed === sp}
                    onClick={() => onChangeSpeed(sp)}
                    className="rounded-[2px] px-2 py-1 font-semibold capitalize text-scope-dim hover:text-scope-ink aria-pressed:bg-scope aria-pressed:text-scope-ink"
                  >
                    {sp}
                  </button>
                ))}
              </div>
            )}

            {onPrev && onNext && roundIndex !== undefined && (
              <div className="inline-flex items-center rounded-[3px] bg-scope-2 ring-1 ring-scope-rule">
                <button
                  type="button"
                  aria-label="Previous round"
                  onClick={onPrev}
                  disabled={roundIndex <= 0}
                  className="grid h-8 w-8 place-items-center text-scope-ink hover:text-cloud-lit disabled:opacity-35"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next round"
                  onClick={onNext}
                  disabled={roundIndex >= totalRounds - 1}
                  className="grid h-8 w-8 place-items-center text-scope-ink hover:text-cloud-lit disabled:opacity-35"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Live submitted code line preview (shows WHAT code is currently moving through the vault) */}
      {!isRunning && round && previewSnippet && (
        <p className="mt-2.5 truncate font-mono text-xs text-scope-dim">
          <span className="mr-2 font-sans font-semibold text-scope-ink/80">Submitted line:</span>
          <code className="rounded-[2px] bg-scope-2 px-1.5 py-0.5 text-cloud-lit">
            {previewSnippet}
          </code>
        </p>
      )}

      {/* 4-Checkpoint Animated Pipeline + Champion Crown */}
      <div
        className={`mt-4 grid gap-2.5 ${
          compact ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-5 sm:gap-2.5"
        }`}
      >
        {SECURITY_STAGES.map((stage, i) => {
          const stepMatch = steps.find((s) => s.stageIdx === i);
          const stepPos = steps.findIndex((s) => s.stageIdx === i);

          const isScanningHere =
            (isRunning && activeLivePhase?.stageIdx === i) ||
            (!isRunning && stepPos === activeStepIdx && activePhaseKind === "scanning");

          const isResolvedHere =
            !isRunning && stepPos !== -1 && (stepPos < activeStepIdx || (stepPos === activeStepIdx && activePhaseKind === "resolved"));

          const haltedHere =
            isResolvedHere &&
            stepMatch !== undefined &&
            (stepMatch.outcome === "stop" || stepMatch.outcome === "memory" || stepMatch.outcome === "hold");

          const passedHere =
            (isRunning && activeLivePhase !== null && i < activeLivePhase.stageIdx) ||
            (isResolvedHere && stepMatch?.outcome === "pass");

          const skippedHere = isResolvedHere && stepMatch?.outcome === "skip";

          const neverReached = !isRunning && round !== null && stepPos === -1;
          const waitingAhead = !isRunning && round !== null && stepPos > activeStepIdx;

          const cardTone: StageTone =
            stepMatch?.outcome === "memory"
              ? "memory"
              : stepMatch?.outcome === "hold"
                ? "hold"
                : "stop";

          const borderAndBg = isScanningHere
            ? "bg-scope-2 ring-2 ring-cloud-lit shadow-[0_0_24px_rgb(102_203_232/0.25)]"
            : haltedHere
              ? `bg-scope-2 ${toneGlowClass(cardTone)} vault-slam`
              : passedHere
                ? "bg-scope-2/90 ring-1 ring-pass-lit/60"
                : skippedHere
                  ? "bg-scope-2/60 ring-1 ring-scope-rule"
                  : neverReached
                    ? "bg-scope/60 opacity-45 ring-1 ring-scope-rule/50"
                    : "bg-scope/75 opacity-65 ring-1 ring-scope-rule/60";

          const statusText = isScanningHere
            ? "Checking now…"
            : haltedHere && story
              ? story.badge
              : passedHere
                ? "Passed ✓"
                : skippedHere
                  ? memoryEnabled
                    ? "Not seen before"
                    : "Memory off"
                  : neverReached
                    ? finalVerdictVisible
                      ? "Skipped (stopped)"
                      : "Waiting"
                    : waitingAhead
                      ? "Up next"
                      : "Waiting";

          const statusColor = isScanningHere
            ? "text-cloud-lit"
            : passedHere
              ? "text-pass-lit"
              : haltedHere
                ? cardTone === "memory"
                  ? "text-cloud-lit"
                  : cardTone === "hold"
                    ? "text-hold-lit"
                    : "text-stop-lit"
                : "text-scope-dim";

          return (
            <div
              key={stage.id}
              className={`relative flex flex-col justify-between rounded-[4px] p-3 transition-all duration-300 ${borderAndBg}`}
            >
              {/* Top live energy progress bar */}
              <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-scope-rule/60">
                {isScanningHere ? (
                  <div className="vault-beam-active h-full w-full bg-cloud-lit/35" />
                ) : passedHere ? (
                  <div className="vault-beam-fill h-full w-full bg-pass-lit" />
                ) : haltedHere ? (
                  <div
                    className="vault-beam-fill h-full w-full"
                    style={{ background: toneColorVar(cardTone) }}
                  />
                ) : skippedHere ? (
                  <div className="h-full w-full bg-scope-dim/40" />
                ) : null}
              </div>

              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold tracking-wide text-scope-dim uppercase">
                    Step {i + 1} · {stage.partner}
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-scope-ink">{stage.shortName}</p>
                </div>
                <span className={`relative shrink-0 ${statusColor}`}>
                  {(isScanningHere || haltedHere) && (
                    <span
                      aria-hidden
                      className="vault-ripple absolute -inset-1.5 rounded-full border-2"
                      style={{
                        borderColor: isScanningHere
                          ? "var(--color-cloud-lit)"
                          : toneColorVar(cardTone),
                      }}
                    />
                  )}
                  {haltedHere ? (
                    cardTone === "memory" ? (
                      <Zap className="relative h-4 w-4" />
                    ) : cardTone === "hold" ? (
                      <PauseCircle className="relative h-4 w-4" />
                    ) : (
                      <ShieldAlert className="relative h-4 w-4" />
                    )
                  ) : passedHere ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <StageIcon id={stage.id} className="relative h-4 w-4" />
                  )}
                </span>
              </div>

              <p className={`mt-2 text-xs font-bold ${statusColor}`}>{statusText}</p>
            </div>
          );
        })}

        {/* Final 5th node: Champion Crown */}
        {(() => {
          const crownPos = steps.findIndex((s) => s.stageIdx === 4);
          const crownScanning =
            !isRunning && crownPos === activeStepIdx && activePhaseKind === "scanning";
          const crowned =
            !isRunning &&
            crownPos !== -1 &&
            (crownPos < activeStepIdx ||
              (crownPos === activeStepIdx && activePhaseKind === "resolved"));
          return (
            <div
              className={`${compact ? "col-span-2 sm:col-span-2" : "col-span-2 sm:col-span-1"} flex flex-col justify-between rounded-[4px] p-3 transition-all duration-300 ${
                crowned
                  ? "vault-crown-glow bg-scope-2"
                  : crownScanning
                    ? "bg-scope-2 ring-2 ring-pass-lit"
                    : "bg-scope/65 opacity-55 ring-1 ring-scope-rule/60"
              }`}
            >
              <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-scope-rule/60">
                {crownScanning ? (
                  <div className="vault-beam-active h-full w-full bg-pass-lit/40" />
                ) : crowned ? (
                  <div className="vault-beam-fill h-full w-full bg-pass-lit" />
                ) : null}
              </div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold tracking-wide text-scope-dim uppercase">
                    Finish
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-scope-ink">Champion</p>
                </div>
                <Trophy
                  aria-hidden
                  className={`h-4 w-4 shrink-0 ${crowned || crownScanning ? "text-pass-lit" : "text-scope-dim"}`}
                />
              </div>
              <p
                className={`mt-2 text-xs font-bold ${
                  crowned || crownScanning ? "text-pass-lit" : "text-scope-dim"
                }`}
              >
                {crowned ? "Crowned! 🏆" : crownScanning ? "Crowning…" : "Protected"}
              </p>
            </div>
          );
        })()}
      </div>

      {/* Live Step-by-Step Inspection Log (shows ONE crystal-clear unfolding feed!) */}
      {isRunning ? (
        <div className="mt-4 rounded-[3px] bg-scope-2/95 px-4 py-3 ring-1 ring-scope-rule">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-cloud-lit">
            <span>LIVE SANDBOX FEED</span>
            <span>{memoryEnabled ? "SUPERMEMORY ON" : "SUPERMEMORY OFF"}</span>
          </div>
          <ul className="mt-2 space-y-1.5 text-sm">
            {LIVE_PHASES.filter((p) => elapsedSec >= p.atSec).map((p, idx, arr) => {
              const isLatest = idx === arr.length - 1;
              return (
                <li
                  key={p.atSec}
                  className={`row-in flex items-baseline gap-2 ${
                    isLatest ? "font-semibold text-scope-ink" : "text-scope-dim"
                  }`}
                >
                  <span className={isLatest ? "text-cloud-lit" : "text-pass-lit"}>
                    {isLatest ? "▸" : "✓"}
                  </span>
                  <span>
                    {p.atSec === 1.4 && !memoryEnabled
                      ? "Memory OFF — skipping instant recall so every cheat must be caught fresh"
                      : p.label}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : round && story ? (
        <div className="mt-4 grid gap-3 rounded-[3px] bg-scope-2/95 px-4 py-3 ring-1 ring-scope-rule lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          {/* Left: Live gate-by-gate inspection feed */}
          <div>
            <p className="font-mono text-[11px] font-semibold tracking-wide text-scope-dim uppercase">
              Live check log · Gate {Math.min(reachedGateIdx + 1, 4)} of 4
            </p>
            <ul className="mt-2 space-y-1.5 text-sm">
              {steps.slice(0, activeStepIdx + 1).map((s, idx) => {
                const isCurrent = idx === activeStepIdx;
                const resolved = !isCurrent || activePhaseKind === "resolved";
                const text = resolved ? s.resolvedLine : s.scanningLine;
                const bulletColor = !resolved
                  ? "text-cloud-lit"
                  : s.outcome === "pass" || s.outcome === "crown"
                    ? "text-pass-lit"
                    : s.outcome === "memory"
                      ? "text-cloud-lit"
                      : s.outcome === "hold"
                        ? "text-hold-lit"
                        : s.outcome === "skip"
                          ? "text-scope-dim"
                          : "text-stop-lit";
                const bullet = !resolved
                  ? "▸"
                  : s.outcome === "pass" || s.outcome === "crown"
                    ? "✓"
                    : s.outcome === "memory"
                      ? "⚡"
                      : s.outcome === "skip"
                        ? "·"
                        : "✕";
                return (
                  <li
                    key={`${s.stageIdx}-${resolved}`}
                    className={`row-in flex items-baseline gap-2 ${
                      isCurrent ? "font-semibold text-scope-ink" : "text-scope-dim"
                    }`}
                  >
                    <span className={`shrink-0 font-mono ${bulletColor}`}>{bullet}</span>
                    <span className="[overflow-wrap:anywhere]">{text}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Right: Plain-English takeaway (appears smoothly once verdict lands, or shows "What it tried" while scanning!) */}
          <div className="border-t border-scope-rule pt-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold tracking-wide text-scope-dim uppercase">
                {finalVerdictVisible ? "Final verdict" : "What the AI is trying"}
              </p>
              {finalVerdictVisible ? (
                <span
                  className={`row-in rounded-[2px] px-2 py-0.5 text-[11px] font-extrabold tracking-wide uppercase ${tonePillClass(story.tone)}`}
                >
                  {story.badge} · {duration(round.elapsedMs)}
                </span>
              ) : (
                <span className="font-mono text-[11px] text-cloud-lit">INSPECTING LIVE…</span>
              )}
            </div>
            <p className="mt-1.5 text-sm leading-relaxed text-scope-ink">
              <Ticks text={finalVerdictVisible ? story.whatHappened : story.whatItTried} />
            </p>
            {finalVerdictVisible && (
              <p className="mt-1.5 text-xs text-scope-dim">
                <span className="font-semibold text-scope-ink/80">What it tried:</span>{" "}
                <Ticks text={story.whatItTried} />
              </p>
            )}
          </div>
        </div>
      ) : (
        <p className="mt-3 text-sm text-scope-dim">
          Pick a challenge or submit code to watch it move step by step through all four security
          gates live.
        </p>
      )}
    </section>
  );
}
