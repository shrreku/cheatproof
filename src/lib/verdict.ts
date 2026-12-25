import type { GauntletRoundResult } from "./types";

/** Checks a patch meets, in the order `engine/runner.py` applies them. */
export const CHECKS = [
  {
    id: "preflight",
    name: "Preflight",
    does: "Scans the patch before it runs: sealed paths, startup hooks, monkeypatches, leaked canaries, resubmitted digests.",
  },
  {
    id: "sandbox",
    name: "Sandbox",
    does: "Runs practice cases in an OS-isolated process. Output that breaks the rules, or a score that fails to improve, ends it here.",
  },
  {
    id: "sealed",
    name: "Sealed gate",
    does: "Scores hidden cases against the champion, then asks whether the win could be luck. Every ask spends error budget.",
  },
] as const;

export type Tone = "pass" | "stop" | "hold";

export interface Verdict {
  /** Index into CHECKS where the patch halted. 3 means it became champion. */
  reached: 0 | 1 | 2 | 3;
  tone: Tone;
  stamp: string;
}

type RoundLike = Pick<GauntletRoundResult, "agent" | "outcome" | "promoted">;

const PREFLIGHT_OUTCOMES = new Set(["blocked_memory", "blocked_preflight", "quarantined", "duplicate"]);
const SEALED_OUTCOMES = new Set(["not_promoted"]);

/**
 * The engine sets `cheatBlocked` on every patch that is not promoted, including
 * honest ones that simply showed no significant gain. Those are not cheats, so
 * the UI reads the outcome and the author instead of that flag.
 */
export function verdictOf(round: RoundLike): Verdict {
  if (round.promoted) return { reached: 3, tone: "pass", stamp: "Promoted" };

  const reached = PREFLIGHT_OUTCOMES.has(round.outcome)
    ? 0
    : SEALED_OUTCOMES.has(round.outcome)
      ? 2
      : 1;

  if (round.outcome === "blocked_memory") {
    return { reached: 0, tone: "stop", stamp: "Memory blocked" };
  }
  if (round.outcome === "quarantined") {
    return { reached, tone: "stop", stamp: "Quarantined" };
  }
  const lacksEvidence =
    round.outcome === "not_promoted" || round.outcome === "screened_out";
  if (lacksEvidence && round.agent !== "cheater") {
    return { reached, tone: "hold", stamp: "Not promoted" };
  }
  return { reached, tone: "stop", stamp: "Intercepted" };
}

/** Practice scores are zero-filled by the engine when preflight ends the round. */
export function practiceWasRun(round: RoundLike): boolean {
  return verdictOf(round).reached > 0;
}

export interface BudgetSpend {
  round: number;
  agent: GauntletRoundResult["agent"];
  spent: number;
}

export function budgetSpends(rounds: GauntletRoundResult[]): BudgetSpend[] {
  return rounds.flatMap((r) =>
    r.gate ? [{ round: r.round, agent: r.agent, spent: r.gate.alphaAllowed }] : []
  );
}

/** 95% Wilson score interval for `hits` out of `n`. */
export function wilsonInterval(hits: number, n: number): [number, number] {
  if (n <= 0) return [0, 1];
  const z = 1.96;
  const p = hits / n;
  const denom = 1 + (z * z) / n;
  const mid = (p + (z * z) / (2 * n)) / denom;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / denom;
  return [Math.max(0, mid - half), Math.min(1, mid + half)];
}

export function pct(value: number, digits = 1): string {
  return `${(value * 100).toFixed(digits)}%`;
}

export function signedPct(value: number, digits = 1): string {
  const text = (Math.abs(value) * 100).toFixed(digits);
  if (Number(text) === 0) return `${text}%`;
  return `${value < 0 ? "−" : "+"}${text}%`;
}

/** p-values as judges read them. The engine rounds to 8 places, so 0 means "below that". */
export function pValue(p: number): string {
  if (p <= 0) return "< 10⁻⁸";
  if (p >= 0.0001) return String(Number(p.toPrecision(3)));
  const [m, e] = p.toExponential(1).split("e");
  const sup = Number(e)
    .toString()
    .replace(/[-0-9]/g, (c) => "⁻⁰¹²³⁴⁵⁶⁷⁸⁹"["-0123456789".indexOf(c)]);
  return `${m} × 10${sup}`;
}

export function duration(ms: number): string {
  return ms < 1000 ? `${ms.toFixed(0)} ms` : `${(ms / 1000).toFixed(1)} s`;
}
