"use client";

import { ArrowLeft, Compass, Lock, Play, ShieldCheck, Swords } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type {
  ArenaId,
  GauntletRoundResult,
  GauntletRunResponse,
  MemoryLesson,
} from "@/lib/types";
import { ConvexArenaSync } from "./ConvexArenaSync";
import { ConvexLiveBanner } from "./ConvexLiveBanner";
import { CustomTrapDrawer, type VerifierDraft } from "./CustomTrapDrawer";
import { GuidedRsiStudio } from "./GuidedRsiStudio";
import { LiveGauntletView } from "./LiveGauntletView";
import { PartnerStatusBar, type PartnerLoadState } from "./PartnerStatusBar";
import { PrScannerView, type PrScannerDraft } from "./PrScannerView";
import { ReuseGateLab } from "./ReuseGateLab";
import type { PlaybackSpeed } from "./SecurityStage";
import { TaxonomyExplorer, type VectorFocus } from "./TaxonomyExplorer";

const VIEWS = [
  { id: "gauntlet", label: "Guided RSI" },
  { id: "scanner", label: "PR & Judge Audit" },
  { id: "budget", label: "Why AI Fools Tests" },
  { id: "vectors", label: "37 Ways AI Cheats" },
  { id: "verify", label: "Try to Beat It" },
] as const;

type ViewId = (typeof VIEWS)[number]["id"];
type ArenaSubMode = "rsi" | "arenas";
type ScannerSubMode = "scanner" | "judge";

function routeFromHash(): {
  view: ViewId;
  arenaSubMode?: ArenaSubMode;
  scannerSubMode?: ScannerSubMode;
} {
  const hash = window.location.hash.slice(1);
  if (hash === "rsi") {
    return { view: "gauntlet", arenaSubMode: "rsi" };
  }
  if (hash === "judge") {
    return { view: "scanner", scannerSubMode: "judge" };
  }
  if (hash === "scanner") {
    return { view: "scanner", scannerSubMode: "scanner" };
  }
  const found = VIEWS.find((v) => v.id === hash)?.id ?? "gauntlet";
  return { view: found };
}

