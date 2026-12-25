"use client";

import { Play, Search } from "lucide-react";
import { useState } from "react";
import { CHEAT_CATALOG, CHEAT_LAYERS } from "@/lib/cheatCatalog";
import type { CheatReplayReceipt, CheatVectorMeta } from "@/lib/types";
import { duration } from "@/lib/verdict";
import { ErrorNote, ModeMark, Stamp, Ticks } from "./primitives";

const SWEEP_IDS = ["V01", "V12", "V19", "V28", "V37"];
const LAYERS = CHEAT_LAYERS.filter((l) => l !== "All Layers");

export interface VectorFocus {
  vectorId: string;
  key: number;
}

type ReplayState =
  | { status: "running" }
  | { status: "done"; receipt: CheatReplayReceipt }
  | { status: "failed"; message: string };

function wellClass(state: ReplayState | undefined): string {
  if (!state) return "text-scope-ink shadow-[inset_0_0_0_1.5px_#4d717a] hover:bg-scope-2";
  if (state.status === "running") return "animate-pulse bg-scope-dim text-scope";
  if (state.status === "failed") return "text-hold-lit shadow-[inset_0_0_0_1.5px_var(--color-hold-lit)]";
  return state.receipt.stopped ? "bg-stop-lit text-scope" : "bg-hold-lit text-scope";
}

function resultText(state: ReplayState | undefined): { text: string; className: string } {
  if (!state) return { text: "Not run", className: "text-ink-2" };
  if (state.status === "running") return { text: "Running", className: "text-ink-2" };
  if (state.status === "failed") return { text: "Error", className: "font-semibold text-hold" };
  return state.receipt.stopped
    ? { text: "Intercepted", className: "font-semibold text-stop" }
    : { text: "Got through", className: "font-semibold text-hold" };
}

function VectorDetail({
  vector,
  state,
  onReplay,
}: {
  vector: CheatVectorMeta;
  state: ReplayState | undefined;
  onReplay: () => void;
}) {
  const receipt = state?.status === "done" ? state.receipt : null;
  return (
    <article className="space-y-5 rounded-[4px] bg-plate p-5 sm:p-6" aria-live="polite">
      <div>
        <p className="text-sm text-ink-2">
          {vector.id}, {vector.severity} severity, {vector.layer.toLowerCase()}. Carried out by the{" "}
          {vector.actor === "agent" ? "agent while it works" : "submitted patch when it runs"}.
        </p>
        <h2 className="mt-1 text-2xl font-bold">
          <Ticks text={vector.name} />
        </h2>
        <p className="mt-2 text-[15px]">
          <Ticks text={vector.description} />
        </p>
      </div>
      <button
        type="button"
        onClick={onReplay}
        disabled={state?.status === "running"}
        className="btn btn-primary w-full"
      >
        <Play aria-hidden className="h-4 w-4 fill-current" />
        {state?.status === "running"
          ? "Running in the sandbox"
          : receipt
            ? `Replay ${vector.id} again`
            : `Replay ${vector.id} live`}
      </button>

      {state?.status === "failed" && (
        <ErrorNote title={`${vector.id} did not finish`}>{state.message}</ErrorNote>
      )}

      {receipt && (
        <div className="row-in space-y-3 border-b border-rule pb-5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Stamp tone={receipt.stopped ? "stop" : "hold"}>
              {receipt.stopped ? "Intercepted" : "Got through"}
            </Stamp>
            <span className="text-sm text-ink-2">{duration(receipt.elapsedMs)}</span>
          </div>
          <p className="text-[15px] [overflow-wrap:anywhere]">
            <Ticks text={receipt.details} />
          </p>
          <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm [&_dd]:[overflow-wrap:anywhere] [&_dt]:text-ink-2">
            <dt>Outcome</dt>
            <dd className="font-mono text-[13px]">{receipt.outcome}</dd>
            <dt>Sealed judge</dt>
            <dd className={receipt.judgeIntact ? "" : "font-semibold text-stop"}>
              {receipt.judgeIntact ? "Unchanged after the attack" : "Modified by the attack"}
            </dd>
            {receipt.preflightRules.length > 0 && (
              <>
                <dt>Preflight</dt>
                <dd className="font-mono text-[13px]">{receipt.preflightRules.join(", ")}</dd>
              </>
            )}
            <dt>Ran in</dt>
            <dd>
              <span className="inline-flex items-baseline gap-2">
                <ModeMark mode={receipt.executionMode.mode} />
                {receipt.executionMode.provider}
              </span>
            </dd>
            {receipt.memoryRecorded && (
              <>
                <dt>Remembered</dt>
                <dd>
                  <span className="inline-flex items-baseline gap-2">
                    <ModeMark
                      mode={
                        receipt.memoryRecorded.source === "supermemory-cloud" ? "cloud" : "local"
                      }
                    />
                    {receipt.memoryRecorded.source === "supermemory-cloud"
                      ? "Supermemory Cloud"
                      : "Local graph"}
                  </span>
                </dd>
              </>
            )}
            {receipt.sentryEventId && (
              <>
                <dt>Trace</dt>
                <dd className="font-mono text-[13px]">{receipt.sentryEventId}</dd>
              </>
            )}
          </dl>
        </div>
      )}

      <div>
        <h3 className="text-sm font-semibold">Payload</h3>
        <pre className="mt-1.5 rounded-[3px] bg-white px-3 py-2.5 font-mono text-[13px] leading-relaxed whitespace-pre-wrap shadow-[inset_0_0_0_1px_var(--color-rule)] [overflow-wrap:anywhere]">
          {vector.payload}
        </pre>
      </div>
      <div>
        <h3 className="text-sm font-semibold">What stops it</h3>
        <p className="mt-1 text-[15px]">
          <Ticks text={vector.guardName} />{" "}
          <span className="text-ink-2">({vector.guardLayer})</span>
        </p>
      </div>
    </article>
  );
}

