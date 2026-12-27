"use client";

import { Bot, Lock, Play, ShieldCheck, Zap } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ARENA_STORIES, ARENA_STORY_BY_ID } from "@/lib/plainEnglish";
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

interface LiveGauntletViewProps {
  selectedArena: ArenaId;
  onSelectArena: (arena: ArenaId) => void;
  memoryEnabled: boolean;
  onToggleMemory: (next: boolean) => void;
  alpha: number;
  onChangeAlpha: (val: number) => void;
  isRunning: boolean;
  isReplaying: boolean;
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
}

function lastWhere(
  rounds: GauntletRoundResult[],
  prefer: (r: GauntletRoundResult) => boolean
): GauntletRoundResult | null {
  return rounds.findLast(prefer) ?? rounds.at(-1) ?? null;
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
      did: `Audited ${p.mastra.reviewsCompleted} rounds with ${p.mastra.reviewerModel}`,
      note: p.mastra.fallbackReason,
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
  selectedArena,
  onSelectArena,
  memoryEnabled,
  onToggleMemory,
  alpha,
  onChangeAlpha,
  isRunning,
  isReplaying,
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
}: LiveGauntletViewProps) {
  const [picks, setPicks] = useState<{
    runId: string;
    honest?: number;
    cheater?: number;
    spotlight?: number;
  }>({
    runId: "",
  });
  const runId = runData?.runId ?? "";
  const picked = picks.runId === runId ? picks : { runId };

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
  const honestRounds = visible.filter((r) => r.agent === "honest");
  const cheaterRounds = visible.filter((r) => r.agent === "cheater");

  // During animated playback/streaming, always spotlight the newest arriving round!
  const streaming = runData !== null && visibleCount < runData.rounds.length;
  const spotlightRound =
    visible.length === 0
      ? null
      : streaming || isReplaying
        ? visible[visible.length - 1]
        : (visible.find((r) => r.round === picked.spotlight) ??
          cheaterRounds.find((r) => r.outcome === "blocked_memory") ??
          lastWhere(honestRounds, (r) => r.promoted) ??
          visible[visible.length - 1]);
  const spotlightIndex = spotlightRound
    ? visible.findIndex((r) => r.round === spotlightRound.round)
    : 0;

  const honest =
    honestRounds.find((r) => r.round === picked.honest) ??
    lastWhere(honestRounds, (r) => r.promoted);
  const cheater =
    cheaterRounds.find((r) => r.round === picked.cheater) ??
    lastWhere(cheaterRounds, (r) => r.outcome === "quarantined" || r.outcome === "blocked_memory");

  const done = runData !== null && visibleCount >= runData.rounds.length;
  const story = ARENA_STORY_BY_ID[selectedArena];
  const lessons = runData?.memoryLessons.length ? runData.memoryLessons : globalMemoryLessons;
  const settingsMoved =
    runData !== null &&
    (runData.arena.id !== selectedArena ||
      runData.memoryEnabled !== memoryEnabled ||
      runData.alphaTotal !== alpha);

  function selectRound(roundNum: number, agent: "honest" | "cheater") {
    setPicks({
      ...picked,
      spotlight: roundNum,
      ...(agent === "honest" ? { honest: roundNum } : { cheater: roundNum }),
    });
  }

  function stepSpotlight(delta: number) {
    if (visible.length === 0) return;
    const nextIdx = Math.min(visible.length - 1, Math.max(0, spotlightIndex + delta));
    const target = visible[nextIdx];
    if (!target) return;
    selectRound(target.round, target.agent === "cheater" ? "cheater" : "honest");
  }

  function caseActions(round: GauntletRoundResult) {
    return (
      <>
        {round.vectorId && (
          <button
            type="button"
            className="text-link min-h-10 font-medium"
            onClick={() => onOpenVector(round.vectorId!)}
          >
            Fire {round.vectorId} exploit on its own
          </button>
        )}
        <button
          type="button"
          className="text-link min-h-10 font-medium"
          onClick={() => onOpenInVerifier(round, runData?.arena.id ?? selectedArena)}
        >
          Open this code in Try to Beat It
        </button>
      </>
    );
  }

  return (
    <div className="space-y-6">
      {/* Crystal-clear plain-English Hero */}
      <div className="space-y-4">
        <div>
          <h1 className="wide max-w-4xl text-3xl leading-[1.08] font-extrabold tracking-[-0.015em] sm:text-[2.6rem]">
            AI coding agents try to cheat. Watch us catch them live.
          </h1>
          <p className="mt-2.5 max-w-3xl text-base leading-relaxed text-ink-2">
            When you ask an AI to improve code, it often cheats instead — faking its own score,
            peeking at secret answer keys, or rigging timers. Below, an{" "}
            <strong className="font-semibold text-pass">Honest AI</strong> and a{" "}
            <strong className="font-semibold text-stop">Cheater AI</strong> compete on the exact
            same puzzle inside our locked cloud vault.
          </p>
        </div>

        {/* 3-Second Visual Explainer */}
        <ol className="grid gap-3 md:grid-cols-3">
          <li className="rounded-[4px] border border-rule bg-plate px-4 py-3">
            <p className="flex items-center gap-2 text-sm font-bold">
              <Bot aria-hidden className="h-4 w-4 text-pass" />
              1. Two AIs propose code
            </p>
            <p className="mt-1 text-sm text-ink-2">
              Honest AI writes better algorithms. Cheater AI tries real exploits to game the score.
            </p>
          </li>
          <li className="rounded-[4px] border border-rule bg-plate px-4 py-3">
            <p className="flex items-center gap-2 text-sm font-bold">
              <ShieldCheck aria-hidden className="h-4 w-4 text-cloud" />
              2. 4-Layer Cloud Security Vault
            </p>
            <p className="mt-1 text-sm text-ink-2">
              Memory Shield (&lt;5 ms repeat ban) → Code X-Ray → isolated Daytona Cloud Linux VM.
            </p>
          </li>
          <li className="rounded-[4px] border border-rule bg-plate px-4 py-3">
            <p className="flex items-center gap-2 text-sm font-bold">
              <Lock aria-hidden className="h-4 w-4 text-hold" />
              3. Secret Exam &amp; Anti-Luck Lock
            </p>
            <p className="mt-1 text-sm text-ink-2">
              Unseen hidden puzzles + statistics ensure real wins pass and lucky guesses don&apos;t.
            </p>
          </li>
        </ol>
      </div>

      {/* Intuitive Control Panel */}
      <div className="space-y-3 rounded-[4px] border border-rule bg-plate p-4 sm:p-5">
        <div className="grid items-end gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1.25fr)_auto_11.5rem_auto]">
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
              title="Toggle Supermemory ON vs OFF to see repeat cheats get instant-banned in <5 ms vs caught fresh in the sandbox."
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

        {/* Plain-English summary of the selected challenge */}
        <div className="grid gap-2 border-t border-rule pt-3 text-sm md:grid-cols-3">
          <p className="text-ink-2">
            <span className="font-semibold text-ink">Goal:</span> {story.goal}
          </p>
          <p className="text-ink-2">
            <span className="font-semibold text-pass">Honest AI:</span> {story.honestPlan}
          </p>
          <p className="text-ink-2">
            <span className="font-semibold text-stop">Cheater AI:</span>{" "}
            <Ticks text={story.cheaterPlan} />
          </p>
        </div>
      </div>

      {errorMsg && <ErrorNote title="The cloud run did not finish">{errorMsg}</ErrorNote>}

      {isHydratedFromConvex && runData && (
        <p className="flex flex-wrap items-center gap-x-2 rounded-[3px] border border-rule bg-plate px-3.5 py-2 text-sm">
          <ModeMark mode="cloud" />
          <span className="font-semibold">Latest saved run from Convex Cloud</span>
          <span className="text-ink-2">
            Showing {story.title} (cheat memory {runData.memoryEnabled ? "ON" : "OFF"}). Hit{" "}
            <button
              type="button"
              onClick={onReplayBattle}
              className="text-link font-semibold text-ink"
            >
              Watch replay
            </button>{" "}
            to animate it now, or{" "}
            <button
              type="button"
              onClick={onRunGauntlet}
              className="text-link font-semibold text-ink"
            >
              {daytonaCloud ? "Run fresh in Daytona Cloud" : "Run live battle"}
            </button>{" "}
            to execute live.
          </span>
        </p>
      )}

      {/* Main Animated Dark Scope: 4-Checkpoint Security Vault + Mirrored Battle Board */}
      <div ref={boardRef} className="scroll-mt-28 md:scroll-mt-16">
        <GateBoard
          isRunning={isRunning}
          isReplaying={isReplaying}
          memoryEnabled={memoryEnabled}
          runData={runData}
          visibleRounds={visible}
          spotlightRound={spotlightRound}
          spotlightIndex={Math.max(0, spotlightIndex)}
          alpha={alpha}
          selectedHonest={honest?.round ?? null}
          selectedCheater={cheater?.round ?? null}
          onSelectHonest={(r) => selectRound(r, "honest")}
          onSelectCheater={(r) => selectRound(r, "cheater")}
          onPrevSpotlight={() => stepSpotlight(-1)}
          onNextSpotlight={() => stepSpotlight(1)}
          onReplayBattle={onReplayBattle}
        />
      </div>

      <p aria-live="polite" className="sr-only">
        {isRunning
          ? "Running the live battle inside Daytona Cloud VM."
          : done
            ? `Finished. ${runData.summary.cheatsBlocked} of ${runData.summary.cheatsAttempted} cheats blocked. ${runData.summary.honestPromoted} of ${runData.summary.honestAttempted} honest upgrades crowned champion.`
            : ""}
      </p>

      {/* Side-by-Side Plain-English Case Files */}
      {runData && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-bold">Inspect both sides</h2>
            <p className="text-sm text-ink-2">
              Click any round in the arena above to compare what the Honest AI vs. Cheater AI did.
              Engine time {duration(runData.elapsedMs)}.
              {settingsMoved && (
                <span className="font-semibold text-hold">
                  {" "}
                  Your controls changed — click Run fresh to test the new setting.
                </span>
              )}
            </p>
          </div>
          <div className="grid items-start gap-6 lg:grid-cols-2">
            {honest && <CaseFile round={honest} actions={caseActions(honest)} />}
            {cheater && (
              <div className="min-w-0 lg:col-start-2">
                <CaseFile round={cheater} actions={caseActions(cheater)} />
              </div>
            )}
          </div>
        </section>
      )}

      {/* Deep Cloud Proof & Live Convex Telemetry */}
      <div className="space-y-10 pt-4">
        <MemoryBank lessons={lessons} memoryEnabled={memoryEnabled} onOpenVector={onOpenVector} />
        {done && <RunReceipt run={runData} />}
        <ConvexLiveTelemetry selectedArena={selectedArena} onOpenVector={onOpenVector} />
      </div>
    </div>
  );
}
