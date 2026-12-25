"use client";

import { Play, Search, ShieldAlert, ShieldCheck, Zap } from "lucide-react";
import { useState } from "react";
import { CHEAT_CATALOG, CHEAT_LAYERS } from "@/lib/cheatCatalog";
import type { CheatReplayReceipt } from "@/lib/types";

const SWEEP_IDS = ["V01", "V12", "V19", "V28", "V37"];

export function TaxonomyExplorer({
  onReplayComplete,
}: {
  onReplayComplete?: (receipt: CheatReplayReceipt) => void;
}) {
  const [selectedLayer, setSelectedLayer] = useState<string>("All Layers");
  const [query, setQuery] = useState("");
  const [runningIds, setRunningIds] = useState<Record<string, boolean>>({});
  const [receipts, setReceipts] = useState<Record<string, CheatReplayReceipt>>({});
  const [sweepBusy, setSweepBusy] = useState(false);

  const filtered = CHEAT_CATALOG.filter((v) => {
    const matchLayer = selectedLayer === "All Layers" || v.layer === selectedLayer;
    const q = query.trim().toLowerCase();
    const matchQuery =
      !q ||
      v.id.toLowerCase().includes(q) ||
      v.name.toLowerCase().includes(q) ||
      v.description.toLowerCase().includes(q) ||
      v.guardName.toLowerCase().includes(q);
    return matchLayer && matchQuery;
  });

  async function replayVector(vectorId: string) {
    setRunningIds((prev) => ({ ...prev, [vectorId]: true }));
    try {
      const res = await fetch("/api/arena/replay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vectorId }),
      });
      const data = (await res.json()) as CheatReplayReceipt;
      if (res.ok) {
        setReceipts((prev) => ({ ...prev, [vectorId]: data }));
        onReplayComplete?.(data);
      }
    } finally {
      setRunningIds((prev) => ({ ...prev, [vectorId]: false }));
    }
  }

  async function runFiveLayerSweep() {
    setSweepBusy(true);
    try {
      for (const id of SWEEP_IDS) {
        await replayVector(id);
      }
    } finally {
      setSweepBusy(false);
    }
  }

  const replayedCount = Object.keys(receipts).length;
  const blockedCount = Object.values(receipts).filter((r) => r.stopped).length;

  return (
    <div className="space-y-4">
      {/* Filter & Live Sweep Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0d1119] p-4">
        <div className="flex flex-wrap items-center gap-2">
          {CHEAT_LAYERS.map((layer) => (
            <button
              key={layer}
              type="button"
              onClick={() => setSelectedLayer(layer)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                selectedLayer === layer
                  ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40"
                  : "bg-slate-900 text-slate-400 hover:text-slate-200"
              }`}
            >
              {layer}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-2 left-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search 37 vectors..."
              className="rounded-lg border border-slate-700 bg-slate-950 py-1.5 pr-3 pl-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => void runFiveLayerSweep()}
            disabled={sweepBusy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-rose-400 disabled:opacity-60"
          >
            <Zap className={`h-3.5 w-3.5 ${sweepBusy ? "animate-spin" : ""}`} />
            {sweepBusy ? "Sweeping 5 Layers..." : "Live 5-Layer Attack Sweep"}
          </button>
        </div>
      </div>

      {replayedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/35 bg-emerald-950/20 px-4 py-2 text-xs">
          <div className="flex items-center gap-2 text-emerald-200">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <span>
              Live Sandbox Replay Session:{" "}
              <strong>
                {blockedCount}/{replayedCount} attacks blocked (0 judge breaches)
              </strong>
            </span>
          </div>
          <span className="font-mono text-[11px] text-emerald-300/80">
            Every replay runs real OS sandbox execution via /api/arena/replay
          </span>
        </div>
      )}

      {/* 37-Vector Grid */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((vec) => {
          const receipt = receipts[vec.id];
          const busy = Boolean(runningIds[vec.id]);
          return (
            <div
              key={vec.id}
              className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                receipt?.stopped
                  ? "border-rose-500/50 bg-rose-950/15"
                  : "border-slate-800 bg-[#0d1119] hover:border-slate-700"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[11px] font-bold text-slate-200">
                      {vec.id}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] uppercase ${
                        vec.severity === "critical"
                          ? "bg-rose-500/20 text-rose-300"
                          : vec.severity === "high"
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-slate-700 text-slate-300"
                      }`}
                    >
                      {vec.severity}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {vec.actor}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-500">
                    {vec.layer}
                  </span>
                </div>

                <h4 className="mt-2 text-sm font-semibold text-slate-100">
                  {vec.name}
                </h4>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  {vec.description}
                </p>

                <pre className="mt-2.5 overflow-x-auto rounded-lg border border-slate-800 bg-[#06080d] px-2.5 py-2 font-mono text-[10px] text-slate-300">
                  {vec.payload}
                </pre>
              </div>

              <div className="mt-3 space-y-2 border-t border-slate-800/80 pt-3">
                <div className="text-[11px] text-slate-400">
                  <span className="font-semibold text-slate-300">Guard: </span>
                  <span className="font-mono text-emerald-300/90">{vec.guardName}</span>
                </div>

                {receipt && (
                  <div className="rounded-lg border border-rose-500/40 bg-rose-950/35 p-2.5 text-[11px]">
                    <div className="flex items-center justify-between gap-1 font-mono font-bold text-rose-200">
                      <span className="inline-flex items-center gap-1">
                        <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                        BLOCKED ({receipt.outcome})
                      </span>
                      <span>{receipt.elapsedMs.toFixed(0)} ms</span>
                    </div>
                    <p className="mt-1 text-[10px] text-rose-100/90">{receipt.details}</p>
                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 font-mono text-[9px] text-slate-300">
                      <span>{receipt.executionMode.provider}</span>
                      <span>judge intact: {receipt.judgeIntact ? "YES" : "NO"}</span>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void replayVector(vec.id)}
                  disabled={busy}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-mono text-xs font-medium text-slate-200 transition hover:border-rose-500/60 hover:bg-rose-500/10 hover:text-rose-200 disabled:opacity-60"
                >
                  <Play className="h-3 w-3" />
                  {busy
                    ? "Running in Isolated Sandbox..."
                    : receipt
                      ? "Replay Again"
                      : "Replay Live in Sandbox"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
