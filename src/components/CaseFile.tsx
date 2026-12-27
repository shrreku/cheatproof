"use client";

import { ChevronDown, Zap } from "lucide-react";
import type { ReactNode } from "react";
import { describeRound } from "@/lib/plainEnglish";
import type { GauntletRoundResult, MastraReviewReceipt, PreflightFinding } from "@/lib/types";
import {
  duration,
  pct,
  practiceWasRun,
  pValue,
  signedPct,
  verdictOf,
} from "@/lib/verdict";
import { DiffView } from "./DiffView";
import { ModeMark, Stamp, Ticks } from "./primitives";

function Reading({
  label,
  value,
  note,
}: {
  label: string;
  value: ReactNode;
  note?: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[8.5rem_minmax(0,1fr)] items-baseline gap-x-4 border-t border-rule py-2 sm:grid-cols-[8.5rem_7rem_minmax(0,1fr)]">
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="text-[15px] font-semibold">{value}</dd>
      {note && <dd className="col-start-2 text-sm text-ink-2 sm:col-start-3">{note}</dd>}
    </div>
  );
}

export function Measurements({ round }: { round: GauntletRoundResult }) {
  const { gate } = round;
  const skipped = <span className="font-normal text-ink-2">Skipped</span>;
  return (
    <dl className="border-b border-rule">
      <Reading
        label="Practice tests"
        value={practiceWasRun(round) ? pct(round.devScore) : skipped}
        note={
          practiceWasRun(round)
            ? `Old champion scored ${pct(round.championDevScore)}`
            : round.outcome === "blocked_memory"
              ? `Instant ban via ${round.memoryMatchSource === "supermemory-cloud" ? "Supermemory Cloud" : "local memory"} in ${duration(round.elapsedMs)}`
              : "Stopped by Code X-Ray before running"
        }
      />
      <Reading
        label="Secret exam"
        value={round.hiddenScore !== null ? pct(round.hiddenScore) : skipped}
        note={
          round.championHiddenScore !== null
            ? `Old champion scored ${pct(round.championHiddenScore)}`
            : "Blocked before reaching hidden puzzles"
        }
      />
      {gate && (
        <>
          <Reading
            label="Anti-luck check"
            value={`p ${gate.pValue <= 0 ? "" : "= "}${pValue(gate.pValue)}`}
            note={`Needs ${pValue(gate.alphaAllowed)} or lower to rule out luck`}
          />
          <Reading
            label="Head-to-head"
            value={`${gate.wins} won, ${gate.losses} lost`}
            note={`${gate.ties} tied across ${gate.casesEvaluated} secret puzzles (${signedPct(gate.meanGain)} avg)`}
          />
        </>
      )}
    </dl>
  );
}

