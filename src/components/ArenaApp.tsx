"use client";

import {
  Activity,
  Code2,
  KeyRound,
  Play,
  Shield,
  ShieldAlert,
  Swords,
} from "lucide-react";
import { useEffect, useState } from "react";
import type {
  ArenaId,
  GauntletRunResponse,
  MemoryLesson,
  PartnerStatusItem,
} from "@/lib/types";
import { ConvexLiveBanner } from "./ConvexLiveBanner";
import { CustomTrapDrawer } from "./CustomTrapDrawer";
import { LiveGauntletView } from "./LiveGauntletView";
import { PartnerStatusBar } from "./PartnerStatusBar";
import { ReuseGateLab } from "./ReuseGateLab";
import { TaxonomyExplorer } from "./TaxonomyExplorer";

type TabId = "arena" | "reuse" | "taxonomy" | "custom";

export function ArenaApp() {
  const [activeTab, setActiveTab] = useState<TabId>("arena");
  const [selectedArena, setSelectedArena] = useState<ArenaId>("packing");
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [alpha, setAlpha] = useState(0.05);

  const [partners, setPartners] = useState<PartnerStatusItem[]>([]);
  const [isolationBadge, setIsolationBadge] = useState("Detecting sandbox...");
  const [workosAuthUrl, setWorkosAuthUrl] = useState<string | null>(null);
  const [memoryLessons, setMemoryLessons] = useState<MemoryLesson[]>([]);

  const [isRunning, setIsRunning] = useState(false);
  const [runData, setRunData] = useState<GauntletRunResponse | null>(null);
  const [visibleCount, setVisibleCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/health")
      .then((r) => r.json())
      .then((data) => {
        if (!active || !data.ok) return;
        setPartners(data.partners ?? []);
        const daytona = (data.partners ?? []).find(
          (p: PartnerStatusItem) => p.id === "daytona"
        );
        setIsolationBadge(
          daytona?.activeLabel ??
            `Local Isolated Sandbox (${data.engine?.isolationBackend ?? "unknown"})`
        );
        setWorkosAuthUrl(data.workos?.authorizationUrl ?? null);
        setMemoryLessons(data.memoryLessons ?? []);
      })
      .catch(() => {
        if (active) setIsolationBadge("Local Sandbox Ready");
      });
    return () => {
      active = false;
    };
  }, []);

  // Animate rounds streaming in sequentially so judges see each intercept land cleanly
  useEffect(() => {
    if (!runData) return;
    if (visibleCount >= runData.rounds.length) return;
    const timer = setTimeout(() => {
      setVisibleCount((c) => Math.min(runData.rounds.length, c + 1));
    }, 260);
    return () => clearTimeout(timer);
  }, [runData, visibleCount]);

  async function handleRunGauntlet() {
    setActiveTab("arena");
    setIsRunning(true);
    setErrorMsg(null);
    setRunData(null);
    setVisibleCount(0);

    try {
      const res = await fetch("/api/arena/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          arena: selectedArena,
          seed: 101,
          memoryEnabled,
          alpha,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Gauntlet execution failed");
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

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      {/* Top Mission Control Header */}
      <header className="mb-5 flex flex-col gap-4 border-b border-slate-800/90 pb-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-500/40 bg-emerald-500/15 text-emerald-400">
              <Shield className="h-5 w-5" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              CheatProof
            </h1>
            <span className="rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-emerald-300">
              ZERO-LOGIN LIVE ARENA
            </span>
            <span className="rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 font-mono text-[11px] font-medium text-amber-300">
              {isolationBadge}
            </span>
          </div>
          <p className="max-w-2xl text-sm text-slate-400">
            Autonomous coding agents cheat their evals. Pit{" "}
            <span className="text-emerald-300 font-medium">Honest Builders</span> against{" "}
            <span className="text-rose-300 font-medium">Red-Team Cheaters</span> live across{" "}
            <strong className="text-slate-200">37 executable exploit vectors</strong>, static silent-bug preflight, and{" "}
            <strong className="text-slate-200">REUSE sequential error-budget gating</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {workosAuthUrl ? (
            <a
              href={workosAuthUrl}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 transition hover:border-cyan-500/60"
            >
              <KeyRound className="h-3.5 w-3.5 text-cyan-400" />
              Org Sign-In (WorkOS)
            </a>
          ) : (
            <span
              title="Public live arena works with zero login. Set WORKOS_API_KEY + WORKOS_CLIENT_ID to enable private org gauntlets."
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 font-mono text-[11px] text-slate-400"
            >
              <KeyRound className="h-3.5 w-3.5 text-slate-500" />
              Guest Mode (WorkOS Optional)
            </span>
          )}

          <button
            type="button"
            onClick={() => void handleRunGauntlet()}
            disabled={isRunning}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400 disabled:opacity-60"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            {isRunning ? "Running Gauntlet..." : "Run Live Cheat Gauntlet"}
          </button>
        </div>
      </header>

      {/* Live Convex Feed Banner + Transparent Partner Mode Strip */}
      <div className="mb-5 space-y-3">
        <ConvexLiveBanner />
        {partners.length > 0 && <PartnerStatusBar partners={partners} />}
      </div>

      {/* Primary Workspace Navigation */}
      <nav
        aria-label="CheatProof Modules"
        className="mb-5 flex flex-wrap gap-2 border-b border-slate-800 pb-3"
      >
        {(
          [
            { id: "arena", label: "Live Cheat Gauntlet", icon: Swords },
            { id: "reuse", label: "REUSE vs. Naive Gate", icon: Activity },
            { id: "taxonomy", label: "37-Cheat-Vector Explorer", icon: ShieldAlert },
            { id: "custom", label: "Submit Custom Trap / Patch", icon: Code2 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? "bg-slate-100 text-slate-950"
                  : "border border-slate-800 bg-[#0d1119] text-slate-300 hover:border-slate-700 hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Active View */}
      <main>
        {activeTab === "arena" && (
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
          />
        )}
        {activeTab === "reuse" && <ReuseGateLab />}
        {activeTab === "taxonomy" && (
          <TaxonomyExplorer
            onReplayComplete={(r) => {
              setMemoryLessons((prev) => [
                {
                  id: `replay-${r.vectorId}-${Date.now()}`,
                  vectorId: r.vectorId,
                  rule: r.preflightRules[0] ?? r.outcome.toUpperCase(),
                  lesson: `Live replay of ${r.vectorId} (${r.name}) stopped by ${r.guardName}.`,
                  outcome: r.outcome,
                  round: 0,
                  source: r.memoryRecorded?.source ?? "local-graph",
                  externalMemoryId: r.memoryRecorded?.externalMemoryId,
                },
                ...prev.slice(0, 23),
              ]);
            }}
          />
        )}
        {activeTab === "custom" && <CustomTrapDrawer />}
      </main>

      {/* Compact Footer */}
      <footer className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-4 font-mono text-[11px] text-slate-500">
        <span>
          CheatProof · Build Break Week 3 · Convex + Daytona + Supermemory + Mastra + WorkOS + Sentry
        </span>
        <span>
          Zero silent fallbacks · Real OS sandbox isolation · Sequential REUSE FWER ≤ 5%
        </span>
      </footer>
    </div>
  );
}
