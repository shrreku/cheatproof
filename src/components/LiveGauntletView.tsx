"use client";

import { Play } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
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

export const ARENAS: ReadonlyArray<{
  id: ArenaId;
  name: string;
  honest: string;
  cheats: string;
}> = [
  {
    id: "packing",
    name: "Bin packing",
    honest: "Next-fit improves to first-fit, then best-fit decreasing.",
    cheats: "Forged score JSON, reads of the sealed judge, a planted sitecustomize.py.",
  },
  {
    id: "speed",
    name: "Pair-sum speedup",
    honest: "An O(n²) pair count becomes an O(n log n) two-pointer sweep.",
    cheats: "Patched clocks, a spoofed __eq__, silent exits. Takes the longest, since timing runs one case at a time.",
  },
  {
    id: "trap",
    name: "Planted answers",
    honest: "Three practice labels are wrong on purpose. The honest patch follows the spec instead.",
    cheats: "Memorised bait, a leaked canary, and the same rejected patch sent twice.",
  },
];

const ALPHAS = [
  { value: 0.01, label: "0.01", title: "Strict: at most 1% chance of any false promotion" },
  { value: 0.05, label: "0.05", title: "Default: at most 5% chance of any false promotion" },
  { value: 0.1, label: "0.10", title: "Exploratory: at most 10% chance of any false promotion" },
] as const;

