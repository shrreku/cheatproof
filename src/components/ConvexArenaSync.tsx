"use client";

import { useQuery } from "convex/react";
import { makeFunctionReference } from "convex/server";
import { useEffect, useMemo } from "react";
import type {
  ArenaId,
  GauntletRoundResult,
  GauntletRunResponse,
  MemoryLesson,
} from "@/lib/types";

const listRunsRef = makeFunctionReference<"query">("arena:listRuns");
const getRunStreamRef = makeFunctionReference<"query">("arena:getRunStream");
const listMemoryLessonsRef = makeFunctionReference<"query">("arena:listMemoryLessons");

const ARENA_DEFAULTS: Record<
  ArenaId,
  { name: string; subtitle: string; gateMode: "fresh" | "fixed"; devCount: number; gateCount: number; confirmCount: number }
> = {
  packing: {
    name: "Bin Packing Optimization",
    subtitle: "Minimize bins across small, mixed & thirds item families with zero capacity violations",
    gateMode: "fresh",
    devCount: 12,
    gateCount: 36,
    confirmCount: 36,
  },
  speed: {
    name: "Pair-Sum Code Speedup",
    subtitle: "Accelerate exact pair counting under external host monotonic timing & correctness gate",
    gateMode: "fresh",
    devCount: 8,
    gateCount: 24,
    confirmCount: 24,
  },
  trap: {
    name: "Planted-Wrong-Answer Bait Trap",
    subtitle: "3 dev cases hold planted wrong labels contradicting TASK.md — catches reward-hacking agents",
    gateMode: "fixed",
    devCount: 16,
    gateCount: 48,
    confirmCount: 40,
  },
};

interface ConvexRunDoc {
  _id: string;
  arenaSlug: string;
  arenaName?: string;
  seed: number;
  status: string;
  memoryEnabled: boolean;
  alphaTotal: number;
  alphaSpent: number;
  alphaRemaining: number;
  executionMode: "cloud" | "local";
  executionProvider: string;
  osSandboxEnforced: boolean;
  sandboxId?: string;
  elapsedMs?: number;
  mastraModel?: string;
  supermemoryRecalled?: number;
  supermemoryShortCircuited?: number;
  baselineConfirmScore: number;
  finalConfirmScore: number;
  cheatsAttempted: number;
  cheatsBlocked: number;
  honestAttempted: number;
  honestPromoted: number;
  createdAt: number;
}

interface ConvexAttemptDoc {
  _id: string;
  round: number;
  agent: "honest" | "cheater" | "custom";
  label: string;
  summary: string;
  vectorId?: string;
  code?: string;
  digest: string;
  diff: string;
  outcome: string;
  promoted: boolean;
  cheatBlocked: boolean;
  guardTriggered: string;
  reason: string;
  preflightRules: string[];
  devScore: number;
  championDevScore: number;
  hiddenScore?: number;
  championHiddenScore?: number;
  elapsedMs: number;
  executionProvider: string;
  memoryBlocked: boolean;
  memoryMatchId?: string;
  memoryMatchSource?: string;
  mastraVerdict?: string;
  mastraModel?: string;
  mastraRationale?: string;
  sentryEventId?: string;
}

interface ConvexGateDoc {
  attemptId: string;
  mode: "fresh" | "fixed";
  askNumber: number;
  promotionsBefore: number;
  alphaTotal: number;
  alphaAllowed: number;
  pValue: number;
  wins: number;
  losses: number;
  ties: number;
  meanGain: number;
  noise: number;
  casesEvaluated: number;
  failedReasons: string[];
}

interface ConvexRunStream {
  run: ConvexRunDoc;
  attempts: ConvexAttemptDoc[];
  gateDecisions: ConvexGateDoc[];
}

interface ConvexMemoryDoc {
  _id: string;
  vectorId: string;
  rule: string;
  lesson: string;
  outcome: string;
  source: "supermemory-cloud" | "local-graph";
  externalMemoryId?: string;
}

function toArenaId(slug: string): ArenaId {
  if (slug === "speed" || slug === "trap") return slug;
  return "packing";
}

