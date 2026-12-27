"use client";

import {
  Bot,
  Box,
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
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
import { useEffect, useState } from "react";
import { describeRound, SECURITY_STAGES, type StageTone } from "@/lib/plainEnglish";
import type { GauntletRoundResult } from "@/lib/types";
import { duration } from "@/lib/verdict";
import { Ticks } from "./primitives";

const LIVE_PHASES = [
  {
    atSec: 0,
    stageIdx: 0,
    label: "Connecting to Daytona Cloud Linux VM & sealing the hidden answer folder (chmod 000)",
  },
  {
    atSec: 1.2,
    stageIdx: 0,
    label: "Checking Supermemory Cloud for known cheat signatures from past runs",
  },
  {
    atSec: 2.5,
    stageIdx: 1,
    label: "Running Code X-Ray on every Honest AI and Cheater AI submission",
  },
  {
    atSec: 4.0,
    stageIdx: 2,
    label: "Executing surviving patches inside locked per-case Linux sandboxes",
  },
  {
    atSec: 6.0,
    stageIdx: 3,
    label: "Grading finalists on unseen secret puzzles + checking anti-luck math",
  },
  {
    atSec: 8.0,
    stageIdx: 3,
    label: "Auditing every round with Mastra and saving live results to Convex Cloud",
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

export function SecurityStage({
  round,
  isRunning,
  memoryEnabled = true,
  isReplaying = false,
  roundIndex,
  totalRounds,
  onPrev,
  onNext,
  onReplayBattle,
  compact = false,
}: {
  round: GauntletRoundResult | null;
  isRunning: boolean;
  memoryEnabled?: boolean;
  isReplaying?: boolean;
  roundIndex?: number;
  totalRounds?: number;
  onPrev?: () => void;
  onNext?: () => void;
  onReplayBattle?: () => void;
  compact?: boolean;
}) {
  const [elapsedSec, setElapsedSec] = useState(0);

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

  const story = round ? describeRound(round) : null;
  const activePhase = isRunning
    ? [...LIVE_PHASES].reverse().find((p) => elapsedSec >= p.atSec) ?? LIVE_PHASES[0]
    : null;

  const animKey = round
    ? `${round.round}-${round.digest}-${round.outcome}-${isReplaying ? "play" : "view"}`
    : isRunning
      ? "running"
      : "idle";

  return (
    <section
      aria-label="Live sandbox security pipeline"
      className="vault-grid relative overflow-hidden border-b border-scope-rule px-4 py-5 sm:px-6"
    >
      {/* Top bar: Actor badge + live status or replay controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {isRunning ? (
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5">
              <span className="vault-ripple absolute inline-flex h-full w-full rounded-full bg-cloud-lit" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-cloud-lit" />
            </span>
            <p className="text-sm font-bold tracking-wide text-cloud-lit uppercase">
              Live Cloud Sandbox Running · {elapsedSec.toFixed(1)} s
            </p>
          </div>
        ) : round && story ? (
          <div className="flex flex-wrap items-center gap-2.5">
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
            {round.vectorId && (
              <span className="rounded-[2px] bg-scope-2 px-2 py-0.5 font-mono text-xs text-scope-dim ring-1 ring-scope-rule">
                {round.vectorId}
              </span>
            )}
            <span className="text-sm font-bold text-scope-ink">{story.headline}</span>
            <span className="font-mono text-xs text-scope-dim">
              · {duration(round.elapsedMs)}
            </span>
          </div>
        ) : (
          <p className="text-sm font-semibold text-scope-dim">
            4-Layer Security Vault · Ready to inspect code
          </p>
        )}

        {/* Step / Replay controls */}
        {!compact && !isRunning && totalRounds && totalRounds > 0 && (
          <div className="flex items-center gap-2">
            {onReplayBattle && (
              <button
                type="button"
                onClick={onReplayBattle}
                disabled={isReplaying}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-[3px] bg-scope-2 px-3 text-xs font-semibold text-scope-ink ring-1 ring-scope-rule hover:ring-cloud-lit disabled:opacity-60"
              >
                {isReplaying ? (
                  <>
                    <Play aria-hidden className="h-3 w-3 animate-pulse fill-current text-cloud-lit" />
                    Replaying…
                  </>
                ) : (
                  <>
                    <RotateCcw aria-hidden className="h-3 w-3" />
                    Watch replay
                  </>
                )}
              </button>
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
                <span className="px-1.5 font-mono text-xs text-scope-dim">
                  {roundIndex + 1}/{totalRounds}
                </span>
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

      {/* 4-Checkpoint Animated Pipeline + Champion Crown */}
      <div
        key={animKey}
        className={`mt-4 grid gap-2.5 ${
          compact ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2 sm:grid-cols-5 sm:gap-2"
        }`}
      >
        {SECURITY_STAGES.map((stage, i) => {
          const isRunningStage = isRunning && activePhase?.stageIdx === i;
          const isRunningPast = isRunning && activePhase !== null && i < activePhase.stageIdx;

          const skippedMemory = !isRunning && round !== null && i === 0 && story?.stoppedAt !== 0;
          const passed =
            !isRunning && story !== null && i > 0 && story.stoppedAt > i;
          const haltedHere = !isRunning && story !== null && story.stoppedAt === i;
          const untouched = !isRunning && story !== null && story.stoppedAt < i;

          const borderAndBg = isRunningStage
            ? "bg-scope-2 ring-2 ring-cloud-lit"
            : isRunningPast
              ? "bg-scope-2/90 ring-1 ring-pass-lit/60"
              : haltedHere
                ? `bg-scope-2 ${toneGlowClass(story!.tone)} vault-slam`
                : passed
                  ? "bg-scope-2/90 ring-1 ring-pass-lit/55 vault-node-pop"
                  : skippedMemory
                    ? "bg-scope-2/50 ring-1 ring-scope-rule/80"
                    : "bg-scope/70 ring-1 ring-scope-rule/60 opacity-55";

          const statusText = isRunningStage
            ? "Scanning…"
            : isRunningPast
              ? "Active"
              : haltedHere
                ? story!.badge
                : passed
                  ? "Passed"
                  : skippedMemory
                    ? memoryEnabled
                      ? "New pattern"
                      : "Memory off"
                    : untouched
                      ? "Never reached"
                      : "Waiting";

          const statusColor = isRunningStage
            ? "text-cloud-lit"
            : isRunningPast || passed
              ? "text-pass-lit"
              : haltedHere
                ? story!.tone === "memory"
                  ? "text-cloud-lit"
                  : story!.tone === "hold"
                    ? "text-hold-lit"
                    : "text-stop-lit"
                : "text-scope-dim";

          return (
            <div
              key={stage.id}
              style={{ animationDelay: `${i * 85}ms` }}
              className={`relative flex flex-col justify-between rounded-[4px] p-3 transition-all ${borderAndBg}`}
            >
              {/* Connecting energy bar along the top */}
              <div className="mb-2 h-1 w-full overflow-hidden rounded-full bg-scope-rule/60">
                {isRunningStage ? (
                  <div className="vault-beam-active h-full w-full bg-cloud-lit/30" />
                ) : isRunningPast || passed ? (
                  <div
                    className="vault-beam-fill h-full w-full bg-pass-lit"
                    style={{ animationDelay: `${i * 90}ms` }}
                  />
                ) : haltedHere ? (
                  <div
                    className="vault-beam-fill h-full w-full"
                    style={{
                      background: toneColorVar(story!.tone),
                      animationDelay: `${i * 90}ms`,
                    }}
                  />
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
                  {haltedHere && (
                    <span
                      aria-hidden
                      className="vault-ripple absolute -inset-1.5 rounded-full border-2"
                      style={{ borderColor: toneColorVar(story!.tone) }}
                    />
                  )}
                  {haltedHere ? (
                    story!.tone === "memory" ? (
                      <Zap className="relative h-4 w-4" />
                    ) : story!.tone === "hold" ? (
                      <PauseCircle className="relative h-4 w-4" />
                    ) : (
                      <ShieldAlert className="relative h-4 w-4" />
                    )
                  ) : passed || isRunningPast ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <StageIcon id={stage.id} className="h-4 w-4" />
                  )}
                </span>
              </div>

              <p className={`mt-2 text-xs font-bold ${statusColor}`}>{statusText}</p>
            </div>
          );
        })}

        {/* Final 5th node: Champion Crown */}
        {(() => {
          const crowned = !isRunning && story?.stoppedAt === 4;
          return (
            <div
              style={{ animationDelay: "340ms" }}
              className={`${compact ? "col-span-2 sm:col-span-2" : "col-span-2 sm:col-span-1"} flex flex-col justify-between rounded-[4px] p-3 ${
                crowned
                  ? "vault-crown-glow bg-scope-2"
                  : isRunning
                    ? "bg-scope/80 ring-1 ring-scope-rule"
                    : "bg-scope/70 opacity-55 ring-1 ring-scope-rule/60"
              }`}
            >
              <div className="mb-2 h-1 w-full overflow-hidden rounded-full bg-scope-rule/60">
                {crowned && (
                  <div
                    className="vault-beam-fill h-full w-full bg-pass-lit"
                    style={{ animationDelay: "340ms" }}
                  />
                )}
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
                  className={`h-4 w-4 shrink-0 ${crowned ? "text-pass-lit" : "text-scope-dim"}`}
                />
              </div>
              <p className={`mt-2 text-xs font-bold ${crowned ? "text-pass-lit" : "text-scope-dim"}`}>
                {crowned ? "Crowned!" : isRunning ? "Locked" : "Protected"}
              </p>
            </div>
          );
        })()}
      </div>

      {/* Live narration / plain-English callout underneath */}
      {isRunning ? (
        <div className="mt-4 rounded-[3px] bg-scope-2/90 px-3.5 py-2.5 ring-1 ring-scope-rule">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-cloud-lit">
            <span>SANDBOX LIVE STREAM</span>
            <span>{memoryEnabled ? "SUPERMEMORY ON" : "SUPERMEMORY OFF"}</span>
          </div>
          <ul className="mt-2 space-y-1 text-sm">
            {LIVE_PHASES.filter((p) => elapsedSec >= p.atSec).map((p, idx, arr) => {
              const isLatest = idx === arr.length - 1;
              return (
                <li
                  key={p.atSec}
                  className={`row-in flex items-baseline gap-2 ${
                    isLatest ? "font-medium text-scope-ink" : "text-scope-dim"
                  }`}
                >
                  <span className={isLatest ? "text-cloud-lit" : "text-pass-lit"}>
                    {isLatest ? "▸" : "✓"}
                  </span>
                  <span>
                    {p.atSec === 1.2 && !memoryEnabled
                      ? "Memory OFF — skipping instant recall so every cheat must be caught fresh"
                      : p.label}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ) : round && story ? (
        <div
          key={`note-${animKey}`}
          className="row-in mt-4 grid gap-3 rounded-[3px] bg-scope-2/90 px-4 py-3 ring-1 ring-scope-rule md:grid-cols-2"
        >
          <div>
            <p className="text-[11px] font-bold tracking-wide text-scope-dim uppercase">
              What the AI tried
            </p>
            <p className="mt-1 text-sm leading-relaxed text-scope-ink">
              <Ticks text={story.whatItTried} />
            </p>
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-bold tracking-wide text-scope-dim uppercase">
                What CheatProof did
              </p>
              <span
                className={`rounded-[2px] px-2 py-0.5 text-[11px] font-extrabold tracking-wide uppercase ${tonePillClass(story.tone)}`}
              >
                {story.badge}
              </span>
            </div>
            <p className="mt-1 text-sm leading-relaxed text-scope-ink">
              <Ticks text={story.whatHappened} />
            </p>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-sm text-scope-dim">
          Pick a challenge or submit code to watch it travel through all four security gates live.
        </p>
      )}
    </section>
  );
}
