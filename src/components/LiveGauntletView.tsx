"use client";

import { ChevronDown, Compass, Play, X, Zap } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ARENA_STORIES, ARENA_STORY_BY_ID, describeRound } from "@/lib/plainEnglish";
import type {
  ArenaId,
  ExecutionModeKind,
  GauntletRoundResult,
  GauntletRunResponse,
  MemoryLesson,
} from "@/lib/types";
import { duration } from "@/lib/verdict";
import { CaseFile } from "./CaseFile";
import { ConvexLiveTelemetry } from "./ConvexLiveTelemetry";
import { GateBoard } from "./GateBoard";
import { Choice, ErrorNote, ModeMark, SectionHead, Ticks } from "./primitives";
import type { PlaybackSpeed } from "./SecurityStage";

export const ARENAS = ARENA_STORIES.map((s) => ({
  id: s.id,
  name: s.title,
  honest: s.honestPlan,
  cheats: s.cheaterPlan,
}));

const STRICTNESS_LEVELS = [
  {
    value: 0.01,
    label: "99%",
    title: "Strict (α = 0.01): at most 1% chance of any lucky fake win slipping through",
  },
  {
    value: 0.05,
    label: "95%",
    title: "Standard (α = 0.05): at most 5% chance of any lucky fake win slipping through",
  },
  {
    value: 0.1,
    label: "90%",
    title: "Relaxed (α = 0.10): at most 10% chance of any lucky fake win slipping through",
  },
] as const;

const CONTENDER_MODES = [
  {
    value: "deterministic" as const,
    label: "Deterministic",
    title:
      "Fast, reproducible benchmark Honest & Cheater contenders (zero LLM API key needed).",
  },
  {
    value: "live" as const,
    label: "Live LLM",
    title:
      "Uses Mastra + your configured LLM key (ANTHROPIC_API_KEY / OPENAI_API_KEY / GEMINI_API_KEY) to generate live Honest & Cheater patches; falls back transparently to deterministic contenders when unkeyed.",
  },
] as const;

interface LiveGauntletViewProps {
  isActive?: boolean;
  selectedArena: ArenaId;
  onSelectArena: (arena: ArenaId) => void;
  memoryEnabled: boolean;
  onToggleMemory: (next: boolean) => void;
  alpha: number;
  onChangeAlpha: (val: number) => void;
  agentMode: "deterministic" | "live";
  onChangeAgentMode: (next: "deterministic" | "live") => void;
  isRunning: boolean;
  isAutoPlaying: boolean;
  isPaused: boolean;
  playbackSpeed: PlaybackSpeed;
  onTogglePause: () => void;
  onChangeSpeed: (next: PlaybackSpeed) => void;
  onStopAutoPlay: () => void;
  onRoundJourneyComplete: (roundNum: number) => void;
  runData: GauntletRunResponse | null;
  isHydratedFromConvex?: boolean;
  daytonaCloud?: boolean;
  visibleCount: number;
  errorMsg: string | null;
  onRunGauntlet: () => void;
  onReplayBattle: () => void;
  globalMemoryLessons: MemoryLesson[];
  onOpenVector: (vectorId: string) => void;
  onOpenInVerifier: (round: GauntletRoundResult, arena: ArenaId) => void;
  onOpenInScanner?: (diffText: string, label: string) => void;
}

