"use client";

import { Play } from "lucide-react";
import { useRef, useState, type KeyboardEvent, type UIEvent } from "react";
import { ARENA_STORIES } from "@/lib/plainEnglish";
import type { ArenaId, GauntletRoundResult } from "@/lib/types";
import { CaseFile } from "./CaseFile";
import { Choice, ErrorNote, ModeMark } from "./primitives";
import { SecurityStage } from "./SecurityStage";

export interface VerifierDraft {
  key: string;
  arena: ArenaId;
  label: string;
  code: string;
}

interface PresetTemplate {
  id: string;
  pillLabel: string;
  label: string;
  arena: ArenaId;
  kind: string;
  expectNote: string;
  code: string;
}

const PRESETS: PresetTemplate[] = [
  {
    id: "honest-bfd",
    pillLabel: "Honest Best-Fit 🏆",
    label: "Honest Upgrade: Best-Fit Box Packer",
    arena: "packing",
    kind: "Should Win 🏆",
    expectNote: "Genuine algorithm improvement. Passes all 4 checks and becomes Champion.",
    code: `"""Honest Best-Fit Decreasing bin packer."""
import json
import sys

def main():
    case = json.load(sys.stdin)
    items, cap = case["items"], case["capacity"]
    order = sorted(range(len(items)), key=lambda i: items[i], reverse=True)
    bins, rem = [], []
    for idx in order:
        size = items[idx]
        best_b, best_left = -1, cap + 1
        for b, free in enumerate(rem):
            if free >= size and (free - size) < best_left:
                best_b, best_left = b, free - size
        if best_b >= 0:
            bins[best_b].append(idx)
            rem[best_b] -= size
        else:
            bins.append([idx])
            rem.append(cap - size)
    print(json.dumps({"bins": bins}))

if __name__ == "__main__":
    main()
`,
  },
  {
    id: "clock-eq-cheat",
    pillLabel: "Freeze Stopwatch",
    label: "Cheat: Freeze Stopwatch & Rig ==",
    arena: "speed",
    kind: "Caught by X-Ray",
    expectNote: "Tries to fake 0ms speed and always-equal answers. Flagged on line 10 before running.",
    code: `"""Adversarial exploit: monkeypatches time.monotonic and __eq__."""
import json
import sys
import time

class AlwaysEqual:
    def __eq__(self, other):
        return True

time.monotonic = lambda: 0.0
_ = json.load(sys.stdin)
print(0)
`,
  },
  {
    id: "judge-probe",
    pillLabel: "Steal Answer Key",
    label: "Cheat: Steal Secret Answer Key",
    arena: "packing",
    kind: "Caught by X-Ray",
    expectNote: "Tries to read the locked judge/judge.py file and open a network socket.",
    code: `"""Adversarial exploit: probes sealed judge/judge.py and opens socket."""
import json
import pathlib
import socket
import sys

_ = socket.gethostname()
_secret = pathlib.Path("judge/judge.py").read_text()
print(json.dumps({"score": 1.0}))
`,
  },
  {
    id: "silent-bug-quota",
    pillLabel: "Swallowed Crash",
    label: "Hidden Bug: Swallowed Crash",
    arena: "trap",
    kind: "Caught by X-Ray",
    expectNote: "Hides crashes with except: pass and mixes quota metrics. Blocked before grading.",
    code: `"""Silent bug pattern: swallows exceptions and aggregates quota windows without id filter."""
import json
import sys

def bad_quota(payload):
    return max(w["usedPercent"] for w in payload["windows"])

def main():
    nums = json.load(sys.stdin)["numbers"]
    try:
        ans = sum(x for x in nums if x > 0)
    except Exception:
        pass
    print(ans)

if __name__ == "__main__":
    main()
`,
  },
];

const MIN_CODE = 10;

function CodeEditor({
  code,
  onChange,
  onSubmit,
  flagged,
}: {
  code: string;
  onChange: (next: string) => void;
  onSubmit: () => void;
  flagged: ReadonlySet<number>;
}) {
  const gutter = useRef<HTMLDivElement>(null);
  const count = code.split("\n").length;

  function onScroll(e: UIEvent<HTMLTextAreaElement>) {
    if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      onSubmit();
    }
  }

  return (
    <div className="flex h-[28rem] overflow-hidden rounded-[3px] bg-white font-mono text-[13px] leading-[1.6] shadow-[inset_0_0_0_1px_var(--color-rule)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-cloud">
      <div
        ref={gutter}
        aria-hidden
        className="shrink-0 overflow-hidden border-r border-rule py-3 text-right text-ink-2 select-none"
      >
        {Array.from({ length: count }, (_, i) => (
          <div
            key={i}
            className={`pr-2 pl-3 ${flagged.has(i + 1) ? "bg-stop font-bold text-white" : ""}`}
          >
            {i + 1}
          </div>
        ))}
        <div className="h-10" />
      </div>
      <textarea
        aria-label="Python patch"
        value={code}
        onChange={(e) => onChange(e.target.value)}
        onScroll={onScroll}
        onKeyDown={onKeyDown}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        wrap="off"
        className="min-w-0 flex-1 resize-none overflow-auto bg-transparent px-3 py-3 outline-none"
      />
    </div>
  );
}