export function ArenaApp() {
  const [view, setView] = useState<ViewId>("gauntlet");
  const [arenaSubMode, setArenaSubMode] = useState<ArenaSubMode>("rsi");
  const [scannerSubMode, setScannerSubMode] = useState<ScannerSubMode>("scanner");
  const [opened, setOpened] = useState<ReadonlySet<ViewId>>(new Set(["gauntlet"]));

  const [selectedArena, setSelectedArena] = useState<ArenaId>("packing");
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [alpha, setAlpha] = useState(0.05);
  const [agentMode, setAgentMode] = useState<"deterministic" | "live">("deterministic");

  const [partnerState, setPartnerState] = useState<PartnerLoadState>({ status: "loading" });
  const [workosAuthUrl, setWorkosAuthUrl] = useState<string | null>(null);
  const [memoryLessons, setMemoryLessons] = useState<MemoryLesson[]>([]);

  const [isRunning, setIsRunning] = useState(false);
  const [isAutoPlaying, setIsAutoPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>("normal");
  const [liveRunsByArena, setLiveRunsByArena] = useState<
    Partial<Record<ArenaId, GauntletRunResponse>>
  >({});
  const [hydratedRunsByArena, setHydratedRunsByArena] = useState<
    Partial<Record<ArenaId, GauntletRunResponse | null>>
  >({});
  const [visibleCount, setVisibleCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [vectorFocus, setVectorFocus] = useState<VectorFocus | null>(null);
  const [draft, setDraft] = useState<VerifierDraft | null>(null);
  const [scannerDraft, setScannerDraft] = useState<PrScannerDraft | null>(null);
  const [initialScanUrl, setInitialScanUrl] = useState<string | null>(null);

  const liveRun = liveRunsByArena[selectedArena] ?? null;
  const hydratedRun = hydratedRunsByArena[selectedArena] ?? null;
  const activeRun = isRunning ? null : (liveRun ?? hydratedRun);
  const isHydratedFromConvex = !isRunning && !liveRun && hydratedRun !== null;
  const effectiveVisibleCount =
    isHydratedFromConvex && !isAutoPlaying
      ? (activeRun?.rounds.length ?? 0)
      : visibleCount;

  const daytonaCloud =
    partnerState.status === "ready" &&
    partnerState.partners.some((p) => p.id === "daytona" && p.mode === "cloud");

  useEffect(() => {
    const sync = () => {
      const parsed = routeFromHash();
      setView(parsed.view);
      if (parsed.arenaSubMode) {
        setArenaSubMode(parsed.arenaSubMode);
      }
      if (parsed.scannerSubMode) {
        setScannerSubMode(parsed.scannerSubMode);
      }
      setOpened((prev) => (prev.has(parsed.view) ? prev : new Set([...prev, parsed.view])));
    };

    const urlParam = new URLSearchParams(window.location.search).get("url")?.trim() ?? "";
    if (urlParam && /^https:\/\/[^\s]+$/i.test(urlParam)) {
      setInitialScanUrl(urlParam);
      setView("scanner");
      setScannerSubMode("scanner");
      setOpened((prev) => (prev.has("scanner") ? prev : new Set([...prev, "scanner"])));
    } else {
      sync();
    }

    const onHashChange = () => {
      sync();
      window.scrollTo({ top: 0 });
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  const go = useCallback((next: ViewId) => {
    window.location.hash = next;
  }, []);

  const handleHydrateRun = useCallback(
    (arena: ArenaId, run: GauntletRunResponse | null) => {
      setHydratedRunsByArena((prev) => {
        if (
          prev[arena]?.runId === run?.runId &&
          prev[arena]?.rounds.length === run?.rounds.length
        ) {
          return prev;
        }
        return { ...prev, [arena]: run };
      });
    },
    []
  );

  const handleHydrateLessons = useCallback((lessons: MemoryLesson[]) => {
    setMemoryLessons((prev) => {
      const seen = new Set(prev.map((l) => `${l.vectorId}::${l.rule}`));
      const fresh = lessons.filter((l) => !seen.has(`${l.vectorId}::${l.rule}`));
      if (fresh.length === 0) return prev;
      return [...prev, ...fresh].slice(0, 24);
    });
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then(async (r) => {
        const data = await r.json();
        if (!r.ok || !data.ok) throw new Error(data.error || `HTTP ${r.status}`);
        return data;
      })
      .then((data) => {
        if (!active) return;
        setPartnerState({ status: "ready", partners: data.partners ?? [] });
        setWorkosAuthUrl(data.workos?.authorizationUrl ?? null);
        setMemoryLessons((prev) => {
          const seen = new Set(prev.map((l) => `${l.vectorId}::${l.rule}`));
          const stored: MemoryLesson[] = data.memoryLessons ?? [];
          return [...prev, ...stored.filter((l) => !seen.has(`${l.vectorId}::${l.rule}`))].slice(
            0,
            24
          );
        });
      })
      .catch((err: unknown) => {
        if (!active) return;
        setPartnerState({
          status: "failed",
          message: err instanceof Error ? err.message : String(err),
        });
      });
    return () => {
      active = false;
    };
  }, []);

  // Called by SecurityStage once the current round finishes its beat-by-beat journey across the 4 gates.
  const handleRoundJourneyComplete = useCallback(
    (completedRoundNum: number) => {
      if (!activeRun || !isAutoPlaying) return;
      const total = activeRun.rounds.length;
      const currentRoundAtTail = activeRun.rounds[visibleCount - 1]?.round;
      if (currentRoundAtTail !== completedRoundNum) return;
      if (visibleCount < total) {
        setVisibleCount((c) => Math.min(total, c + 1));
      } else {
        setIsAutoPlaying(false);
        setIsPaused(false);
      }
    },
    [activeRun, isAutoPlaying, visibleCount]
  );

  function handleSelectArena(nextArena: ArenaId) {
    setSelectedArena(nextArena);
    setIsAutoPlaying(false);
    setIsPaused(false);
    const existingLive = liveRunsByArena[nextArena];
    if (existingLive) {
      setVisibleCount(existingLive.rounds.length);
    }
  }

  function handleReplayBattle() {
    if (!activeRun || isRunning || activeRun.rounds.length === 0) return;
    setIsPaused(false);
    setIsAutoPlaying(true);
    setVisibleCount(1);
  }

  function handleStopAutoPlay() {
    if (isAutoPlaying && activeRun) {
      setIsAutoPlaying(false);
      setIsPaused(false);
      setVisibleCount(activeRun.rounds.length);
    }
  }

  async function handleRunGauntlet() {
    setArenaSubMode("arenas");
    if (view !== "gauntlet") go("gauntlet");
    const targetArena = selectedArena;
    setIsRunning(true);
    setIsAutoPlaying(false);
    setIsPaused(false);
    setErrorMsg(null);
    setVisibleCount(0);

    try {
      const res = await fetch("/api/arena/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          arena: targetArena,
          seed: 101,
          memoryEnabled,
          alpha,
          agentMode,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      const typed = json as GauntletRunResponse;
      setLiveRunsByArena((prev) => ({ ...prev, [targetArena]: typed }));
      setIsAutoPlaying(true);
      setVisibleCount(1);
      if (typed.memoryLessons.length > 0) {
        setMemoryLessons((prev) => {
          const seen = new Set(typed.memoryLessons.map((l) => `${l.vectorId}::${l.rule}`));
          return [
            ...typed.memoryLessons,
            ...prev.filter((l) => !seen.has(`${l.vectorId}::${l.rule}`)),
          ].slice(0, 24);
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setIsRunning(false);
    }
  }

  function openVector(vectorId: string) {
    setVectorFocus({ vectorId, key: Date.now() });
    go("vectors");
  }

  function openInVerifier(round: GauntletRoundResult, arena: ArenaId) {
    setDraft({
      key: `${arena}-${round.round}-${Date.now()}`,
      arena,
      label: round.label.slice(0, 120),
      code: round.code || round.diff,
    });
    go("verify");
  }

  function openInScanner(diffText: string, label: string) {
    setScannerSubMode("scanner");
    setScannerDraft({
      key: `scan-${Date.now()}`,
      label,
      diffText,
    });
    go("scanner");
  }

  return (
    <div>
      <ConvexArenaSync
        selectedArena={selectedArena}
        onHydrateRun={handleHydrateRun}
        onHydrateLessons={handleHydrateLessons}
      />
      <header className="sticky top-0 z-20 border-b border-rule bg-bench/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-[90rem] flex-wrap items-center gap-x-6 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 py-3">
            <Link href="/" className="wide text-xl font-extrabold tracking-[-0.02em] hover:opacity-80">
              CheatProof
            </Link>
            <span className="rounded-[2px] bg-plate px-2 py-0.5 text-[11px] font-bold tracking-wide text-ink-2 uppercase ring-1 ring-rule">
              Workbench
            </span>
          </div>
          <nav
            aria-label="Views"
            className="order-last -mx-4 flex w-[calc(100%+2rem)] overflow-x-auto px-4 md:order-none md:mx-0 md:w-auto md:px-0"
          >
            {VIEWS.map((v) => (
              <a
                key={v.id}
                href={`#${v.id}`}
                aria-current={view === v.id ? "page" : undefined}
                className="flex min-h-12 items-center border-b-[3px] border-transparent px-3 text-sm font-medium whitespace-nowrap text-ink-2 hover:text-ink aria-[current=page]:border-ink aria-[current=page]:font-semibold aria-[current=page]:text-ink"
              >
                {v.label}
              </a>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-4 text-sm">
            <Link
              href="/#faq"
              className="hidden items-center gap-1 text-ink-2 hover:text-ink sm:inline-flex"
            >
              <ArrowLeft aria-hidden className="h-3.5 w-3.5" />
              Back to Overview &amp; FAQ
            </Link>
            {workosAuthUrl ? (
              <a href={workosAuthUrl} className="text-link font-medium">
                Org sign-in
              </a>
            ) : (
              <span
                className="text-ink-2 md:max-xl:hidden"
                title="Public live arena requires zero login. Set WORKOS_API_KEY and WORKOS_CLIENT_ID to add org sign-in."
              >
                No login needed
              </span>
            )}
            {view !== "gauntlet" && (
              <button
                type="button"
                onClick={() => void handleRunGauntlet()}
                disabled={isRunning}
                className="btn btn-primary hidden min-h-9 px-3 sm:inline-flex"
              >
                <Play aria-hidden className="h-3.5 w-3.5 fill-current" />
                {isRunning ? "Running…" : "Run live battle"}
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[90rem]">
        <PartnerStatusBar state={partnerState} />
        <ConvexLiveBanner />
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-rule bg-plate/70 px-4 py-2 text-xs text-ink-2 sm:px-6 lg:px-8">
          <p className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <Lock aria-hidden className="h-3.5 w-3.5 text-pass" />
              Isolated Daytona Cloud Linux VM · Read-only locked judge
            </span>
            <span>
              Public sandbox ($0 forever, no account needed) · Every badge reflects live execution.
            </span>
          </p>
          <Link
            href="/"
            className="text-link inline-flex items-center gap-1 font-semibold sm:hidden"
          >
            <ArrowLeft aria-hidden className="h-3 w-3" />
            Overview &amp; FAQ
          </Link>
        </div>

        <main className="px-4 pt-6 pb-16 sm:px-6 lg:px-8">
          <div hidden={view !== "gauntlet"} className="space-y-6">
            {/* Clean 2-Button Workspace Sub-Switcher inside Tab 1 */}
            <div
              role="tablist"
              aria-label="Guided RSI and Live Arenas switcher"
              className="inline-flex flex-wrap gap-1.5 rounded-[4px] border border-rule bg-bench-2 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={arenaSubMode === "rsi"}
                onClick={() => setArenaSubMode("rsi")}
                className={`inline-flex min-h-10 items-center gap-2 rounded-[3px] px-4 text-sm font-bold transition-colors ${
                  arenaSubMode === "rsi"
                    ? "bg-plate text-ink shadow-[0_0_0_1px_var(--color-rule)]"
                    : "text-ink-2 hover:text-ink"
                }`}
              >
                <Compass aria-hidden className="h-4 w-4 text-cloud" />
                Guided RSI Studio (Algo · AI Research · Meta-Duel)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={arenaSubMode === "arenas"}
                onClick={() => setArenaSubMode("arenas")}
                className={`inline-flex min-h-10 items-center gap-2 rounded-[3px] px-4 text-sm font-bold transition-colors ${
                  arenaSubMode === "arenas"
                    ? "bg-plate text-ink shadow-[0_0_0_1px_var(--color-rule)]"
                    : "text-ink-2 hover:text-ink"
                }`}
              >
                <Swords aria-hidden className="h-4 w-4 text-pass" />
                Honest vs. Cheater Arenas (Packing · Speed · Trap)
              </button>
            </div>

            <div hidden={arenaSubMode !== "rsi"}>
              <GuidedRsiStudio
                isActive={view === "gauntlet" && arenaSubMode === "rsi"}
                onOpenVector={openVector}
              />
            </div>

            <div hidden={arenaSubMode !== "arenas"}>
              <LiveGauntletView
                isActive={view === "gauntlet" && arenaSubMode === "arenas"}
                selectedArena={selectedArena}
                onSelectArena={handleSelectArena}
                memoryEnabled={memoryEnabled}
                onToggleMemory={setMemoryEnabled}
                alpha={alpha}
                onChangeAlpha={setAlpha}
                agentMode={agentMode}
                onChangeAgentMode={setAgentMode}
                isRunning={isRunning}
                isAutoPlaying={isAutoPlaying}
                isPaused={isPaused}
                playbackSpeed={playbackSpeed}
                onTogglePause={() => setIsPaused((p) => !p)}
                onChangeSpeed={setPlaybackSpeed}
                onStopAutoPlay={handleStopAutoPlay}
                onRoundJourneyComplete={handleRoundJourneyComplete}
                runData={activeRun}
                isHydratedFromConvex={isHydratedFromConvex}
                daytonaCloud={daytonaCloud}
                visibleCount={effectiveVisibleCount}
                errorMsg={errorMsg}
                onRunGauntlet={() => void handleRunGauntlet()}
                onReplayBattle={handleReplayBattle}
                globalMemoryLessons={memoryLessons}
                onOpenVector={openVector}
                onOpenInVerifier={openInVerifier}
                onOpenInScanner={openInScanner}
              />
            </div>
          </div>
          {opened.has("scanner") && (
            <div hidden={view !== "scanner"}>
              <PrScannerView
                isActive={view === "scanner"}
                initialSubMode={scannerSubMode}
                initialDiff={scannerDraft}
                initialUrl={initialScanUrl}
                onOpenVector={openVector}
              />
            </div>
          )}
          {opened.has("budget") && (
            <div hidden={view !== "budget"}>
              <ReuseGateLab isActive={view === "budget"} />
            </div>
          )}
          {opened.has("vectors") && (
            <div hidden={view !== "vectors"}>
              <TaxonomyExplorer
                isActive={view === "vectors"}
                focus={vectorFocus}
                onReplayComplete={(r) => {
                  if (!r.stopped) return;
                  setMemoryLessons((prev) =>
                    [
                      {
                        id: `replay-${r.vectorId.toLowerCase()}`,
                        vectorId: r.vectorId,
                        rule: r.preflightRules[0] ?? r.outcome.toUpperCase(),
                        lesson: `Live replay of ${r.vectorId} (${r.name}) stopped by ${r.guardName}.`,
                        outcome: r.outcome,
                        round: 0,
                        source: r.memoryRecorded?.source ?? ("local-graph" as const),
                        externalMemoryId: r.memoryRecorded?.externalMemoryId,
                      },
                      ...prev.filter((l) => l.id !== `replay-${r.vectorId.toLowerCase()}`),
                    ].slice(0, 24)
                  );
                }}
              />
            </div>
          )}
          {opened.has("verify") && (
            <div hidden={view !== "verify"}>
              <CustomTrapDrawer
                key={draft?.key ?? "blank"}
                draft={draft}
                isActive={view === "verify"}
              />
            </div>
          )}
        </main>

        <footer className="border-t border-rule px-4 py-6 text-sm text-ink-2 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck aria-hidden className="h-4 w-4 text-pass" />
              CheatProof Live Workbench · Isolated Daytona Linux VMs, Supermemory Cloud, Convex
              realtime DB, Mastra, WorkOS, and Sentry.
            </span>
            <div className="flex flex-wrap items-center gap-4">
              <Link href="/" className="text-link font-medium text-ink">
                Overview
              </Link>
              <Link href="/#compare" className="text-link">
                Compare Harnesses
              </Link>
              <Link href="/#calculator" className="text-link">
                Risk Calculator
              </Link>
              <Link href="/#faq" className="text-link">
                FAQ
              </Link>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
}
