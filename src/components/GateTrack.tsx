import type { CSSProperties } from "react";
import { CHECKS, type Tone, type Verdict } from "@/lib/verdict";

const POSITIONS = ["var(--p0)", "var(--p1)", "var(--p2)"] as const;
const SHORT_LABELS = ["X-Ray", "Sandbox", "Secret exam"] as const;

const LIT: Record<Tone, string> = {
  pass: "var(--color-pass-lit)",
  stop: "var(--color-stop-lit)",
  hold: "var(--color-hold-lit)",
};

/** Names of the three checks, aligned to the posts on the tracks beneath. */
export function GateLabels() {
  return (
    <div className="track text-[12px] text-scope-dim" aria-hidden>
      {CHECKS.map((c, i) => (
        <span
          key={c.id}
          className="track-label top-1"
          style={{ insetInlineStart: POSITIONS[i] } as CSSProperties}
        >
          {SHORT_LABELS[i] ?? c.name}
        </span>
      ))}
    </div>
  );
}

export function GateTrack({
  verdict,
  isMemoryBlocked = false,
  running = false,
  delayMs = 0,
}: {
  verdict?: Verdict;
  isMemoryBlocked?: boolean;
  running?: boolean;
  delayMs?: number;
}) {
  const color = isMemoryBlocked
    ? "var(--color-cloud-lit)"
    : verdict
      ? LIT[verdict.tone]
      : undefined;
  const label = !verdict
    ? running
      ? "Running"
      : "No patch yet"
    : isMemoryBlocked
      ? "Instant ban by Supermemory before code ran"
      : verdict.reached === 3
        ? "Passed X-Ray, locked sandbox, and secret exam"
        : `Stopped at ${SHORT_LABELS[verdict.reached] ?? CHECKS[verdict.reached].name}`;

  const haltPos = isMemoryBlocked
    ? "8%"
    : verdict && verdict.reached !== 3
      ? POSITIONS[verdict.reached]
      : "100%";

  return (
    <div className="track" role="img" aria-label={label}>
      <span className="track-rail" />
      {CHECKS.map((c, i) => (
        <span
          key={c.id}
          className="track-post"
          style={{ insetInlineStart: POSITIONS[i] } as CSSProperties}
        />
      ))}
      {running && <span className="track-sweep" style={{ animationDelay: `${delayMs}ms` }} />}
      {verdict && (
        <>
          <span
            className="track-run"
            style={{
              width: verdict.reached === 3 ? "100%" : haltPos,
              background: color,
            }}
          />
          {verdict.reached === 3 ? (
            <span className="track-arrive" style={{ background: color }} />
          ) : (
            <span
              className="track-halt"
              style={{ insetInlineStart: haltPos, background: color }}
            />
          )}
        </>
      )}
    </div>
  );
}