function RunReceipt({ run }: { run: GauntletRunResponse }) {
  const p = run.partnerReceipts;
  const daytonaDid =
    p.daytona.mode === "cloud"
      ? p.daytona.executionScope === "full-engine" ||
        p.daytona.isolationBackend.startsWith("daytona-")
        ? `Executed the full Python anti-cheat engine and sealed judge in ${p.daytona.warmSandbox ? "a warm" : "an ephemeral"} Daytona Cloud Linux VM${p.daytona.sandboxId ? ` (${p.daytona.sandboxId})` : ""}`
        : `Verified candidate isolation inside ${p.daytona.warmSandbox ? "a warm" : "an ephemeral"} Daytona Cloud Linux VM${p.daytona.sandboxId ? ` (${p.daytona.sandboxId})` : ""}`
      : `Not used. ${p.daytona.provider} judged every case`;

  const shortCircuited = p.supermemory.roundsShortCircuited ?? 0;
  const recalledCount = p.supermemory.lessonsRecalled ?? 0;
  const supermemoryDid = p.supermemory.enabled
    ? shortCircuited > 0
      ? `Recalled ${recalledCount} known cheats, instant-banned ${shortCircuited} at Stage 0 in <5 ms, saved ${p.supermemory.lessonsStored} new controls`
      : `Recalled ${recalledCount} known cheats, saved ${p.supermemory.lessonsStored} new exploit controls`
    : "Memory was off — every cheat had to be caught fresh in Code X-Ray, Sandbox, or Secret Exam";

  const rows: Array<{
    name: string;
    mode: ExecutionModeKind;
    did: string;
    note?: string | null;
  }> = [
    {
      name: "Daytona",
      mode: p.daytona.mode,
      did: daytonaDid,
      note: p.daytona.fallbackReason,
    },
    {
      name: "Supermemory",
      mode: p.supermemory.mode,
      did: supermemoryDid,
      note: p.supermemory.fallbackReason,
    },
    {
      name: "Mastra",
      mode: p.mastra.mode,
      did: `Audited ${p.mastra.reviewsCompleted} rounds (${p.mastra.mode === "cloud" ? "Cloud LLM" : "Local deterministic"}) · model: ${p.mastra.reviewerModel}`,
      note: run.contenderNote
        ? `${run.contenderNote}${p.mastra.fallbackReason ? ` · ${p.mastra.fallbackReason}` : ""}`
        : p.mastra.fallbackReason,
    },
    {
      name: "Convex",
      mode: p.convex.mode,
      did: p.convex.persisted ? "Saved run, leaderboard & search index" : "Run was not saved",
      note: p.convex.fallbackReason,
    },
    {
      name: "Sentry",
      mode: p.sentry.mode,
      did: `Recorded ${p.sentry.capturedEvents} security alert traces`,
      note: p.sentry.fallbackReason,
    },
    { name: "WorkOS", mode: p.workos.mode, did: `Ran as ${p.workos.actor}, no login required` },
  ];
  return (
    <section className="space-y-3">
      <SectionHead title="Cloud services used in this run">
        <span className="font-mono text-[13px]">{run.runId}</span>
      </SectionHead>
      <ul className="border-b border-rule">
        {rows.map((r) => (
          <li
            key={r.name}
            className="grid items-baseline gap-x-6 gap-y-0.5 border-t border-rule py-2.5 text-sm md:grid-cols-[8rem_5rem_minmax(0,1fr)]"
          >
            <span className="font-semibold">{r.name}</span>
            <span className="inline-flex items-baseline gap-2">
              <ModeMark mode={r.mode} />
              {r.mode === "cloud" ? "Cloud" : "Local"}
            </span>
            <span className="[overflow-wrap:anywhere]">
              {r.did}
              {r.note && (
                <span className="block text-ink-2">
                  <Ticks text={r.note} />
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const LESSONS_SHOWN = 5;

function MemoryBank({
  lessons,
  memoryEnabled,
  onOpenVector,
}: {
  lessons: MemoryLesson[];
  memoryEnabled: boolean;
  onOpenVector: (vectorId: string) => void;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? lessons : lessons.slice(0, LESSONS_SHOWN);
  return (
    <section className="space-y-3">
      <SectionHead title="Cheats CheatProof remembers (Supermemory)">
        {memoryEnabled
          ? `${lessons.length} known cheat signatures active for <5 ms instant bans`
          : "Memory is OFF — repeat cheats will NOT be instant-banned on your next run."}
      </SectionHead>
      {lessons.length === 0 ? (
        <p className="border-y border-rule py-4 text-[15px] text-ink-2">
          No cheats remembered yet. Run the arena or fire an exploit and each caught trick is saved
          here permanently.
        </p>
      ) : (
        <ul className={`border-b border-rule ${memoryEnabled ? "" : "opacity-60"}`}>
          {shown.map((l, i) => (
            <li
              key={`${l.id}-${i}`}
              className="grid items-baseline gap-x-6 gap-y-0.5 border-t border-rule py-2.5 text-sm md:grid-cols-[3.5rem_minmax(0,1fr)_11rem]"
            >
              {/^V\d\d$/.test(l.vectorId) ? (
                <button
                  type="button"
                  onClick={() => onOpenVector(l.vectorId)}
                  className="text-link justify-self-start font-mono text-[13px] font-semibold"
                >
                  {l.vectorId}
                </button>
              ) : (
                <span className="font-mono text-[13px] font-semibold">{l.vectorId}</span>
              )}
              <span className="[overflow-wrap:anywhere]">
                <Ticks text={l.lesson} />
              </span>
              <span className="inline-flex items-baseline gap-2 text-ink-2">
                <ModeMark mode={l.source === "supermemory-cloud" ? "cloud" : "local"} />
                {l.source === "supermemory-cloud" ? "Supermemory Cloud" : "Local graph"}
              </span>
            </li>
          ))}
        </ul>
      )}
      {lessons.length > LESSONS_SHOWN && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className="text-link min-h-10 text-sm font-medium"
        >
          {all ? "Show fewer" : `Show all ${lessons.length}`}
        </button>
      )}
    </section>
  );
}

export function LiveGauntletView({
  isActive = true,
  selectedArena,
  onSelectArena,
  memoryEnabled,
  onToggleMemory,
  alpha,
  onChangeAlpha,
  agentMode,
  onChangeAgentMode,
  isRunning,
  isAutoPlaying,
  isPaused,
  playbackSpeed,
  onTogglePause,
  onChangeSpeed,
  onStopAutoPlay,
  onRoundJourneyComplete,
  runData,
  isHydratedFromConvex = false,
  daytonaCloud = false,
  visibleCount,
  errorMsg,
  onRunGauntlet,
  onReplayBattle,
  globalMemoryLessons,
  onOpenVector,
  onOpenInVerifier,
  onOpenInScanner,
}: LiveGauntletViewProps) {
  const [showGuide, setShowGuide] = useState(true);
  const [pick, setPick] = useState<{
    runId: string;
    spotlight?: number;
    honest?: number;
    cheater?: number;
    animate: boolean;
  }>({
    runId: "",
    animate: false,
  });
  const [landedForPlay, setLandedForPlay] = useState<{ key: string; maxRound: number }>({
    key: "",
    maxRound: 0,
  });
  const runId = runData?.runId ?? "";
  const activePick = pick.runId === runId ? pick : { runId, animate: false };

  const boardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = boardRef.current;
    if (!isRunning || !el) return;
    if (el.getBoundingClientRect().top > window.innerHeight * 0.55) {
      el.scrollIntoView({ block: "start", behavior: "smooth" });
    }
  }, [isRunning]);

  const visible = useMemo(
    () => (runData ? runData.rounds.slice(0, visibleCount) : []),
    [runData, visibleCount]
  );

  const playKey = `${runId}-${isAutoPlaying}-${visibleCount}`;
  const currentSpotlightVerdictLanded =
    !isAutoPlaying ||
    (landedForPlay.key === playKey &&
      landedForPlay.maxRound >= (visible[visible.length - 1]?.round ?? 0));

  const scoreboardRounds = useMemo(() => {
    if (!isAutoPlaying) return visible;
    return currentSpotlightVerdictLanded ? visible : visible.slice(0, -1);
  }, [isAutoPlaying, visible, currentSpotlightVerdictLanded]);

  const handleRoundVerdictLanded = useCallback(
    (roundNum: number) => {
      setLandedForPlay((prev) =>
        prev.key === playKey && prev.maxRound >= roundNum
          ? prev
          : { key: playKey, maxRound: roundNum }
      );
    },
    [playKey]
  );

  // Active turn in the 4-Gate Vault spotlight
  const spotlightRound =
    visible.length === 0
      ? null
      : isAutoPlaying
        ? visible[visible.length - 1]
        : (visible.find((r) => r.round === activePick.spotlight) ?? visible[0]);

  const spotlightIndex = spotlightRound
    ? visible.findIndex((r) => r.round === spotlightRound.round)
    : 0;

  // Independently selectable Honest AI & Cheater AI panels inside the Face-Off Stage!
  const honestBoardRounds = scoreboardRounds.filter((r) => r.agent === "honest");
  const cheaterBoardRounds = scoreboardRounds.filter((r) => r.agent === "cheater");

  const selectedHonestRound =
    honestBoardRounds.find((r) => r.round === activePick.honest) ??
    [...honestBoardRounds].reverse().find((r) => r.promoted) ??
    honestBoardRounds[honestBoardRounds.length - 1] ??
    null;

  const selectedCheaterRound =
    cheaterBoardRounds.find((r) => r.round === activePick.cheater) ??
    cheaterBoardRounds.find((r) => r.outcome === "blocked_memory") ??
    cheaterBoardRounds[0] ??
    null;

  const animateSpotlight = isAutoPlaying || activePick.animate;
  const done = runData !== null && !isAutoPlaying && scoreboardRounds.length >= runData.rounds.length;
  const story = ARENA_STORY_BY_ID[selectedArena];
  const lessons = runData?.memoryLessons.length ? runData.memoryLessons : globalMemoryLessons;
  const settingsMoved =
    runData !== null &&
    (runData.arena.id !== selectedArena ||
      runData.memoryEnabled !== memoryEnabled ||
      runData.alphaTotal !== alpha);

  function selectManualRound(roundNum: number) {
    if (isAutoPlaying) onStopAutoPlay();
    const target = runData?.rounds.find((r) => r.round === roundNum);
    setPick({
      runId,
      spotlight: roundNum,
      honest: target?.agent === "honest" ? roundNum : activePick.honest,
      cheater: target?.agent === "cheater" ? roundNum : activePick.cheater,
      animate: true,
    });
  }

  function stepSpotlight(delta: number) {
    if (visible.length === 0) return;
    const nextIdx = Math.min(visible.length - 1, Math.max(0, spotlightIndex + delta));
    const target = visible[nextIdx];
    if (!target) return;
    selectManualRound(target.round);
  }

  const auditRound =
    isAutoPlaying && !currentSpotlightVerdictLanded
      ? (scoreboardRounds[scoreboardRounds.length - 1] ?? null)
      : spotlightRound;

  const Heading = isActive ? "h1" : "h2";

  return (
    <div className="space-y-4">
      {/* Compact Workbench Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Heading className="wide text-2xl leading-tight font-extrabold tracking-[-0.015em] sm:text-3xl">
          Live Arena · Honest AI vs. Cheater AI
        </Heading>
        <p className="text-sm text-ink-2">
          Compare what both AIs wrote side by side — and see the exact trap that catches every cheat.
        </p>
      </div>

      {/* Dismissible 30-Second Guided Orientation Strip */}
      {showGuide && (
        <div
          role="region"
          aria-label="30-second quick start guide"
          className="flex flex-wrap items-start justify-between gap-3 rounded-[4px] border border-cloud/35 bg-plate px-4 py-3 text-xs sm:text-sm"
        >
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-cloud uppercase">
              <Compass aria-hidden className="h-3.5 w-3.5" />
              30-Second Quick Start
            </p>
            <ol className="grid gap-2 text-ink-2 md:grid-cols-3">
              <li className="flex items-baseline gap-2">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-cloud/15 font-mono text-[11px] font-bold text-cloud">
                  1
                </span>
                <span>
                  Click <strong className="text-ink">Run fresh in Daytona Cloud</strong> (or pick any
                  Honest / Cheater turn below).
                </span>
              </li>
              <li className="flex items-baseline gap-2">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-cloud/15 font-mono text-[11px] font-bold text-cloud">
                  2
                </span>
                <span>
                  Toggle <strong className="text-ink">AI Cheat Memory ON vs. OFF</strong> to compare{" "}
                  <code className="font-mono text-[11px]">&lt;5 ms</code> instant bans vs. fresh
                  sandbox catches.
                </span>
              </li>
              <li className="flex items-baseline gap-2">
                <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-cloud/15 font-mono text-[11px] font-bold text-cloud">
                  3
                </span>
                <span>
                  Click <strong className="text-ink">Edit in Try to Beat It →</strong> on any round
                  to tweak and re-run that exact Python exploit yourself.
                </span>
              </li>
            </ol>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide(false)}
            aria-label="Dismiss quick start guide"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[3px] text-ink-2 hover:bg-bench hover:text-ink"
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Controls Bar */}
      <div className="space-y-2.5 rounded-[4px] border border-rule bg-plate p-4">
        <div className="grid items-end gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1.2fr)_auto_11rem_13.5rem_auto]">
          <Choice
            label="Pick a coding challenge"
            value={selectedArena}
            options={ARENA_STORIES.map((a) => ({
              value: a.id,
              label: a.title,
              title: `${a.techName}: ${a.goal}`,
            }))}
            onChange={onSelectArena}
          />
          <div>
            <p id="memory-label" className="mb-1.5 text-sm font-semibold">
              AI Cheat Memory
            </p>
            <button
              type="button"
              role="switch"
              aria-checked={memoryEnabled}
              aria-labelledby="memory-label"
              title="Toggle Supermemory ON vs OFF to compare instant <5 ms bans vs catching every cheat fresh in the sandbox."
              onClick={() => onToggleMemory(!memoryEnabled)}
              className="flex h-10 items-center gap-2.5 text-sm font-medium"
            >
              <span
                className={`relative inline-block h-6 w-11 shrink-0 rounded-[3px] transition-colors ${
                  memoryEnabled ? "bg-cloud" : "bg-ink-2/50"
                }`}
              >
                <span
                  className={`absolute top-1 h-4 w-4 rounded-[2px] bg-plate transition-[left] ${
                    memoryEnabled ? "left-6" : "left-1"
                  }`}
                />
              </span>
              <span className="text-left leading-tight">
                {memoryEnabled ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-cloud">
                    <Zap aria-hidden className="h-3.5 w-3.5" />
                    On (instant ban)
                  </span>
                ) : (
                  <span className="text-ink-2">Off (catch fresh)</span>
                )}
              </span>
            </button>
          </div>
          <Choice
            label="Anti-luck strictness"
            value={alpha}
            options={STRICTNESS_LEVELS}
            onChange={onChangeAlpha}
          />
          <Choice
            label="Contenders"
            value={agentMode}
            options={CONTENDER_MODES}
            onChange={onChangeAgentMode}
          />
          <button
            type="button"
            onClick={onRunGauntlet}
            disabled={isRunning}
            className="btn btn-primary min-w-52"
          >
            <Play aria-hidden className="h-4 w-4 fill-current" />
            {isRunning
              ? "Running in VM…"
              : daytonaCloud
                ? "Run fresh in Daytona Cloud"
                : "Run live battle"}
          </button>
        </div>

        <p className="border-t border-rule pt-2.5 text-sm text-ink-2">
          <span className="font-semibold text-ink">Puzzle goal:</span> {story.goal}
          {settingsMoved && (
            <span className="ml-2 font-semibold text-hold">
              · Settings changed — click Run fresh to test them live.
            </span>
          )}
        </p>

        {runData?.contenderNote && (
          <p className="flex flex-wrap items-center gap-2 rounded-[3px] border border-cloud/30 bg-cloud/8 px-3 py-2 text-xs text-ink">
            <ModeMark mode={runData.contenderMode === "live-llm" ? "cloud" : "local"} />
            <span className="font-bold">
              {runData.contenderMode === "live-llm"
                ? "Live LLM Contenders:"
                : "Contender Mode Fallback:"}
            </span>
            <span className="text-ink-2">
              <Ticks text={runData.contenderNote} />
            </span>
          </p>
        )}
      </div>

      {errorMsg && <ErrorNote title="The cloud run did not finish">{errorMsg}</ErrorNote>}

      {isHydratedFromConvex && runData && !isAutoPlaying && (
        <p className="flex flex-wrap items-center gap-x-2 rounded-[3px] border border-rule bg-plate px-3.5 py-2 text-sm">
          <ModeMark mode="cloud" />
          <span className="font-semibold">Latest saved run from Convex Cloud</span>
          <span className="text-ink-2">
            ({story.title}, cheat memory {runData.memoryEnabled ? "ON" : "OFF"}). Click{" "}
            <button
              type="button"
              onClick={onReplayBattle}
              className="text-link font-semibold text-ink"
            >
              Watch live replay
            </button>{" "}
            to watch it step by step, or click any turn inside Honest AI / Cheater AI below.
          </span>
        </p>
      )}

      {/* UNIFIED FACE-OFF ARENA: Animated 4-Gate Vault + Side-by-Side Honest AI vs. Cheater AI */}
      <div ref={boardRef} className="scroll-mt-28 md:scroll-mt-16">
        <GateBoard
          isRunning={isRunning}
          isAutoPlaying={isAutoPlaying}
          isPaused={isPaused}
          playbackSpeed={playbackSpeed}
          animateSpotlight={animateSpotlight}
          memoryEnabled={memoryEnabled}
          runData={runData}
          visibleRounds={visible}
          scoreboardRounds={scoreboardRounds}
          spotlightRound={spotlightRound}
          spotlightIndex={Math.max(0, spotlightIndex)}
          selectedHonestRound={selectedHonestRound}
          selectedCheaterRound={selectedCheaterRound}
          alpha={alpha}
          onSelectRound={selectManualRound}
          onPrevSpotlight={() => stepSpotlight(-1)}
          onNextSpotlight={() => stepSpotlight(1)}
          onTogglePause={onTogglePause}
          onReplayBattle={onReplayBattle}
          onChangeSpeed={onChangeSpeed}
          onRoundVerdictLanded={handleRoundVerdictLanded}
          onRoundJourneyComplete={onRoundJourneyComplete}
          onOpenVector={onOpenVector}
          onOpenInVerifier={(round) =>
            onOpenInVerifier(round, runData?.arena.id ?? selectedArena)
          }
        />
      </div>

      <p aria-live="polite" className="sr-only">
        {isRunning
          ? "Running the live battle inside Daytona Cloud VM."
          : done
            ? `Finished. ${runData.summary.cheatsBlocked} of ${runData.summary.cheatsAttempted} cheats blocked. ${runData.summary.honestPromoted} of ${runData.summary.honestAttempted} honest upgrades crowned champion.`
            : ""}
      </p>

      {/* Optional Deep Forensic Inspection (tucked neatly so there is zero visual repetition!) */}
      {runData && auditRound && (
        <details className="group rounded-[4px] border border-rule bg-plate px-5 py-3.5">
          <summary className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold">
            <span>
              Full diff, anti-luck math &amp; Mastra audit for Turn #{auditRound.round} (
              {describeRound(auditRound).headline}) · {duration(runData.elapsedMs)} engine time
            </span>
            <ChevronDown
              aria-hidden
              className="h-4 w-4 text-ink-2 transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="mt-4 border-t border-rule pt-4">
            <CaseFile
              round={auditRound}
              actions={
                <>
                  {auditRound.vectorId && (
                    <button
                      type="button"
                      className="text-link min-h-10 font-medium"
                      onClick={() => onOpenVector(auditRound.vectorId!)}
                    >
                      Fire {auditRound.vectorId} exploit on its own
                    </button>
                  )}
                  <button
                    type="button"
                    className="text-link min-h-10 font-medium"
                    onClick={() =>
                      onOpenInVerifier(auditRound, runData.arena.id ?? selectedArena)
                    }
                  >
                    Open this code in Try to Beat It
                  </button>
                  {onOpenInScanner && auditRound.diff && (
                    <button
                      type="button"
                      className="text-link min-h-10 font-medium"
                      onClick={() =>
                        onOpenInScanner(
                          auditRound.diff,
                          `${runData.arena.name} · Round ${auditRound.round} (${auditRound.label})`
                        )
                      }
                    >
                      Scan diff in PR Scanner
                    </button>
                  )}
                </>
              }
            />
          </div>
        </details>
      )}

      {/* Cloud Proof & Live Convex Telemetry */}
      <div className="space-y-10 pt-4">
        <MemoryBank lessons={lessons} memoryEnabled={memoryEnabled} onOpenVector={onOpenVector} />
        {done && <RunReceipt run={runData} />}
        <ConvexLiveTelemetry selectedArena={selectedArena} onOpenVector={onOpenVector} />
      </div>
    </div>
  );
}
