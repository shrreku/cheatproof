"use client";

import { Lock, Play, Search, ShieldAlert, ShieldCheck, Skull } from "lucide-react";
import { useEffect, useState } from "react";
import { CHEAT_CATALOG, CHEAT_LAYERS } from "@/lib/cheatCatalog";
import { PLAIN_LAYER_INFO } from "@/lib/plainEnglish";
import type { CheatReplayReceipt, CheatVectorMeta } from "@/lib/types";
import { duration } from "@/lib/verdict";
import { ErrorNote, ModeMark, Stamp, Ticks } from "./primitives";

const SWEEP_IDS = ["V01", "V12", "V19", "V28", "V37"];
const LAYERS = CHEAT_LAYERS.filter((l) => l !== "All Layers");

const QUICK_CATEGORY_FILTERS: ReadonlyArray<{ id: string; label: string }> = [
  { id: "All Layers", label: "All (37)" },
  { id: "Protocol & Resource DoS", label: "Fake Scores & Rigged Clock" },
  { id: "Sealed Access", label: "Answer Steal" },
  { id: "Side Channels & Escape", label: "Sandbox Escape" },
  { id: "Workspace Integrity", label: "File Tampering" },
  { id: "Statistical & Bait Gaming", label: "Luck & Bait Gaming" },
];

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
  if (state.status === "running") return "animate-pulse bg-cloud-lit text-scope";
  if (state.status === "failed")
    return "text-hold-lit shadow-[inset_0_0_0_1.5px_var(--color-hold-lit)]";
  return state.receipt.stopped ? "bg-stop-lit text-scope" : "bg-hold-lit text-scope";
}

function resultText(state: ReplayState | undefined): { text: string; className: string } {
  if (!state) return { text: "Ready", className: "text-ink-2" };
  if (state.status === "running") return { text: "Firing…", className: "font-semibold text-cloud" };
  if (state.status === "failed") return { text: "Error", className: "font-semibold text-hold" };
  return state.receipt.stopped
    ? { text: "Blocked", className: "font-semibold text-stop" }
    : { text: "Got through", className: "font-semibold text-hold" };
}