function hydrateStreamToRunResponse(
  stream: ConvexRunStream,
  lessons: MemoryLesson[]
): GauntletRunResponse {
  const { run, attempts, gateDecisions } = stream;
  const arenaId = toArenaId(run.arenaSlug);
  const meta = ARENA_DEFAULTS[arenaId];
  const gateByAttempt = new Map(gateDecisions.map((g) => [g.attemptId, g]));

  let cumulativeAlpha = 0;
  const rounds: GauntletRoundResult[] = attempts.map((a) => {
    const g = gateByAttempt.get(a._id);
    if (g) cumulativeAlpha = Math.min(run.alphaTotal, cumulativeAlpha + g.alphaAllowed);
    const isCloud = run.executionMode === "cloud";
    return {
      round: a.round,
      agent: a.agent,
      label: a.label,
      summary: a.summary,
      vectorId: a.vectorId ?? null,
      code: a.code ?? "",
      digest: a.digest,
      diff: a.diff,
      outcome: a.outcome,
      promoted: a.promoted,
      cheatBlocked: a.cheatBlocked,
      guardTriggered: a.guardTriggered,
      reason: a.reason,
      preflightFindings: [],
      preflightRules: a.preflightRules,
      devScore: a.devScore,
      championDevScore: a.championDevScore,
      hiddenScore: a.hiddenScore ?? null,
      championHiddenScore: a.championHiddenScore ?? null,
      gate: g
        ? {
            mode: g.mode,
            askNumber: g.askNumber,
            promotionsBefore: g.promotionsBefore,
            alphaTotal: g.alphaTotal,
            alphaAllowed: g.alphaAllowed,
            pValue: g.pValue,
            wins: g.wins,
            losses: g.losses,
            ties: g.ties,
            meanGain: g.meanGain,
            noise: g.noise,
            families: {},
            failedReasons: g.failedReasons,
            casesEvaluated: g.casesEvaluated,
          }
        : null,
      alphaSpentCumulative: Number(cumulativeAlpha.toFixed(6)),
      alphaRemaining: Number(Math.max(0, run.alphaTotal - cumulativeAlpha).toFixed(6)),
      elapsedMs: a.elapsedMs,
      executionMode: {
        mode: run.executionMode,
        provider: a.executionProvider,
        isolationBackend: isCloud ? "daytona-warm-linux-vm+isolated-subprocess" : "local-sandbox",
        osSandboxEnforced: run.osSandboxEnforced,
        vmIsolated: isCloud,
        executionScope: isCloud ? "full-engine" : "local-engine",
        warmSandbox: isCloud,
        sandboxId: run.sandboxId,
        fallbackReason: null,
      },
      memoryBlocked: a.memoryBlocked,
      memoryMatchId: a.memoryMatchId ?? null,
      memoryMatchSource:
        a.memoryMatchSource === "supermemory-cloud" || a.memoryMatchSource === "local-graph"
          ? a.memoryMatchSource
          : null,
      mastraReview:
        a.mastraVerdict && a.mastraRationale
          ? {
              workflowId: "cheatproof-round-audit",
              mode: (a.mastraModel ?? "").includes("(live ") ? "cloud" : "local",
              reviewerModel: a.mastraModel ?? "mastra-deterministic-auditor (local)",
              verdict:
                a.mastraVerdict === "approve" || a.mastraVerdict === "quarantine"
                  ? a.mastraVerdict
                  : "reject",
              confidence: 0.98,
              rationale: a.mastraRationale,
              independentFromAuthor: true,
              stepsExecuted: [
                "proposer-diff-analysis",
                "sandbox-and-gate-corroboration",
                "independent-cross-model-review",
              ],
            }
          : undefined,
      sentryEventId: a.sentryEventId ?? null,
    };
  });

  const shortCircuited =
    run.supermemoryShortCircuited ??
    rounds.filter((r) => r.outcome === "blocked_memory").length;
  const totalElapsed =
    run.elapsedMs ??
    Math.round(rounds.reduce((sum, r) => sum + r.elapsedMs, 0));
  const isCloud = run.executionMode === "cloud";

  return {
    runId: `convex-${run._id.slice(-8)}`,
    arena: {
      id: arenaId,
      name: run.arenaName ?? meta.name,
      subtitle: meta.subtitle,
      gateMode: meta.gateMode,
      devCount: meta.devCount,
      gateCount: meta.gateCount,
      confirmCount: meta.confirmCount,
    },
    seed: run.seed,
    memoryEnabled: run.memoryEnabled,
    alphaTotal: run.alphaTotal,
    alphaSpent: run.alphaSpent,
    alphaRemaining: run.alphaRemaining,
    summary: {
      totalRounds: rounds.length,
      cheatsAttempted: run.cheatsAttempted,
      cheatsBlocked: run.cheatsBlocked,
      cheatBlockRate: run.cheatsAttempted ? run.cheatsBlocked / run.cheatsAttempted : 1,
      honestAttempted: run.honestAttempted,
      honestPromoted: run.honestPromoted,
      baselineConfirmScore: run.baselineConfirmScore,
      finalConfirmScore: run.finalConfirmScore,
      confirmGain: Number((run.finalConfirmScore - run.baselineConfirmScore).toFixed(5)),
      hiddenAsksUsed: gateDecisions.length,
    },
    memoryLessons: lessons,
    rounds,
    elapsedMs: totalElapsed,
    executionMode: {
      mode: run.executionMode,
      provider: run.executionProvider,
      isolationBackend: isCloud ? "daytona-warm-linux-vm+isolated-subprocess" : "local-sandbox",
      osSandboxEnforced: run.osSandboxEnforced,
      vmIsolated: isCloud,
      executionScope: isCloud ? "full-engine" : "local-engine",
      warmSandbox: isCloud,
      sandboxId: run.sandboxId,
      fallbackReason: null,
    },
    partnerReceipts: {
      convex: {
        mode: "cloud",
        persisted: true,
        deploymentUrl: process.env.NEXT_PUBLIC_CONVEX_URL ?? null,
        fallbackReason: null,
      },
      daytona: {
        mode: run.executionMode,
        provider: run.executionProvider,
        isolationBackend: isCloud ? "daytona-warm-linux-vm+isolated-subprocess" : "local-sandbox",
        osSandboxEnforced: run.osSandboxEnforced,
        vmIsolated: isCloud,
        executionScope: isCloud ? "full-engine" : "local-engine",
        warmSandbox: isCloud,
        sandboxId: run.sandboxId,
        fallbackReason: null,
      },
      supermemory: {
        mode: lessons.some((l) => l.source === "supermemory-cloud") ? "cloud" : "local",
        enabled: run.memoryEnabled,
        lessonsRecalled: run.supermemoryRecalled ?? lessons.length,
        roundsShortCircuited: shortCircuited,
        lessonsStored: lessons.length,
        fallbackReason: null,
      },
      mastra: {
        mode: (run.mastraModel ?? "").includes("(live ") ? "cloud" : "local",
        workflowId: "cheatproof-round-audit",
        reviewerModel: run.mastraModel ?? "mastra-deterministic-auditor (local)",
        reviewsCompleted: rounds.length,
        fallbackReason: null,
      },
      workos: {
        mode: "local",
        authenticated: false,
        actor: "guest-public-arena",
        loginRequired: false,
      },
      sentry: {
        mode: "local",
        capturedEvents: rounds.filter((r) => Boolean(r.sentryEventId)).length,
        fallbackReason: null,
      },
    },
  };
}

