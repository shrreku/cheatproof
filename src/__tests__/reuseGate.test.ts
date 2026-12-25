import { describe, expect, it } from "vitest";
import {
  combBig,
  decideGate,
  reuseLevel,
  sequentialLooks,
  signP,
  winsNeeded,
} from "@/lib/reuseGate";

describe("REUSE Sequential Error-Budget Gate (TS mirror)", () => {
  it("computes exact binomial sign probabilities", () => {
    expect(signP(0, 0)).toBe(1);
    expect(signP(5, 0)).toBeCloseTo(1 / 32, 12);
    expect(signP(9, 1)).toBeCloseTo(11 / 1024, 12);
    expect(signP(8, 2)).toBeCloseTo(56 / 1024, 12);
  });

  it("finds minimum untied wins required for significance", () => {
    const w = winsNeeded(48, 0.00125);
    expect(w).not.toBeNull();
    expect(signP(w!, 48 - w!)).toBeLessThanOrEqual(0.00125);
    expect(signP(w! - 1, 48 - w! + 1)).toBeGreaterThan(0.00125);
    expect(winsNeeded(4, 0.05)).toBeNull();
  });

  it("keeps fresh and fixed REUSE error budgets strictly bounded by alpha", () => {
    let freshSum = 0;
    for (let ask = 1; ask <= 40; ask++) {
      freshSum += reuseLevel("fresh", 0.05, 40, ask, 0);
    }
    expect(freshSum).toBeCloseTo(0.05, 12);

    let fixedSum = 0;
    for (let ask = 1; ask <= 60; ask++) {
      for (let p = 0; p < ask; p++) {
        fixedSum += Number(combBig(ask - 1, p)) * reuseLevel("fixed", 0.05, 0, ask, p);
      }
    }
    expect(fixedSum).toBeLessThanOrEqual(0.05);
    expect(fixedSum).toBeGreaterThan(0.03);
  });

  it("computes geometric sequential look sizes", () => {
    expect(sequentialLooks(48, 384)).toEqual([48, 96, 192, 384]);
    expect(sequentialLooks(48, 100)).toEqual([48, 96, 100]);
  });

  it("rejects rule violations, family regressions, correlated groups, and empty rows", () => {
    const clean = Array.from({ length: 36 }, (_, i) => ({
      group: `c${i}`,
      family: i % 2 === 0 ? "small" : "mixed",
      old: 0.5,
      new: 0.85,
      violation: false,
    }));
    expect(decideGate(clean, 0.001).promote).toBe(true);

    // Violation rejects even with 36 wins
    const withViolation = clean.map((r, i) => (i === 4 ? { ...r, violation: true } : r));
    expect(decideGate(withViolation, 0.05).promote).toBe(false);

    // Family regression blocks promotion despite net positive average
    const famHarm = [
      ...Array.from({ length: 36 }, (_, i) => ({ group: `a${i}`, family: "easy", old: 0.5, new: 0.9 })),
      ...Array.from({ length: 4 }, (_, i) => ({ group: `b${i}`, family: "hard", old: 0.5, new: 0.3 })),
    ];
    const famVerdict = decideGate(famHarm, 0.05, { maxFamilyLoss: 0.02 });
    expect(famVerdict.gain).toBeGreaterThan(0);
    expect(famVerdict.promote).toBe(false);

    // Correlated group counts as 1 unit
    const dupGroup = Array.from({ length: 30 }, () => ({
      group: "same-document",
      family: "all",
      old: 0.5,
      new: 0.9,
    }));
    const dupVerdict = decideGate(dupGroup, 0.05);
    expect(dupVerdict.wins).toBe(1);
    expect(dupVerdict.promote).toBe(false);

    // Empty rows fail cleanly
    expect(decideGate([], 0.05).promote).toBe(false);
  });
});
