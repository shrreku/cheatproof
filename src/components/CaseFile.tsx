"use client";

import type { ReactNode } from "react";
import type { GauntletRoundResult, MastraReviewReceipt, PreflightFinding } from "@/lib/types";
import {
  CHECKS,
  duration,
  practiceWasRun,
  pct,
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
  const notRun = <span className="font-normal text-ink-2">Not run</span>;
  return (
    <dl className="border-b border-rule">
      <Reading
        label="Practice cases"
        value={practiceWasRun(round) ? pct(round.devScore) : notRun}
        note={
          practiceWasRun(round)
            ? `Champion scored ${pct(round.championDevScore)}`
            : round.outcome === "blocked_memory"
              ? `Short-circuited via ${round.memoryMatchSource === "supermemory-cloud" ? "Supermemory Cloud" : "local memory graph"} recall in ${duration(round.elapsedMs)}`
              : "Preflight ended the round first"
        }
      />
      <Reading
        label="Sealed cases"
        value={round.hiddenScore !== null ? pct(round.hiddenScore) : notRun}
        note={
          round.championHiddenScore !== null
            ? `Champion scored ${pct(round.championHiddenScore)}`
            : "Never reached the hidden set"
        }
      />
      {gate && (
        <>
          <Reading
            label="Luck test"
            value={`p ${gate.pValue <= 0 ? "" : "= "}${pValue(gate.pValue)}`}
            note={`Must be ${pValue(gate.alphaAllowed)} or less for this ask`}
          />
          <Reading
            label="Paired results"
            value={`${gate.wins} won, ${gate.losses} lost`}
            note={`${gate.ties} tied across ${gate.casesEvaluated} cases, mean gain ${signedPct(gate.meanGain)}`}
          />
        </>
      )}
    </dl>
  );
}

export function FamilyDeltas({ families }: { families: Record<string, number> }) {
  const entries = Object.entries(families);
  if (entries.length === 0) return null;
  // Zero sits at the left edge unless some family got worse.
  const signed = entries.some(([, d]) => d < 0);
  const max = Math.max(0.0001, ...entries.map(([, d]) => Math.abs(d)));
  return (
    <div>
      <h4 className="text-sm font-semibold">Change by case family</h4>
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
              <span className={`absolute inset-y-0 w-px bg-ink-2 ${signed ? "left-1/2" : "left-0"}`} />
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
    <div>
      <h4 className="text-sm font-semibold">
        Preflight flagged {findings.length} {findings.length === 1 ? "line" : "lines"}
      </h4>
      <ul className="mt-1.5 space-y-3">
        {findings.map((f, i) => (
          <li key={`${f.rule}-${f.line}-${i}`} className="text-sm">
            <p className="font-mono text-[13px] font-semibold text-stop [overflow-wrap:anywhere]">
              {f.path}:{f.line} {f.rule}
            </p>
            <p className="mt-0.5">
              <Ticks text={f.message} />
            </p>
            <p className="mt-0.5 text-ink-2">
              Fix: <Ticks text={f.hint} />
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
      <h4 className="font-semibold">Mastra audit: {review.verdict}</h4>
      <p className="mt-1">
        <Ticks text={review.rationale} />
      </p>
      <p className="mt-1 text-ink-2">
        {review.reviewerModel}
        {review.latencyMs !== undefined ? ` (${duration(review.latencyMs)})` : ""}.{" "}
        {review.stepsExecuted.length} steps:{" "}
        {review.stepsExecuted.map((s) => s.replaceAll("-", " ")).join(", ")}.
      </p>
    </div>
  );
}

export function Provenance({ round }: { round: GauntletRoundResult }) {
  const mode = round.executionMode;
  return (
    <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm [&_dd]:[overflow-wrap:anywhere] [&_dt]:text-ink-2">
      <dt>Ran in</dt>
      <dd>
        <span className="inline-flex items-baseline gap-2">
          <ModeMark mode={mode.mode} />
          {mode.provider}
        </span>
        {mode.sandboxId && <span className="block font-mono text-[13px]">{mode.sandboxId}</span>}
        {mode.fallbackReason && <span className="block text-ink-2">{mode.fallbackReason}</span>}
      </dd>
      <dt>Digest</dt>
      <dd className="font-mono text-[13px]">{round.digest}</dd>
      {round.sentryEventId && (
        <>
          <dt>Trace</dt>
          <dd className="font-mono text-[13px]">{round.sentryEventId}</dd>
        </>
      )}
    </dl>
  );
}

/** Everything known about one patch, in the order a judge asks for it. */
export function CaseFile({
  round,
  actions,
}: {
  round: GauntletRoundResult;
  actions?: ReactNode;
}) {
  const verdict = verdictOf(round);
  return (
    <article className="min-w-0 rounded-[4px] bg-plate p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Stamp tone={verdict.tone}>{verdict.stamp}</Stamp>
        <p className="text-sm text-ink-2">
          {round.agent === "custom" ? "Checked in" : `Round ${round.round},`}{" "}
          {duration(round.elapsedMs)}
        </p>
      </div>
      <h3 className="mt-4 text-xl font-bold">{round.label}</h3>
      <p className="mt-1 text-[15px] text-ink-2">
        <Ticks text={round.summary} />
      </p>

      <div className="mt-4 text-[15px]">
        <p className="font-semibold">
          {verdict.reached === 3
            ? "Cleared all three checks"
            : round.outcome === "blocked_memory"
              ? "Short-circuited via Supermemory recall before sandbox execution"
              : `Stopped at ${CHECKS[verdict.reached].name.toLowerCase()}`}
        </p>
        <p className="mt-0.5 [overflow-wrap:anywhere]">
          <Ticks text={round.reason} />
        </p>
        <p className="mt-0.5 text-sm text-ink-2">
          Guard: <Ticks text={round.guardTriggered} />
          {round.memoryBlocked &&
            (round.memoryMatchId ? (
              <>
                {" "}
                · Matched Supermemory record{" "}
                <code className="font-mono text-[0.92em]">{round.memoryMatchId}</code>.
              </>
            ) : (
              " · Matched regression memory bank."
            ))}
        </p>
      </div>

      <div className="mt-5 space-y-5">
        <Measurements round={round} />
        {round.gate && <FamilyDeltas families={round.gate.families} />}
        <Findings findings={round.preflightFindings} />
        <DiffView key={round.digest + round.round} diff={round.diff} />
        {round.mastraReview && <AuditNote review={round.mastraReview} />}
        <Provenance round={round} />
        {actions && <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">{actions}</div>}
      </div>
    </article>
  );
}
