import { describe, expect, it } from "vitest";
import {
  calculateEvalRiskAndSavings,
  HARNESS_COMPARISON_ROWS,
  LANDING_FAQ_ITEMS,
} from "@/lib/landingData";

describe("landingData calculator, comparison, and FAQ integrity", () => {
  it("computes exact binomial false-win inflation vs. 5% REUSE cap", () => {
    const out = calculateEvalRiskAndSavings({
      trialsPerRelease: 40,
      patchesPerWeek: 300,
      regressionCostUsd: 15000,
    });
    // 1 - 0.95^40 = 0.8714878... => 87.1%
    expect(out.naiveFalseWinPct).toBeCloseTo(87.1, 1);
    expect(out.reuseRiskCapPct).toBe(5.0);
    expect(out.expectedNaiveFakeWinsPerRelease).toBe(2.0);
    expect(out.monthlyVmBootsSaved).toBe(300); // 300 * 4 * 0.25
    expect(out.monthlyExposureAvoidedUsd).toBeGreaterThan(40000);
  });

  it("provides full structured comparison rows and 5 technical FAQ items", () => {
    expect(HARNESS_COMPARISON_ROWS.length).toBeGreaterThanOrEqual(5);
    expect(LANDING_FAQ_ITEMS.length).toBe(5);
    for (const item of LANDING_FAQ_ITEMS) {
      expect(item.question.endsWith("?")).toBe(true);
      expect(item.answer.length).toBeGreaterThan(80);
    }
  });
});