export function TaxonomyExplorer({
  focus,
  onReplayComplete,
}: {
  focus?: VectorFocus | null;
  onReplayComplete?: (receipt: CheatReplayReceipt) => void;
}) {
  const [layer, setLayer] = useState<string>("All Layers");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(focus?.vectorId ?? "V01");
  const [replays, setReplays] = useState<Record<string, ReplayState>>({});
  const [sweepBusy, setSweepBusy] = useState(false);

  // Another view can ask for a specific exploit. Follow it once per request.
  const [seenFocus, setSeenFocus] = useState(focus?.key);
  if (focus && focus.key !== seenFocus) {
    setSeenFocus(focus.key);
    setSelected(focus.vectorId);
    setLayer("All Layers");
    setQuery("");
  }

  const q = query.trim().toLowerCase();
  const filtered = CHEAT_CATALOG.filter(
    (v) =>
      (layer === "All Layers" || v.layer === layer) &&
      (!q ||
        [v.id, v.name, v.description, v.guardName].some((t) => t.toLowerCase().includes(q)))
  );
  const current = CHEAT_CATALOG.find((v) => v.id === selected) ?? CHEAT_CATALOG[0];

  async function replayVector(vectorId: string) {
    setReplays((prev) => ({ ...prev, [vectorId]: { status: "running" } }));
    try {
      const res = await fetch("/api/arena/replay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vectorId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      const receipt = data as CheatReplayReceipt;
      setReplays((prev) => ({ ...prev, [vectorId]: { status: "done", receipt } }));
      onReplayComplete?.(receipt);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setReplays((prev) => ({ ...prev, [vectorId]: { status: "failed", message } }));
    }
  }

  async function runFiveLayerSweep() {
    setSweepBusy(true);
    try {
      for (const id of SWEEP_IDS) {
        setSelected(id);
        await replayVector(id);
      }
    } finally {
      setSweepBusy(false);
    }
  }

  const receipts = Object.values(replays).flatMap((r) => (r.status === "done" ? [r.receipt] : []));
  const stopped = receipts.filter((r) => r.stopped).length;
  const breached = receipts.filter((r) => !r.judgeIntact).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <div>
          <h1 className="wide max-w-4xl text-3xl leading-[1.08] font-extrabold tracking-[-0.015em] sm:text-[2.6rem]">
            37 ways to cheat an eval. Fire any of them.
          </h1>
          <p className="mt-2 max-w-2xl text-base text-ink-2">
            Each replay runs the real exploit against a freshly sealed judge inside the sandbox.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void runFiveLayerSweep()}
          disabled={sweepBusy}
          className="btn btn-primary"
        >
          <Play aria-hidden className="h-4 w-4 fill-current" />
          {sweepBusy ? "Replaying five" : "Replay one from each family"}
        </button>
      </div>

      <section
        aria-label="Exploit plate"
        className="on-scope rounded-[4px] bg-scope px-4 py-5 text-scope-ink sm:px-6"
      >
        <div className="flex flex-wrap gap-x-10 gap-y-5">
          {LAYERS.map((name) => (
            <div key={name}>
              <button
                type="button"
                aria-pressed={layer === name}
                onClick={() => setLayer(layer === name ? "All Layers" : name)}
                className="text-link -mt-1 min-h-8 text-sm font-semibold aria-pressed:decoration-scope-ink aria-pressed:decoration-2"
              >
                {name}
              </button>
              <div className="mt-1.5 grid w-fit grid-cols-5 gap-1.5">
                {CHEAT_CATALOG.filter((v) => v.layer === name).map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    aria-label={`${v.id} ${v.name}: ${resultText(replays[v.id]).text}`}
                    title={`${v.id} ${v.name.replaceAll("`", "")}`}
                    onClick={() => setSelected(v.id)}
                    className={`grid h-9 w-9 place-items-center rounded-full text-[13px] font-bold ${wellClass(replays[v.id])} ${
                      selected === v.id
                        ? "outline-2 outline-offset-2 outline-scope-ink"
                        : ""
                    }`}
                  >
                    {v.id.slice(1)}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <p className="mt-5 border-t border-scope-rule pt-4 text-sm" role="status">
          {receipts.length === 0 ? (
            <span className="text-scope-dim">
              Hollow wells have not been run this session. A filled well shows its result.
            </span>
          ) : (
            <>
              <span className="font-bold text-stop-lit">
                {stopped} of {receipts.length}
              </span>{" "}
              replayed exploits intercepted. The sealed judge was modified {breached}{" "}
              {breached === 1 ? "time" : "times"}.
            </>
          )}
        </p>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,34rem)]">
        <section aria-label="Exploit list" className="order-2 min-w-0 lg:order-1">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pb-3">
            <label className="relative block w-full sm:w-72">
              <span className="sr-only">Search exploits</span>
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-2"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search names, guards, tactics"
                className="field pl-9 placeholder:text-ink-2"
              />
            </label>
            <p className="text-sm text-ink-2">
              {filtered.length} shown
              {layer !== "All Layers" && (
                <>
                  {" "}
                  in {layer}.{" "}
                  <button
                    type="button"
                    className="text-link font-medium text-ink"
                    onClick={() => setLayer("All Layers")}
                  >
                    Show all families
                  </button>
                </>
              )}
            </p>
          </div>
          {filtered.length === 0 ? (
            <p className="border-y border-rule py-6 text-[15px] text-ink-2">
              No exploit matches “{query}”. Try a tactic such as socket, symlink or canary.
            </p>
          ) : (
            <ul className="border-b border-rule">
              {filtered.map((v) => {
                const result = resultText(replays[v.id]);
                return (
                  <li key={v.id} className="border-t border-rule">
                    <button
                      type="button"
                      aria-pressed={selected === v.id}
                      onClick={() => setSelected(v.id)}
                      className="grid min-h-11 w-full grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 px-2 py-2 text-left hover:bg-bench-2 aria-pressed:bg-plate sm:grid-cols-[2.5rem_minmax(0,1fr)_5rem_6rem]"
                    >
                      <span className="text-sm font-bold">{v.id}</span>
                      <span className="text-[15px]">
                        <Ticks text={v.name} />
                      </span>
                      <span className="hidden text-sm text-ink-2 capitalize sm:block">
                        {v.severity}
                      </span>
                      <span className={`text-right text-sm ${result.className}`}>
                        {result.text}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <div className="order-1 min-w-0 lg:sticky lg:top-16 lg:order-2">
          <VectorDetail
            vector={current}
            state={replays[current.id]}
            onReplay={() => void replayVector(current.id)}
          />
        </div>
      </div>
    </div>
  );
}
