"use client";

import { Play } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type {
  ArenaId,
  GauntletRoundResult,
  GauntletRunResponse,
  MemoryLesson,
} from "@/lib/types";
import { ConvexLiveBanner } from "./ConvexLiveBanner";
import { CustomTrapDrawer, type VerifierDraft } from "./CustomTrapDrawer";
import { LiveGauntletView } from "./LiveGauntletView";
import { PartnerStatusBar, type PartnerLoadState } from "./PartnerStatusBar";
import { ReuseGateLab } from "./ReuseGateLab";
import { TaxonomyExplorer, type VectorFocus } from "./TaxonomyExplorer";

const VIEWS = [
  { id: "gauntlet", label: "Gauntlet" },
  { id: "budget", label: "Error budget lab" },
  { id: "vectors", label: "37 exploits" },
  { id: "verify", label: "Test your own patch" },
] as const;

type ViewId = (typeof VIEWS)[number]["id"];

const REVEAL_MS = 480;

function viewFromHash(): ViewId {
  const hash = window.location.hash.slice(1);
  return VIEWS.find((v) => v.id === hash)?.id ?? "gauntlet";
}

export function ArenaApp() {
  const [view, setView] = useState<ViewId>("gauntlet");
  // Views stay mounted once opened so replays, drafts and charts survive switching.
  const [opened, setOpened] = useState<ReadonlySet<ViewId>>(new Set(["gauntlet"]));

  const [selectedArena, setSelectedArena] = useState<ArenaId>("packing");
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [alpha, setAlpha] = useState(0.05);

  const [partnerState, setPartnerState] = useState<PartnerLoadState>({ status: "loading" });
  const [workosAuthUrl, setWorkosAuthUrl] = useState<string | null>(null);
  const [memoryLessons, setMemoryLessons] = useState<MemoryLesson[]>([]);

  const [isRunning, setIsRunning] = useState(false);
  const [runData, setRunData] = useState<GauntletRunResponse | null>(null);
  const [visibleCount, setVisibleCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [vectorFocus, setVectorFocus] = useState<VectorFocus | null>(null);
  const [draft, setDraft] = useState<VerifierDraft | null>(null);

  useEffect(() => {
    const sync = () => {
      const next = viewFromHash();
      setView(next);
      setOpened((prev) => (prev.has(next) ? prev : new Set([...prev, next])));
    };
    sync();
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
        // A run may have finished first. Its lessons stay on top.
        setMemoryLessons((prev) => {
          const seen = new Set(prev.map((l) => l.id));
          const stored: MemoryLesson[] = data.memoryLessons ?? [];
          return [...prev, ...stored.filter((l) => !seen.has(l.id))].slice(0, 24);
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

  // The engine returns every round at once. Reveal them in order so each verdict lands.
  useEffect(() => {
    if (!runData || visibleCount >= runData.rounds.length) return;
    const timer = setTimeout(() => {
      setVisibleCount((c) => Math.min(runData.rounds.length, c + 1));
    }, REVEAL_MS);
    return () => clearTimeout(timer);
  }, [runData, visibleCount]);

  async function handleRunGauntlet() {
    // Changing the hash scrolls to the top, which would undo the board scrolling into view.
    if (view !== "gauntlet") go("gauntlet");
    setIsRunning(true);
    setErrorMsg(null);
    setRunData(null);
    setVisibleCount(0);

    try {
      const res = await fetch("/api/arena/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ arena: selectedArena, seed: 101, memoryEnabled, alpha }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      const typed = json as GauntletRunResponse;
      setRunData(typed);
      setVisibleCount(1);
      if (typed.memoryLessons.length > 0) {
        setMemoryLessons((prev) => {
          const seen = new Set(typed.memoryLessons.map((l) => l.id));
          return [...typed.memoryLessons, ...prev.filter((l) => !seen.has(l.id))].slice(0, 24);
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
      code: round.code,
    });
    go("verify");
  }

  return (
    <div>
      <header className="sticky top-0 z-20 border-b border-rule bg-bench">
        <div className="mx-auto flex max-w-[90rem] flex-wrap items-center gap-x-8 px-4 sm:px-6 lg:px-8">
          <a href="#gauntlet" className="wide py-3 text-xl font-extrabold tracking-[-0.02em]">
            CheatProof
          </a>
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
            {workosAuthUrl ? (
              <a href={workosAuthUrl} className="text-link font-medium">
                Org sign-in
              </a>
            ) : (
              <span
                className="text-ink-2 md:max-xl:hidden"
                title="The public arena needs no login. Set WORKOS_API_KEY and WORKOS_CLIENT_ID to add org sign-in for private gauntlets."
              >
                Guest, no login needed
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
                {isRunning ? "Running" : "Run the gauntlet"}
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[90rem]">
        <PartnerStatusBar state={partnerState} />
        <ConvexLiveBanner />

        <main className="px-4 pt-7 pb-16 sm:px-6 lg:px-8">
          <div hidden={view !== "gauntlet"}>
            <LiveGauntletView
              selectedArena={selectedArena}
              onSelectArena={setSelectedArena}
              memoryEnabled={memoryEnabled}
              onToggleMemory={setMemoryEnabled}
              alpha={alpha}
              onChangeAlpha={setAlpha}
              isRunning={isRunning}
              runData={runData}
              visibleCount={visibleCount}
              errorMsg={errorMsg}
              onRunGauntlet={() => void handleRunGauntlet()}
              globalMemoryLessons={memoryLessons}
              onOpenVector={openVector}
              onOpenInVerifier={openInVerifier}
            />
          </div>
          {opened.has("budget") && (
            <div hidden={view !== "budget"}>
              <ReuseGateLab />
            </div>
          )}
          {opened.has("vectors") && (
            <div hidden={view !== "vectors"}>
              <TaxonomyExplorer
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
              <CustomTrapDrawer key={draft?.key ?? "blank"} draft={draft} />
            </div>
          )}
        </main>

        <footer className="border-t border-rule px-4 py-6 text-sm text-ink-2 sm:px-6 lg:px-8">
          Built for Build Break with Convex, Daytona, Supermemory, Mastra, WorkOS and Sentry.
        </footer>
      </div>
    </div>
  );
}
