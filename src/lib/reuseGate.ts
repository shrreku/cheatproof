/**
 * Pure TypeScript mirror of CheatProof's REUSE sequential error-budget gate.
 *
 * Keeps exact mathematical parity with `engine/gate.py` so the client UI and
 * Vitest suite can compute exact sign tests, REUSE budget allocations, and
 * paired unit/family checks without drift.
 */

import type { GateMode } from "./types";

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
  let num = 0n;
  for (let k = wins; k <= n; k++) {
    num += combBig(n, k);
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