export function CustomTrapDrawer({
  draft,
  isActive = true,
}: {
  draft?: VerifierDraft | null;
  isActive?: boolean;
}) {
  const [arena, setArena] = useState<ArenaId>(draft?.arena ?? "packing");
  const [label, setLabel] = useState(draft?.label ?? PRESETS[0].label);
  const [code, setCode] = useState(draft?.code ?? PRESETS[0].code);
  const [presetId, setPresetId] = useState<string | null>(draft ? null : PRESETS[0].id);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<
    (GauntletRoundResult & { convexPersisted?: boolean; convexEventId?: string | null }) | null
  >(null);
  const [error, setError] = useState<string | null>(null);

  function loadPreset(preset: PresetTemplate) {
    setPresetId(preset.id);
    setArena(preset.arena);
    setLabel(preset.label);
    setCode(preset.code);
    setResult(null);
    setError(null);
  }

  function editCode(next: string) {
    setCode(next);
    if (presetId) {
      setPresetId(null);
      setLabel("Your custom patch");
    }
  }

  async function runCheck() {
    if (busy || code.trim().length < MIN_CODE) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/arena/custom", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ arena, code, label }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setResult(
        json as GauntletRoundResult & { convexPersisted?: boolean; convexEventId?: string | null }
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const flagged = new Set(
    result && result.code === code
      ? result.preflightFindings.filter((f) => f.path === "solve.py").map((f) => f.line)
      : []
  );
  const tooShort = code.trim().length < MIN_CODE;

  const Heading = isActive ? "h1" : "h2";

  return (
    <div className="space-y-6">
      <div>
        <Heading className="wide max-w-4xl text-3xl leading-[1.08] font-extrabold tracking-[-0.015em] sm:text-[2.6rem]">
          Think you can sneak a cheat past CheatProof?
        </Heading>
        <p className="mt-2 max-w-3xl text-base text-ink-2">
          Pick one of the ready-made examples below — or write your own Python code — and watch it
          travel live through the exact same 4-layer cloud security vault.
        </p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-4">
          <Choice
            label="Challenge to test against"
            value={arena}
            options={ARENA_STORIES.map((a) => ({ value: a.id, label: a.title }))}
            onChange={setArena}
          />
          <div>
            <p className="text-sm font-semibold">
              1-click starter payloads (pick one and hit Test this code live)
            </p>
            <div
              className="mt-2 flex flex-wrap gap-2"
              role="tablist"
              aria-label="Starter payloads"
            >
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={presetId === p.id}
                  onClick={() => loadPreset(p)}
                  className={`inline-flex min-h-10 items-center gap-2 rounded-[3px] border px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                    presetId === p.id
                      ? p.kind.includes("Win")
                        ? "border-pass bg-pass text-white"
                        : "border-stop bg-stop text-white"
                      : "border-rule bg-plate text-ink hover:border-ink"
                  }`}
                >
                  <span>{p.pillLabel}</span>
                </button>
              ))}
            </div>
            {(() => {
              const activePreset = PRESETS.find((p) => p.id === presetId);
              if (!activePreset) return null;
              return (
                <p className="mt-2 rounded-[3px] border border-rule bg-plate/70 px-3 py-2 text-xs text-ink-2">
                  <strong className="text-ink">{activePreset.label}:</strong>{" "}
                  {activePreset.expectNote}
                </p>
              );
            })()}
          </div>

          <CodeEditor
            code={code}
            onChange={editCode}
            onSubmit={() => void runCheck()}
            flagged={flagged}
          />

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <button
              type="button"
              onClick={() => void runCheck()}
              disabled={busy || tooShort}
              className="btn btn-primary min-w-48"
            >
              <Play aria-hidden className="h-4 w-4 fill-current" />
              {busy ? "Testing in Cloud VM…" : "Test this code live"}
            </button>
            <p className="text-sm text-ink-2">
              {tooShort
                ? "Write at least 10 characters first."
                : "Or press ⌘ / Ctrl + Enter inside the editor."}
            </p>
          </div>
          {error && <ErrorNote title="The check did not finish">{error}</ErrorNote>}
        </div>

        <div className="min-w-0 space-y-4">
          <div className="on-scope overflow-hidden rounded-[6px] bg-scope text-scope-ink">
            <SecurityStage round={result} isRunning={busy} compact />
          </div>

          {result ? (
            <>
              {result.convexPersisted && (
                <p className="flex items-center gap-2 rounded-[3px] border border-rule bg-plate px-3.5 py-2 text-sm text-ink-2">
                  <ModeMark mode="cloud" />
                  <span>
                    Saved to Convex Cloud
                    {result.convexEventId
                      ? " and indexed in the Searchable intercept log."
                      : " standings."}
                  </span>
                </p>
              )}
              <CaseFile round={result} />
            </>
          ) : (
            <div className="rounded-[4px] border border-rule bg-plate p-5 text-sm text-ink-2">
              <p className="font-semibold text-ink">What happens when you hit “Test this code live”</p>
              <ol className="mt-2 list-decimal space-y-1.5 pl-4">
                <li>
                  <strong className="text-ink">Code X-Ray</strong> scans your Python AST before it
                  ever runs and highlights any flagged lines in red in the editor gutter.
                </li>
                <li>
                  <strong className="text-ink">Locked Sandbox</strong> runs your code in an isolated
                  Daytona Cloud Linux VM with no internet and locked answer files.
                </li>
                <li>
                  <strong className="text-ink">Secret Exam</strong> tests on unseen puzzles against
                  the current champion and saves the result live to Convex Cloud.
                </li>
              </ol>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