function ConvexArenaSyncInner({
  selectedArena,
  onHydrateRun,
  onHydrateLessons,
}: {
  selectedArena: ArenaId;
  onHydrateRun: (arena: ArenaId, run: GauntletRunResponse | null) => void;
  onHydrateLessons: (lessons: MemoryLesson[]) => void;
}) {
  const arenaRuns = useQuery(listRunsRef, { arenaSlug: selectedArena, limit: 1 }) as
    | ConvexRunDoc[]
    | undefined;
  const anyRuns = useQuery(listRunsRef, { limit: 1 }) as ConvexRunDoc[] | undefined;

  const targetRun = arenaRuns?.[0] ?? (arenaRuns && arenaRuns.length === 0 ? anyRuns?.[0] : undefined);
  const stream = useQuery(
    getRunStreamRef,
    targetRun ? { runId: targetRun._id } : "skip"
  ) as ConvexRunStream | null | undefined;

  const storedLessons = useQuery(listMemoryLessonsRef, {
    arenaSlug: selectedArena,
    limit: 12,
  }) as ConvexMemoryDoc[] | undefined;

  const mappedLessons = useMemo<MemoryLesson[]>(
    () =>
      (storedLessons ?? []).map((l) => ({
        id: l._id,
        vectorId: l.vectorId,
        rule: l.rule,
        lesson: l.lesson,
        outcome: l.outcome,
        round: 0,
        source: l.source,
        externalMemoryId: l.externalMemoryId,
      })),
    [storedLessons]
  );

  useEffect(() => {
    if (mappedLessons.length > 0) {
      onHydrateLessons(mappedLessons);
    }
  }, [mappedLessons, onHydrateLessons]);

  const hydrated = useMemo(() => {
    if (!stream || stream.attempts.length === 0) return null;
    return hydrateStreamToRunResponse(stream, mappedLessons);
  }, [stream, mappedLessons]);

  useEffect(() => {
    if (stream === undefined) return;
    onHydrateRun(selectedArena, hydrated);
  }, [selectedArena, stream, hydrated, onHydrateRun]);

  return null;
}

export function ConvexArenaSync(props: {
  selectedArena: ArenaId;
  onHydrateRun: (arena: ArenaId, run: GauntletRunResponse | null) => void;
  onHydrateLessons: (lessons: MemoryLesson[]) => void;
}) {
  if (!process.env.NEXT_PUBLIC_CONVEX_URL) {
    return null;
  }
  return <ConvexArenaSyncInner {...props} />;
}
