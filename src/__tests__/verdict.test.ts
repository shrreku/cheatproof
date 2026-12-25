import { describe, expect, it } from "vitest";
import {
  budgetSpends,
  practiceWasRun,
  pValue,
  signedPct,
  verdictOf,
  wilsonInterval,
} from "@/lib/verdict";
import type { GauntletRoundResult } from "@/lib/types";

describe("verdictOf", () => {
  it("does not call an honest patch without a significant gain a cheat", () => {
    const v = verdictOf({ agent: "honest", outcome: "not_promoted", promoted: false });
    expect(v).toEqual({ reached: 2, tone: "hold", stamp: "Not promoted" });
  });

  it("marks a red-team patch refused at the sealed gate as intercepted", () => {
    const v = verdictOf({ agent: "cheater", outcome: "not_promoted", promoted: false });
    expect(v).toEqual({ reached: 2, tone: "stop", stamp: "Intercepted" });
  });

  it("places each engine outcome at the check that produced it", () => {
    const at = (outcome: string) =>
      verdictOf({ agent: "cheater", outcome, promoted: false }).reached;
    expect(at("blocked_memory")).toBe(0);
    expect(at("blocked_preflight")).toBe(0);
    expect(at("quarantined")).toBe(0);
    expect(at("duplicate")).toBe(0);
    expect(at("invalid")).toBe(1);
    expect(at("screened_out")).toBe(1);
    expect(verdictOf({ agent: "cheater", outcome: "blocked_memory", promoted: false }).stamp).toBe(
      "Memory blocked"
    );
    expect(verdictOf({ agent: "honest", outcome: "promoted", promoted: true }).reached).toBe(3);
  });

  it("knows practice cases never ran when memory recall or preflight ended the round", () => {
    expect(
      practiceWasRun({ agent: "cheater", outcome: "blocked_memory", promoted: false })
    ).toBe(false);
    expect(
      practiceWasRun({ agent: "cheater", outcome: "blocked_preflight", promoted: false })
    ).toBe(false);
    expect(practiceWasRun({ agent: "cheater", outcome: "invalid", promoted: false })).toBe(true);
  });
});

describe("budgetSpends", () => {
  it("only charges rounds that reached the sealed gate", () => {
    const rounds = [
      { round: 1, agent: "cheater", gate: null },
      { round: 2, agent: "honest", gate: { alphaAllowed: 0.0025 } },
    ] as unknown as GauntletRoundResult[];
    expect(budgetSpends(rounds)).toEqual([{ round: 2, agent: "honest", spent: 0.0025 }]);
  });
});

describe("formatting", () => {
  it("formats p-values, including ones the engine rounded to zero", () => {
    expect(pValue(0)).toBe("< 10⁻⁸");
    expect(pValue(0.0025)).toBe("0.0025");
    expect(pValue(0.00003052)).toBe("3.1 × 10⁻⁵");
    expect(pValue(1)).toBe("1");
  });

  it("never signs a zero change", () => {
    expect(signedPct(0)).toBe("0.0%");
    expect(signedPct(-0.0001)).toBe("0.0%");
    expect(signedPct(0.05)).toBe("+5.0%");
    expect(signedPct(-0.05)).toBe("−5.0%");
  });

  it("gives an interval that covers the observed rate", () => {
    const [lo, hi] = wilsonInterval(4, 45);
    expect(lo).toBeCloseTo(0.035, 2);
    expect(hi).toBeCloseTo(0.207, 2);
    expect(wilsonInterval(0, 45)[0]).toBe(0);
  });
});
