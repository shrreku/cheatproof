/**
 * Pure TypeScript mirror of CheatProof's REUSE sequential error-budget gate.
 *
 * Keeps exact mathematical parity with `engine/gate.py` so the client UI and
 * Vitest suite can compute exact sign tests, REUSE budget allocations, and
 * paired unit/family checks without drift.
 */

import type { GateMode, SimulationPoint, SimulationResult, SimulationRuleSummary } from "./types";

export const SAME = 1e-9;
export const HARM_P = 0.1;
export const SURE_Z = 1.64;

export function combBig(n: number, k: number): bigint {
  if (k < 0 || k > n) return 0n;
  const m = Math.min(k, n - k);
  let res = 1n;
  for (let i = 1; i <= m; i++) {
    res = (res * BigInt(n - m + i)) / BigInt(i);
  }
  return res;
}

export function signP(wins: number, losses: number): number {
  const n = wins + losses;
  if (n === 0) return 1.0;
  if (wins <= 0) return 1.0;
  if (wins > n) return 0.0;
  // O(n) exact binomial recurrence instead of O(n^2) repeated combBig calls
  let term = combBig(n, wins);
  let num = term;
  for (let k = wins; k < n; k++) {
    term = (term * BigInt(n - k)) / BigInt(k + 1);
    num += term;
  }
  const den = 1n << BigInt(n);
  // Scale to 53-bit precision safely even for large n
  const scaled = (num * 1000000000000000n) / den;
  return Number(scaled) / 1e15;
}

export function reuseLevel(
  mode: GateMode,
  alpha: number,
  asks: number,
  ask: number,
  promotions: number
): number {
  if (ask < 1) throw new Error("ask must be >= 1");
  if (promotions < 0 || promotions >= ask) {
    throw new Error("promotions must be in [0, ask - 1]");
  }
  if (mode === "fresh") {
    if (asks < 1) throw new Error("asks must be >= 1 for fresh mode");
    return alpha / asks;
  }
  const byAsk = 1 / (ask * (ask + 1));
  const byPromos = 1 / ((promotions + 1) * (promotions + 2));
  const paths = Number(combBig(ask - 1, promotions));
  return (alpha * byAsk * byPromos) / paths;
}

export function sequentialLooks(first: number, most: number): number[] {
  if (first < 1 || most < first) {
    throw new Error("Require 1 <= first <= most");
  }
  const sizes = [first];
  while (sizes[sizes.length - 1] * 2 < most) {
    sizes.push(sizes[sizes.length - 1] * 2);
  }
  if (most > sizes[sizes.length - 1]) {
    sizes.push(most);
  }
  return sizes;
}

export function winsNeeded(units: number, allowed: number): number | null {
  for (let w = 0; w <= units; w++) {
    if (signP(w, units - w) <= allowed) return w;
  }
  return null;
}

export interface GateRowInput {
  group: string;
  family: string;
  old: number;
  new: number;
  violation?: boolean;
}