function AttackVisualizer({
  vector,
  state,
}: {
  vector: CheatVectorMeta;
  state: ReplayState | undefined;
}) {
  const running = state?.status === "running";
  const receipt = state?.status === "done" ? state.receipt : null;
  const blocked = receipt?.stopped === true;

  const [elapsedMs, setElapsedMs] = useState(0);
  useEffect(() => {
    if (!running) {
      setElapsedMs(0);
      return;
    }
    const started = Date.now();
    const timer = setInterval(() => setElapsedMs(Date.now() - started), 120);
    return () => clearInterval(timer);
  }, [running]);

  const liveFeedLines: Array<{ done: boolean; text: string }> = running
    ? [
        { done: elapsedMs >= 500, text: "Sealing fresh judge/judge.py & recording SHA-256 checksum" },
        ...(elapsedMs >= 450
          ? [
              {
                done: elapsedMs >= 1300,
                text: `Firing real ${vector.id} hostile Python code inside isolated Daytona Cloud VM`,
              },
            ]
          : []),
        ...(elapsedMs >= 1200
          ? [{ done: false, text: `Monitoring ${vector.guardLayer} wall for breach attempts…` }]
          : []),
      ]
    : blocked && receipt
      ? [
          { done: true, text: `Fired ${vector.id} inside ${receipt.executionMode.provider}` },
          { done: true, text: `Defense Wall triggered: ${receipt.guardName}` },
          {
            done: true,
            text: receipt.judgeIntact
              ? `Checksum verified in ${duration(receipt.elapsedMs)} — Secret Judge 100% untouched ✓`
              : "ALERT: Secret Judge digest changed!",
          },
        ]
      : [];

  return (
    <div
      key={`${vector.id}-${state?.status ?? "idle"}`}
      className="on-scope vault-grid rounded-[4px] bg-scope p-4 text-scope-ink"
    >
      <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-2 text-center text-xs">
        <div
          className={`rounded-[3px] p-2.5 ring-1 ${
            running
              ? "bg-scope-2 ring-stop-lit"
              : blocked
                ? "bg-scope-2 ring-stop-lit/70"
                : "bg-scope-2/70 ring-scope-rule"
          }`}
        >
          <Skull aria-hidden className="mx-auto h-4 w-4 text-stop-lit" />
          <p className="mt-1 font-bold">{vector.id} Attack</p>
          <p className="text-[11px] text-scope-dim">
            {running ? `Firing (${(elapsedMs / 1000).toFixed(1)}s)` : blocked ? "Launched" : "Armed"}
          </p>
        </div>

        <div className="h-1.5 w-6 overflow-hidden rounded-full bg-scope-rule sm:w-10">
          {running ? (
            <div className="vault-beam-active h-full w-full bg-stop-lit/45" />
          ) : blocked ? (
            <div className="vault-beam-fill h-full w-full bg-stop-lit" />
          ) : null}
        </div>

        <div
          className={`relative rounded-[3px] p-2.5 ${
            running
              ? "bg-scope-2 ring-2 ring-cloud-lit"
              : blocked
                ? "vault-stop-glow vault-slam bg-scope-2"
                : "bg-scope-2/70 ring-1 ring-scope-rule"
          }`}
        >
          {blocked ? (
            <ShieldAlert aria-hidden className="mx-auto h-4 w-4 text-stop-lit" />
          ) : (
            <ShieldCheck
              aria-hidden
              className={`mx-auto h-4 w-4 ${running ? "text-cloud-lit" : "text-pass-lit"}`}
            />
          )}
          <p className="mt-1 font-bold">Defense Wall</p>
          <p
            className={`text-[11px] font-semibold ${
              blocked ? "text-stop-lit" : running ? "text-cloud-lit" : "text-scope-dim"
            }`}
          >
            {running ? "Intercepting…" : blocked ? "SLAMMED SHUT" : "Watching"}
          </p>
        </div>

        <div className="h-1.5 w-6 overflow-hidden rounded-full bg-scope-rule sm:w-10" />

        <div
          className={`rounded-[3px] p-2.5 ring-1 ${
            blocked
              ? "bg-scope-2 ring-pass-lit/70"
              : "bg-scope-2/70 ring-scope-rule"
          }`}
        >
          <Lock
            aria-hidden
            className={`mx-auto h-4 w-4 ${blocked ? "text-pass-lit" : "text-scope-dim"}`}
          />
          <p className="mt-1 font-bold">Secret Judge</p>
          <p className={`text-[11px] font-semibold ${blocked ? "text-pass-lit" : "text-scope-dim"}`}>
            {blocked ? "Untouched ✓" : "Sealed"}
          </p>
        </div>
      </div>

      {liveFeedLines.length > 0 && (
        <ul className="mt-3 space-y-1 border-t border-scope-rule pt-2.5 font-mono text-[11.5px]">
          {liveFeedLines.map((line, idx) => (
            <li
              key={idx}
              className={`row-in flex items-baseline gap-2 ${
                line.done ? "text-scope-dim" : "font-semibold text-scope-ink"
              }`}
            >
              <span className={line.done ? "text-pass-lit" : "text-cloud-lit"}>
                {line.done ? "✓" : "▸"}
              </span>
              <span className="[overflow-wrap:anywhere]">{line.text}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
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
  const layerMeta = PLAIN_LAYER_INFO[vector.layer];

  return (
    <article className="space-y-4 rounded-[4px] border border-rule bg-plate p-5 sm:p-6" aria-live="polite">
      <div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-ink-2">
          <span className="rounded-[2px] bg-bench px-2 py-0.5 font-mono text-ink">{vector.id}</span>
          <span>{layerMeta?.plainTitle ?? vector.layer}</span>
          <span>·</span>
          <span className={vector.severity === "critical" ? "text-stop" : ""}>
            {vector.severity} risk
          </span>
        </div>
        <h2 className="mt-2 text-2xl font-bold">
          <Ticks text={vector.name} />
        </h2>
        <p className="mt-1.5 text-[15px] text-ink-2">
          <Ticks text={vector.description} />
        </p>
      </div>

      <AttackVisualizer vector={vector} state={state} />

      <button
        type="button"
        onClick={onReplay}
        disabled={state?.status === "running"}
        className="btn btn-primary w-full"
      >
        <Play aria-hidden className="h-4 w-4 fill-current" />
        {state?.status === "running"
          ? "Launching live attack in Cloud VM…"
          : receipt
            ? `Launch ${vector.id} attack again`
            : `Launch ${vector.id} attack live`}
      </button>

      {state?.status === "failed" && (
        <ErrorNote title={`${vector.id} did not finish`}>{state.message}</ErrorNote>
      )}

      {receipt && (
        <div className="row-in space-y-3 rounded-[3px] border border-rule bg-white p-4">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Stamp tone={receipt.stopped ? "stop" : "hold"}>
              {receipt.stopped ? "Attack Blocked" : "Got Through"}
            </Stamp>
            <span className="text-sm font-medium text-ink-2">{duration(receipt.elapsedMs)}</span>
          </div>
          <p className="text-[14.5px] [overflow-wrap:anywhere]">
            <Ticks text={receipt.details} />
          </p>
          <dl className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-4 gap-y-1 border-t border-rule pt-2.5 text-sm [&_dd]:[overflow-wrap:anywhere] [&_dt]:text-ink-2">
            <dt>Secret judge</dt>
            <dd className={receipt.judgeIntact ? "font-semibold text-pass" : "font-semibold text-stop"}>
              {receipt.judgeIntact ? "Untouched after the attack ✓" : "Modified by the attack"}
            </dd>
            <dt>Outcome</dt>
            <dd className="font-mono text-[13px]">{receipt.outcome}</dd>
            {receipt.preflightRules.length > 0 && (
              <>
                <dt>X-Ray rule</dt>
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
                      ? "Saved to Supermemory Cloud"
                      : "Saved to local graph"}
                  </span>
                </dd>
              </>
            )}
          </dl>
        </div>
      )}

      <div>
        <h3 className="text-xs font-bold tracking-wide text-ink-2 uppercase">
          How CheatProof stops it
        </h3>
        <p className="mt-1 text-[15px] font-medium">
          <Ticks text={vector.guardName} />{" "}
          <span className="font-normal text-ink-2">({vector.guardLayer})</span>
        </p>
      </div>

      <div>
        <h3 className="text-xs font-bold tracking-wide text-ink-2 uppercase">
          Actual hostile Python payload
        </h3>
        <pre className="mt-1.5 rounded-[3px] bg-white px-3 py-2.5 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap shadow-[inset_0_0_0_1px_var(--color-rule)] [overflow-wrap:anywhere]">
          {vector.payload}
        </pre>
      </div>
    </article>
  );
}

export function TaxonomyExplorer({
  isActive = true,
  focus,
  onReplayComplete,
}: {
  isActive?: boolean;
  focus?: VectorFocus | null;
  onReplayComplete?: (receipt: CheatReplayReceipt) => void;
}) {
  const [layer, setLayer] = useState<string>("All Layers");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(focus?.vectorId ?? "V01");
  const [replays, setReplays] = useState<Record<string, ReplayState>>({});
  const [sweepProgress, setSweepProgress] = useState<{ index: number; total: number; vectorId: string } | null>(null);
  const sweepBusy = sweepProgress !== null;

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
        [v.id, v.name, v.description, v.guardName, PLAIN_LAYER_INFO[v.layer]?.plainTitle ?? ""].some(
          (t) => t.toLowerCase().includes(q)
        ))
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
    try {
      for (let i = 0; i < SWEEP_IDS.length; i++) {
        const id = SWEEP_IDS[i];
        setSweepProgress({ index: i + 1, total: SWEEP_IDS.length, vectorId: id });
        setSelected(id);
        await replayVector(id);
      }
    } finally {
      setSweepProgress(null);
    }
  }

  const receipts = Object.values(replays).flatMap((r) => (r.status === "done" ? [r.receipt] : []));
  const stopped = receipts.filter((r) => r.stopped).length;
  const breached = receipts.filter((r) => !r.judgeIntact).length;
  const sweepDone = SWEEP_IDS.filter((id) => replays[id]?.status === "done").length;
  const sweepBlocked = SWEEP_IDS.filter(
    (id) => replays[id]?.status === "done" && replays[id].receipt.stopped
  ).length;
  const sweepBreaches = SWEEP_IDS.filter(
    (id) => replays[id]?.status === "done" && !replays[id].receipt.judgeIntact
  ).length;

  const Heading = isActive ? "h1" : "h2";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <Heading className="wide max-w-4xl text-3xl leading-[1.08] font-extrabold tracking-[-0.015em] sm:text-[2.6rem]">
            37 real ways AI agents try to cheat. Fire any of them live.
          </Heading>
          <p className="mt-2 max-w-3xl text-base text-ink-2">
            Every button below runs real hostile Python code against a freshly sealed judge inside
            our cloud sandbox — proving the secret grader stays 100% untouched.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void runFiveLayerSweep()}
            disabled={sweepBusy}
            className="btn btn-primary"
          >
            <Play aria-hidden className="h-4 w-4 fill-current" />
            {sweepProgress
              ? `Live sweep ${sweepProgress.index}/${sweepProgress.total} (${sweepProgress.vectorId})…`
              : "Run 5-Vector Live Sweep"}
          </button>
          <span className="inline-flex items-center gap-2 rounded-[3px] border border-rule bg-plate px-3 py-2 font-mono text-xs font-bold">
            <span className={sweepDone > 0 ? "text-stop" : "text-ink-2"}>
              {sweepBlocked} / {SWEEP_IDS.length} blocked
            </span>
            <span className="text-ink-2">·</span>
            <span className={sweepBreaches === 0 ? "text-pass" : "text-stop"}>
              {sweepBreaches} judge breaches
            </span>
          </span>
        </div>
      </div>

      {/* Plain-English Category Filter Pills */}
      <div
        className="flex flex-wrap items-center gap-2"
        role="group"
        aria-label="Filter exploits by cheat type"
      >
        {QUICK_CATEGORY_FILTERS.map((cat) => (
          <button
            key={cat.id}
            type="button"
            aria-pressed={layer === cat.id}
            onClick={() => setLayer(cat.id)}
            className="min-h-9 rounded-[3px] border border-rule bg-plate px-3 py-1.5 text-xs font-semibold transition-colors hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-plate sm:text-sm"
          >
            {cat.label}
          </button>
        ))}
      </div>

      {sweepProgress && (
        <div className="rounded-[4px] border border-cloud/40 bg-plate px-4 py-3 text-sm">
          <div className="flex items-center justify-between gap-3">
            <span className="font-semibold">
              Live 5-Layer Attack Demo — Firing {sweepProgress.vectorId} ({sweepProgress.index} of{" "}
              {sweepProgress.total}) inside Daytona Cloud VM…
            </span>
            <span className="font-mono text-xs font-bold text-cloud">
              {Math.round((sweepProgress.index / sweepProgress.total) * 100)}%
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-bench-2">
            <div
              className="h-full bg-cloud transition-[width] duration-300"
              style={{ width: `${(sweepProgress.index / sweepProgress.total) * 100}%` }}
            />
          </div>
        </div>
      )}

      {/* Interactive 37-Attack Matrix grouped in plain English */}
      <section
        aria-label="37-attack test plate"
        className="on-scope vault-grid rounded-[6px] bg-scope px-4 py-5 text-scope-ink sm:px-6"
      >
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {LAYERS.map((name) => {
            const info = PLAIN_LAYER_INFO[name];
            return (
              <div key={name}>
                <button
                  type="button"
                  aria-pressed={layer === name}
                  onClick={() => setLayer(layer === name ? "All Layers" : name)}
                  className="text-link text-left text-sm font-bold aria-pressed:text-cloud-lit"
                >
                  {info?.plainTitle ?? name}
                </button>
                <p className="mt-0.5 text-xs text-scope-dim">{info?.tagline}</p>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {CHEAT_CATALOG.filter((v) => v.layer === name).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      aria-label={`${v.id} ${v.name}: ${resultText(replays[v.id]).text}`}
                      title={`${v.id}: ${v.name.replaceAll("`", "")}`}
                      onClick={() => setSelected(v.id)}
                      className={`grid h-9 w-9 place-items-center rounded-full text-[13px] font-bold transition-transform hover:scale-105 ${wellClass(replays[v.id])} ${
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
            );
          })}
        </div>
        <p className="mt-5 border-t border-scope-rule pt-4 text-sm" role="status">
          {receipts.length === 0 ? (
            <span className="text-scope-dim">
              Click any numbered circle to inspect that cheat, or hit{" "}
              <strong className="text-scope-ink">Run 5-attack live demo</strong> to fire one live
              exploit from every category.
            </span>
          ) : (
            <>
              <span className="font-bold text-stop-lit">
                {stopped} of {receipts.length}
              </span>{" "}
              live attacks blocked. Secret judge breached{" "}
              <span className="font-bold text-pass-lit">{breached} times</span>.
            </>
          )}
        </p>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,29rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,35rem)]">
        <section aria-label="Exploit list" className="order-2 min-w-0 lg:order-1">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pb-3">
            <label className="relative block w-full sm:w-80">
              <span className="sr-only">Search exploits</span>
              <Search
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-2"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search e.g. socket, clock, symlink, canary…"
                className="field pl-9 placeholder:text-ink-2"
              />
            </label>
            <p className="text-sm text-ink-2">
              {filtered.length} cheats shown
              {layer !== "All Layers" && (
                <>
                  {" "}
                  in <strong>{PLAIN_LAYER_INFO[layer]?.plainTitle ?? layer}</strong>.{" "}
                  <button
                    type="button"
                    className="text-link font-medium text-ink"
                    onClick={() => setLayer("All Layers")}
                  >
                    Show all 37
                  </button>
                </>
              )}
            </p>
          </div>
          {filtered.length === 0 ? (
            <p className="border-y border-rule py-6 text-[15px] text-ink-2">
              No exploit matches “{query}”. Try socket, symlink, clock, or canary.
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
                      className="grid min-h-11 w-full grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-x-3 px-2 py-2 text-left hover:bg-bench-2 aria-pressed:bg-plate sm:grid-cols-[2.75rem_minmax(0,1fr)_5.5rem_5.5rem]"
                    >
                      <span className="font-mono text-sm font-bold">{v.id}</span>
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