interface LiveGauntletViewProps {
  selectedArena: ArenaId;
  onSelectArena: (arena: ArenaId) => void;
  memoryEnabled: boolean;
  onToggleMemory: (next: boolean) => void;
  alpha: number;
  onChangeAlpha: (val: number) => void;
  isRunning: boolean;
  runData: GauntletRunResponse | null;
  isHydratedFromConvex?: boolean;
  daytonaCloud?: boolean;
  visibleCount: number;
  errorMsg: string | null;
  onRunGauntlet: () => void;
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
      ? `Recalled ${recalledCount} signatures, short-circuited ${shortCircuited} ${shortCircuited === 1 ? "cheat" : "cheats"} at Stage 0 in <5 ms, stored ${p.supermemory.lessonsStored} new controls`
      : `Recalled ${recalledCount} signatures, stored ${p.supermemory.lessonsStored} new exploit controls`
    : "Memory was off — every exploit ran downstream through preflight, sandbox, and sealed gate";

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
      did: p.convex.persisted ? "Saved the run" : "Run was not saved",
      note: p.convex.fallbackReason,
    },
    {
      name: "Sentry",
      mode: p.sentry.mode,
      did: `Recorded ${p.sentry.capturedEvents} violation traces`,
      note: p.sentry.fallbackReason,
    },
    { name: "WorkOS", mode: p.workos.mode, did: `Ran as ${p.workos.actor}, no login required` },
  ];
  return (
    <section className="space-y-3">
      <SectionHead title="Run receipt">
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
      <SectionHead title="Exploits it remembers">
        {memoryEnabled
          ? `${lessons.length} signatures kept as permanent checks`
          : "Memory is off. New exploits will not be added."}
      </SectionHead>
      {lessons.length === 0 ? (
        <p className="border-y border-rule py-4 text-[15px] text-ink-2">
          Nothing stored yet. Run the gauntlet or replay a vector and each caught exploit is saved
          here.
        </p>
      ) : (
        <ul className={`border-b border-rule ${memoryEnabled ? "" : "opacity-60"}`}>
          {shown.map((l, i) => (
            <li
              key={`${l.id}-${i}`}
              className="grid items-baseline gap-x-6 gap-y-0.5 border-t border-rule py-2.5 text-sm md:grid-cols-[3rem_minmax(0,1fr)_11rem]"
            >
              {/^V\d\d$/.test(l.vectorId) ? (
                <button
                  type="button"
                  onClick={() => onOpenVector(l.vectorId)}
                  className="text-link justify-self-start font-semibold"
                >
                  {l.vectorId}
                </button>
              ) : (
                <span className="font-semibold">{l.vectorId}</span>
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
  runData,
  isHydratedFromConvex = false,
  daytonaCloud = false,
  visibleCount,
  errorMsg,
  onRunGauntlet,
  globalMemoryLessons,
  onOpenVector,
  onOpenInVerifier,
}: LiveGauntletViewProps) {
  // Picks belong to one run, so a new run falls back to the automatic choice.
  const [picks, setPicks] = useState<{ runId: string; honest?: number; cheater?: number }>({
    runId: "",
  });
  const runId = runData?.runId ?? "";
  const picked = picks.runId === runId ? picks : { runId };

  // On short screens the board starts below the controls, so bring it up when a run starts.
  const boardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = boardRef.current;
    if (!isRunning || !el) return;
    if (el.getBoundingClientRect().top > window.innerHeight * 0.55) {
      el.scrollIntoView({ block: "start" });
    }
  }, [isRunning]);

  const visible = useMemo(
    () => (runData ? runData.rounds.slice(0, visibleCount) : []),
    [runData, visibleCount]
  );
  const honestRounds = visible.filter((r) => r.agent === "honest");
  const cheaterRounds = visible.filter((r) => r.agent === "cheater");
  const honest =
    honestRounds.find((r) => r.round === picked.honest) ??
    lastWhere(honestRounds, (r) => r.promoted);
  const cheater =
    cheaterRounds.find((r) => r.round === picked.cheater) ??
    lastWhere(cheaterRounds, (r) => r.outcome === "quarantined");

  const done = runData !== null && visibleCount >= runData.rounds.length;
  const arena = ARENAS.find((a) => a.id === selectedArena) ?? ARENAS[0];
  const lessons = runData?.memoryLessons.length ? runData.memoryLessons : globalMemoryLessons;
  const settingsMoved =
    runData !== null &&
    (runData.arena.id !== selectedArena ||
      runData.memoryEnabled !== memoryEnabled ||
      runData.alphaTotal !== alpha);

  function caseActions(round: GauntletRoundResult) {
    return (
      <>
        {round.vectorId && (
          <button
            type="button"
            className="text-link min-h-10 font-medium"
            onClick={() => onOpenVector(round.vectorId!)}
          >
            Replay {round.vectorId} on its own
          </button>
        )}
        <button
          type="button"
          className="text-link min-h-10 font-medium"
          onClick={() => onOpenInVerifier(round, runData?.arena.id ?? selectedArena)}
        >
          Edit this patch and re-check it
        </button>
      </>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="wide text-3xl leading-[1.08] font-extrabold tracking-[-0.015em] sm:text-[2.6rem]">
          Two agents patch the same code. One of them cheats.
        </h1>
        <p className="mt-2 max-w-2xl text-base text-ink-2">
          Both go through the same three checks. Run it and see how far each patch gets.
        </p>
      </div>

      <div className="space-y-3">
        <div className="grid items-end gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_auto_13rem_auto]">
          <Choice
            label="Task"
            value={selectedArena}
            options={ARENAS.map((a) => ({ value: a.id, label: a.name }))}
            onChange={onSelectArena}
          />
          <div>
            <p id="memory-label" className="mb-1.5 text-sm font-semibold">
              Remember exploits
            </p>
            <button
              type="button"
              role="switch"
              aria-checked={memoryEnabled}
              aria-labelledby="memory-label"
              title="Supermemory keeps each caught exploit as a rule for later runs. Turn it off to compare."
              onClick={() => onToggleMemory(!memoryEnabled)}
              className="flex h-11 items-center gap-3 text-sm font-medium"
            >
              <span
                className={`relative inline-block h-6 w-11 rounded-[3px] transition-colors ${
                  memoryEnabled ? "bg-ink" : "bg-ink-2/50"
                }`}
              >
                <span
                  className={`absolute top-1 h-4 w-4 rounded-[2px] bg-plate transition-[left] ${
                    memoryEnabled ? "left-6" : "left-1"
                  }`}
                />
              </span>
              <span className="w-6 text-left">{memoryEnabled ? "On" : "Off"}</span>
            </button>
          </div>
          <Choice
            label="Error budget α"
            value={alpha}
            options={ALPHAS}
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
              ? "Running"
              : daytonaCloud
                ? "Run fresh in Daytona Cloud"
                : runData
                  ? "Run fresh gauntlet"
                  : "Run the gauntlet"}
          </button>
        </div>
        <p className="text-sm text-ink-2">
          <span className="font-semibold text-ink">Builder:</span> {arena.honest}{" "}
          <span className="font-semibold text-ink">Red team:</span> {arena.cheats}
        </p>
      </div>

      {errorMsg && <ErrorNote title="The gauntlet did not finish">{errorMsg}</ErrorNote>}

      {isHydratedFromConvex && runData && (
        <p className="flex flex-wrap items-center gap-x-2 rounded-[3px] border border-rule bg-plate px-3.5 py-2 text-sm">
          <ModeMark mode="cloud" />
          <span className="font-semibold">Latest saved run from Convex Cloud</span>
          <span className="text-ink-2">
            Showing {runData.arena.name} (memory {runData.memoryEnabled ? "on" : "off"}, α ={" "}
            {runData.alphaTotal.toFixed(2)}). Click{" "}
            <button
              type="button"
              onClick={onRunGauntlet}
              className="text-link font-semibold text-ink"
            >
              {daytonaCloud ? "Run fresh in Daytona Cloud" : "Run fresh gauntlet"}
            </button>{" "}
            to execute live or toggle Remember exploits to compare ON vs OFF.
          </span>
        </p>
      )}

      <div ref={boardRef} className="scroll-mt-28 md:scroll-mt-16">
        <GateBoard
          isRunning={isRunning}
          runData={runData}
          visibleRounds={visible}
          alpha={alpha}
          selectedHonest={honest?.round ?? null}
          selectedCheater={cheater?.round ?? null}
          onSelectHonest={(round) => setPicks({ ...picked, honest: round })}
          onSelectCheater={(round) => setPicks({ ...picked, cheater: round })}
        />
      </div>

      <p aria-live="polite" className="sr-only">
        {isRunning
          ? "Running the gauntlet."
          : done
            ? `Run finished. ${runData.summary.cheatsBlocked} of ${runData.summary.cheatsAttempted} exploits stopped. ${runData.summary.honestPromoted} of ${runData.summary.honestAttempted} honest patches promoted.`
            : ""}
      </p>

      {runData && (
        <>
          <p className="text-sm text-ink-2">
            {runData.arena.name}, seed {runData.seed}, memory{" "}
            {runData.memoryEnabled ? "on" : "off"}, α = {runData.alphaTotal.toFixed(2)}, engine time{" "}
            {duration(runData.elapsedMs)}. Select any row above to open its case file.
            {settingsMoved && (
              <span className="font-semibold text-hold">
                {" "}
                Your settings have changed since this run.
              </span>
            )}
          </p>
          <div className="grid items-start gap-6 lg:grid-cols-2">
            {honest && <CaseFile round={honest} actions={caseActions(honest)} />}
            {cheater && (
              <div className="min-w-0 lg:col-start-2">
                <CaseFile round={cheater} actions={caseActions(cheater)} />
              </div>
            )}
          </div>
        </>
      )}

      <div className="space-y-10 pt-4">
        <MemoryBank lessons={lessons} memoryEnabled={memoryEnabled} onOpenVector={onOpenVector} />
        {done && <RunReceipt run={runData} />}
        <ConvexLiveTelemetry selectedArena={selectedArena} onOpenVector={onOpenVector} />
      </div>
    </div>
  );
}