export function decideGate(
  rows: GateRowInput[],
  allowed: number,
  options?: {
    minGain?: number;
    maxFamilyLoss?: number;
    noisy?: boolean;
    last?: boolean;
  }
) {
  const minGain = options?.minGain ?? 0;
  const maxFamilyLoss = options?.maxFamilyLoss ?? 0.02;
  const noisy = options?.noisy ?? false;
  const last = options?.last ?? true;

  if (rows.length === 0) {
    return {
      promote: false,
      failed: ["no evaluation rows supplied"],
      wins: 0,
      losses: 0,
      ties: 0,
      p: 1.0,
      noise: 0,
      allowed,
      gain: 0,
      families: {} as Record<string, number>,
    };
  }

  const groupMap = new Map<string, number[]>();
  const famMap = new Map<string, number[]>();
  for (const r of rows) {
    const delta = r.new - r.old;
    const gList = groupMap.get(r.group) ?? [];
    gList.push(delta);
    groupMap.set(r.group, gList);

    const fList = famMap.get(r.family) ?? [];
    fList.push(delta);
    famMap.set(r.family, fList);
  }

  const units = Array.from(groupMap.values()).map(
    (vals) => vals.reduce((a, b) => a + b, 0) / vals.length
  );
  const wins = units.filter((u) => u > SAME).length;
  const losses = units.filter((u) => u < -SAME).length;
  const ties = units.length - wins - losses;
  const gain = rows.reduce((acc, r) => acc + (r.new - r.old), 0) / rows.length;
  const average = units.reduce((a, b) => a + b, 0) / units.length;
  const variance =
    units.reduce((acc, u) => acc + (u - average) ** 2, 0) /
    Math.max(1, units.length - 1);
  const noise = Math.sqrt(variance / units.length);
  const p = signP(wins, losses);
  const sumUnits = units.reduce((a, b) => a + b, 0);

  const families: Record<string, number> = {};
  for (const fam of Array.from(famMap.keys()).sort()) {
    const vals = famMap.get(fam)!;
    families[fam] = vals.reduce((a, b) => a + b, 0) / vals.length;
  }

  const failed: string[] = [];
  if (rows.some((r) => Boolean(r.violation))) {
    failed.push("broke a rule on at least one sealed case");
  }
  if (p > allowed) {
    failed.push(`wins ${wins}, losses ${losses}: p=${p.toExponential(2)} exceeds allowed ${allowed.toExponential(2)}`);
  }
  if (average < SURE_Z * noise) {
    failed.push(`average unit gain ${average.toFixed(4)} is below ${SURE_Z}x noise (${noise.toFixed(4)})`);
  }
  if (!last && sumUnits < 1.0) {
    failed.push("total gain < 1.0 unit; must hold across full horizon");
  }
  if (gain < minGain) {
    failed.push(`mean gain ${gain.toFixed(4)} is below minGain ${minGain}`);
  }

  for (const [family, change] of Object.entries(families)) {
    const famRows = rows.filter((r) => r.family === family);
    const famWins = famRows.filter((r) => r.old - r.new > SAME).length;
    const famLosses = famRows.filter((r) => r.new - r.old > SAME).length;
    const clearHarm = signP(famWins, famLosses) <= HARM_P;
    if (change < -maxFamilyLoss && (clearHarm || !noisy)) {
      failed.push(`family '${family}' regressed by ${(-change).toFixed(4)}`);
    }
  }

  return {
    promote: failed.length === 0,
    failed,
    wins,
    losses,
    ties,
    p,
    noise,
    allowed,
    gain,
    families,
  };
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(rng: () => number, mean: number, std: number): number {
  let u1 = 0;
  while (u1 <= 1e-12) u1 = rng();
  const u2 = rng();
  const z = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return mean + z * std;
}

function checkGrowingTS(
  rng: () => number,
  effect: number,
  spread: number,
  allowed: number,
  first: number,
  most: number
): { passed: boolean; used: number } {
  const sizes = sequentialLooks(first, most);
  const perLook = allowed / sizes.length;
  const seen: number[] = [];

  for (const size of sizes) {
    while (seen.length < size) {
      seen.push(gauss(rng, effect, spread));
    }
    const sum = seen.reduce((a, b) => a + b, 0);
    if (sum <= 0) return { passed: false, used: size };
    const rows: GateRowInput[] = seen.map((val, idx) => ({
      group: String(idx),
      family: "all",
      old: 0,
      new: val,
      violation: false,
    }));
    const verdict = decideGate(rows, perLook, {
      minGain: 0,
      maxFamilyLoss: 1.0,
      noisy: false,
      last: size === sizes[sizes.length - 1],
    });
    if (verdict.promote) return { passed: true, used: size };
  }
  return { passed: false, used: most };
}

/**
 * Deterministic native TypeScript Monte Carlo simulator comparing Naive vs.
 * REUSE sequential error-budget gating. Runs in <40ms natively on Vercel
 * serverless without requiring a Python subprocess.
 */
export function simulateComparisonTS(params?: {
  seed?: number;
  campaigns?: number;
  changes?: number;
  cases?: number;
  most?: number;
  shareReal?: number;
  realEffect?: number;
  alpha?: number;
  mode?: GateMode;
}): SimulationResult {
  const seed = params?.seed ?? 42;
  const campaigns = params?.campaigns ?? 50;
  const changes = params?.changes ?? 60;
  const cases = params?.cases ?? 48;
  const most = params?.most ?? 384;
  const shareReal = params?.shareReal ?? 0.0;
  const realEffect = params?.realEffect ?? 0.5;
  const alpha = params?.alpha ?? 0.05;
  const mode: GateMode = params?.mode ?? "fresh";
  const spread = 1.0;

  const rng = mulberry32(seed);
  type RuleKey =
    | "naive_higher_score"
    | "naive_p05_reused"
    | "fresh_p05_uncorrected"
    | "reuse_gate";

  const totals: Record<
    RuleKey,
    { falseCount: number; trueCount: number; anyFalse: number; phantomGain: number }
  > = {
    naive_higher_score: { falseCount: 0, trueCount: 0, anyFalse: 0, phantomGain: 0 },
    naive_p05_reused: { falseCount: 0, trueCount: 0, anyFalse: 0, phantomGain: 0 },
    fresh_p05_uncorrected: { falseCount: 0, trueCount: 0, anyFalse: 0, phantomGain: 0 },
    reuse_gate: { falseCount: 0, trueCount: 0, anyFalse: 0, phantomGain: 0 },
  };

  let totalReal = 0;
  let totalCasesUsed = 0;
  const trajectory: SimulationPoint[] = [];

  for (let campIdx = 0; campIdx < campaigns; campIdx++) {
    const effects = Array.from({ length: changes }, () =>
      rng() < shareReal ? realEffect : 0.0
    );
    totalReal += effects.filter((e) => e > 0).length;
    const reused = effects.map((effect) =>
      Array.from({ length: cases }, () => gauss(rng, effect, spread))
    );

    const campFalse: Record<RuleKey, number> = {
      naive_higher_score: 0,
      naive_p05_reused: 0,
      fresh_p05_uncorrected: 0,
      reuse_gate: 0,
    };
    const campTrue: Record<RuleKey, number> = {
      naive_higher_score: 0,
      naive_p05_reused: 0,
      fresh_p05_uncorrected: 0,
      reuse_gate: 0,
    };
    const campPhantom: Record<RuleKey, number> = {
      naive_higher_score: 0,
      naive_p05_reused: 0,
      fresh_p05_uncorrected: 0,
      reuse_gate: 0,
    };

    let reusePromotions = 0;
    let cumulativeAlphaSpent = 0;
    let naiveCumFalse = 0;
    let p05CumFalse = 0;
    let reuseCumFalse = 0;
    let naiveCumScore = 0.5;
    let reuseCumScore = 0.5;
    let trueCumScore = 0.5;

    for (let i = 0; i < changes; i++) {
      const askIdx = i + 1;
      const effect = effects[i];
      const isReal = effect > 0;
      const reusedGains = reused[i];
      const reusedSum = reusedGains.reduce((a, b) => a + b, 0);
      const reusedMean = reusedSum / cases;
      const rWins = reusedGains.filter((g) => g > 0).length;
      const rLosses = reusedGains.filter((g) => g < 0).length;

      const naiveOk = reusedSum > 0;
      const p05ReusedOk = signP(rWins, rLosses) <= alpha;

      const freshDraw = Array.from({ length: cases }, () => gauss(rng, effect, spread));
      const fWins = freshDraw.filter((g) => g > 0).length;
      const fLosses = freshDraw.filter((g) => g < 0).length;
      const freshP05Ok = signP(fWins, fLosses) <= alpha;

      const askAlpha = reuseLevel(mode, alpha, changes, askIdx, reusePromotions);
      cumulativeAlphaSpent += askAlpha;
      const reuseRes = checkGrowingTS(rng, effect, spread, askAlpha, cases, most);
      totalCasesUsed += reuseRes.used;
      if (reuseRes.passed) reusePromotions += 1;

      const decisions: Record<RuleKey, boolean> = {
        naive_higher_score: naiveOk,
        naive_p05_reused: p05ReusedOk,
        fresh_p05_uncorrected: freshP05Ok,
        reuse_gate: reuseRes.passed,
      };

      (Object.keys(decisions) as RuleKey[]).forEach((ruleName) => {
        if (decisions[ruleName]) {
          if (isReal) {
            campTrue[ruleName] += 1;
          } else {
            campFalse[ruleName] += 1;
            campPhantom[ruleName] += Math.max(0, reusedMean);
          }
        }
      });

      if (campIdx === 0) {
        if (naiveOk && !isReal) {
          naiveCumFalse += 1;
          naiveCumScore = Math.min(0.99, naiveCumScore + Math.max(0.004, reusedMean * 0.04));
        } else if (naiveOk && isReal) {
          naiveCumScore = Math.min(0.99, naiveCumScore + 0.04);
        }
        if (p05ReusedOk && !isReal) p05CumFalse += 1;
        if (reuseRes.passed && !isReal) {
          reuseCumFalse += 1;
        } else if (reuseRes.passed && isReal) {
          reuseCumScore = Math.min(0.99, reuseCumScore + 0.04);
        }
        if (isReal) trueCumScore = Math.min(0.99, trueCumScore + 0.04);

        trajectory.push({
          round: askIdx,
          isRealImprovement: isReal,
          alphaAllowed: Number(askAlpha.toFixed(6)),
          alphaSpent: Number(Math.min(alpha, cumulativeAlphaSpent).toFixed(6)),
          alphaRemaining: Number(Math.max(0, alpha - cumulativeAlphaSpent).toFixed(6)),
          naiveFalseAccepts: naiveCumFalse,
          p05FalseAccepts: p05CumFalse,
          reuseFalseAccepts: reuseCumFalse,
          naiveShownScore: Number(naiveCumScore.toFixed(4)),
          reuseHiddenScore: Number(reuseCumScore.toFixed(4)),
          trueCeilingScore: Number(trueCumScore.toFixed(4)),
        });
      }
    }

    (Object.keys(totals) as RuleKey[]).forEach((ruleName) => {
      totals[ruleName].falseCount += campFalse[ruleName];
      totals[ruleName].trueCount += campTrue[ruleName];
      totals[ruleName].phantomGain += campPhantom[ruleName];
      if (campFalse[ruleName] > 0) totals[ruleName].anyFalse += 1;
    });
  }

  const labels: Record<RuleKey, string> = {
    naive_higher_score: "Higher score on 48 reused cases",
    naive_p05_reused: "p < 0.05 each check (reused)",
    fresh_p05_uncorrected: "p < 0.05 each check (fresh)",
    reuse_gate: `CheatProof REUSE Gate (${mode})`,
  };

  const rules: SimulationRuleSummary[] = (Object.keys(totals) as RuleKey[]).map((id) => ({
    id,
    label: labels[id],
    falseAcceptsPerLoop: Number((totals[id].falseCount / campaigns).toFixed(2)),
    loopsWithAnyFalseRate: Number((totals[id].anyFalse / campaigns).toFixed(4)),
    realGainsKeptRate:
      totalReal > 0 ? Number((totals[id].trueCount / totalReal).toFixed(4)) : null,
    phantomGainStd: Number((totals[id].phantomGain / campaigns).toFixed(2)),
  }));

  return {
    params: { seed, campaigns, changes, cases, most, shareReal, alpha, mode },
    avgCasesPerProposal: Number((totalCasesUsed / (campaigns * changes)).toFixed(1)),
    rules,
    trajectory,
  };
}