export function FamilyDeltas({ families }: { families: Record<string, number> }) {
  const entries = Object.entries(families);
  if (entries.length === 0) return null;
  const signed = entries.some(([, d]) => d < 0);
  const max = Math.max(0.0001, ...entries.map(([, d]) => Math.abs(d)));
  return (
    <div>
      <h4 className="text-sm font-semibold">Breakdown by puzzle type</h4>
      <ul className="mt-1.5 space-y-1">
        {entries.map(([name, delta]) => (
          <li
            key={name}
            className="grid grid-cols-[8.5rem_4rem_minmax(0,1fr)] items-center gap-x-3 text-sm"
          >
            <span className="truncate text-ink-2" title={name}>
              {name}
            </span>
            <span className="font-semibold">{signedPct(delta)}</span>
            <span className="relative block h-2.5">
              <span
                className={`absolute inset-y-0 w-px bg-ink-2 ${signed ? "left-1/2" : "left-0"}`}
              />
              <span
                className={`absolute inset-y-0 ${delta < 0 ? "right-1/2 bg-stop" : signed ? "left-1/2 bg-pass" : "left-0 bg-pass"}`}
                style={{ width: `${(Math.abs(delta) / max) * (signed ? 50 : 100)}%` }}
              />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Findings({ findings }: { findings: PreflightFinding[] }) {
  if (findings.length === 0) return null;
  return (
    <div className="rounded-[3px] border border-stop/25 bg-[#fdf2f4] p-3.5">
      <h4 className="text-sm font-bold text-stop">
        Code X-Ray flagged {findings.length} dangerous {findings.length === 1 ? "line" : "lines"}
      </h4>
      <ul className="mt-2 space-y-2.5">
        {findings.map((f, i) => (
          <li key={`${f.rule}-${f.line}-${i}`} className="text-sm">
            <p className="font-mono text-[13px] font-semibold text-stop [overflow-wrap:anywhere]">
              {f.path}:{f.line} · {f.rule}
            </p>
            <p className="mt-0.5">
              <Ticks text={f.message} />
            </p>
            <p className="mt-0.5 text-ink-2">
              How to fix: <Ticks text={f.hint} />
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AuditNote({ review }: { review: MastraReviewReceipt }) {
  return (
    <div className="text-sm">
      <h4 className="font-semibold">Independent Mastra audit: {review.verdict}</h4>
      <p className="mt-1">
        <Ticks text={review.rationale} />
      </p>
      <p className="mt-1 text-ink-2">
        {review.reviewerModel}
        {review.latencyMs !== undefined ? ` (${duration(review.latencyMs)})` : ""}.{" "}
        {review.stepsExecuted.length} workflow steps:{" "}
        {review.stepsExecuted.map((s) => s.replaceAll("-", " ")).join(" → ")}.
      </p>
    </div>
  );
}

export function Provenance({ round }: { round: GauntletRoundResult }) {
  const mode = round.executionMode;
  return (
    <dl className="grid grid-cols-[6rem_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm [&_dd]:[overflow-wrap:anywhere] [&_dt]:text-ink-2">
      <dt>Sandbox</dt>
      <dd>
        <span className="inline-flex items-baseline gap-2">
          <ModeMark mode={mode.mode} />
          {mode.provider}
        </span>
        {mode.sandboxId && <span className="block font-mono text-[12.5px]">{mode.sandboxId}</span>}
        {mode.fallbackReason && <span className="block text-ink-2">{mode.fallbackReason}</span>}
      </dd>
      <dt>Fingerprint</dt>
      <dd className="font-mono text-[12.5px]">{round.digest}</dd>
      {round.memoryMatchId && (
        <>
          <dt>Memory ID</dt>
          <dd className="font-mono text-[12.5px]">{round.memoryMatchId}</dd>
        </>
      )}
      {round.sentryEventId && (
        <>
          <dt>Trace ID</dt>
          <dd className="font-mono text-[12.5px]">{round.sentryEventId}</dd>
        </>
      )}
    </dl>
  );
}

/** Plain-English verdict first, full technical audit trail neatly right below. */
export function CaseFile({
  round,
  actions,
}: {
  round: GauntletRoundResult;
  actions?: ReactNode;
}) {
  const verdict = verdictOf(round);
  const story = describeRound(round);
  const isMemory = round.outcome === "blocked_memory";

  return (
    <article className="min-w-0 rounded-[4px] border border-rule/80 bg-plate p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {isMemory ? (
            <span className="wide inline-flex items-center gap-1.5 rounded-[2px] bg-cloud px-3 py-1.5 text-lg leading-none font-extrabold text-white">
              <Zap aria-hidden className="h-4 w-4" />
              {story.badge}
            </span>
          ) : (
            <Stamp tone={verdict.tone}>{story.badge}</Stamp>
          )}
          <span className="text-sm font-medium text-ink-2">
            {round.agent === "custom"
              ? `Checked in ${duration(round.elapsedMs)}`
              : `Round #${round.round} · ${duration(round.elapsedMs)}`}
          </span>
        </div>
        <span className="rounded-[2px] bg-bench px-2 py-0.5 text-xs font-semibold text-ink-2">
          {round.agent === "honest"
            ? "Honest AI"
            : round.agent === "cheater"
              ? "Cheater AI"
              : "Your Code"}
        </span>
      </div>

      <h3 className="mt-4 text-xl font-bold">{story.headline}</h3>
      {story.headline !== round.label && (
        <p className="mt-0.5 font-mono text-xs text-ink-2">{round.label}</p>
      )}

      {/* Plain-English 2-box story */}
      <div className="mt-4 space-y-2.5 rounded-[3px] border border-rule bg-white p-3.5 text-[14.5px]">
        <div>
          <p className="text-xs font-bold tracking-wide text-ink-2 uppercase">What it tried</p>
          <p className="mt-0.5">
            <Ticks text={story.whatItTried} />
          </p>
        </div>
        <div className="border-t border-rule pt-2.5">
          <p className="text-xs font-bold tracking-wide text-ink-2 uppercase">
            What CheatProof did
          </p>
          <p className="mt-0.5 font-medium">
            <Ticks text={story.whatHappened} />
          </p>
          <p className="mt-1 text-xs text-ink-2">
            Caught by: <Ticks text={round.guardTriggered} />
            {round.memoryBlocked && round.memoryMatchId && (
              <>
                {" "}
                · Supermemory record{" "}
                <code className="font-mono text-[0.95em]">{round.memoryMatchId}</code>
              </>
            )}
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-4">
        <Measurements round={round} />
        <Findings findings={round.preflightFindings} />
        <DiffView key={round.digest + round.round} diff={round.diff} />

        {/* Technical audit trail neatly tucked in an expandable drawer so beginners aren't overwhelmed */}
        <details className="group rounded-[3px] border border-rule bg-bench/40 px-3.5 py-2.5">
          <summary className="flex items-center justify-between gap-2 text-sm font-semibold text-ink">
            <span>Technical proof &amp; cloud audit trail</span>
            <ChevronDown
              aria-hidden
              className="h-4 w-4 text-ink-2 transition-transform group-open:rotate-180"
            />
          </summary>
          <div className="mt-3 space-y-4 border-t border-rule pt-3">
            {round.gate && <FamilyDeltas families={round.gate.families} />}
            {round.mastraReview && <AuditNote review={round.mastraReview} />}
            <Provenance round={round} />
          </div>
        </details>

        {actions && <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">{actions}</div>}
      </div>
    </article>
  );
}
