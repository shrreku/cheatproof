import type { CSSProperties } from "react";
import { CHECKS, type Tone, type Verdict } from "@/lib/verdict";

const POSITIONS = ["var(--p0)", "var(--p1)", "var(--p2)"] as const;

const LIT: Record<Tone, string> = {
  pass: "var(--color-pass-lit)",
  stop: "var(--color-stop-lit)",
  hold: "var(--color-hold-lit)",
};

/** Names of the three checks, aligned to the posts on the tracks beneath. */
export function GateLabels() {
  return (
    <div className="track text-[13px] text-scope-dim" aria-hidden>
      {CHECKS.map((c, i) => (
        <span
          key={c.id}
          className="track-label top-1"
          style={{ insetInlineStart: POSITIONS[i] } as CSSProperties}
        >
          {c.name}
        </span>
      ))}
    </div>
  );
}

export function GateTrack({
  verdict,
  running = false,
  delayMs = 0,
}: {
  verdict?: Verdict;
  running?: boolean;
  delayMs?: number;
}) {
  const color = verdict ? LIT[verdict.tone] : undefined;
  const label = !verdict
    ? running
      ? "Running"
      : "No patch yet"
    : verdict.reached === 3
      ? "Passed preflight, sandbox and the sealed gate"
      : `Stopped at ${CHECKS[verdict.reached].name.toLowerCase()}`;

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
              width: verdict.reached === 3 ? "100%" : POSITIONS[verdict.reached],
              background: color,
            }}
          />
          {verdict.reached === 3 ? (
            <span className="track-arrive" style={{ background: color }} />
          ) : (
            <span
              className="track-halt"
              style={{ insetInlineStart: POSITIONS[verdict.reached], background: color }}
            />
          )}
        </>
      )}
    </div>
  );
}
