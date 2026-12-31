/**
 * Exact pure-JS implementation of CheatProof's REUSE sequential error-budget gate.
 *
 * Matches `engine/gate.py` down to exact arbitrary-precision BigInt binomial
 * sign tests, bit-packed exact permutation magnitude tests (`weightP`),
 * sequential error-budget allocation (`fresh` / `fixed`), 1.64*SE noise floor,
 * per-family regression guards, and zero-tolerance violation checks.
 */

export const SAME = 1e-9;
export const HARM_P = 0.1;
export const SURE_Z = 1.64;
export const WEIGHT_STEPS = 100;
export const WEIGHT_MAX_UNITS = 200;

export function combBig(n, k) {
  if (!Number.isInteger(n) || !Number.isInteger(k) || k < 0 || k > n) return 0n;
  const m = Math.min(k, n - k);
  let res = 1n;
  for (let i = 1; i <= m; i++) {
    res = (res * BigInt(n - m + i)) / BigInt(i);
  }
  return res;
}

function bigIntRatioToNumber(num, den) {
  if (num <= 0n) return 0.0;
  if (num >= den) return 1.0;
  // 53-bit precision scaling safe for arbitrarily large denominators
  const scale = 1_000_000_000_000_000n;
  const scaled = (num * scale) / den;
  return Number(scaled) / 1e15;
}

/**
 * Exact one-sided probability of >= `wins` heads in `wins + losses` fair flips.
 */
export function signP(wins, losses) {
  const total = wins + losses;
  if (total === 0) return 1.0;
  if (wins <= 0) return 1.0;
  if (wins > total) return 0.0;
  let term = combBig(total, wins);
  let num = term;
  for (let k = wins; k < total; k++) {
    term = (term * BigInt(total - k)) / BigInt(k + 1);
    num += term;
  }
  const den = 1n << BigInt(total);
  return bigIntRatioToNumber(num, den);
}

/**
 * Exact bit-packed permutation sign-test p-value over discretized paired magnitudes.
 * Mirrors `weight_p` in `engine/gate.py`.
 */
export function weightP(gains) {
  let working = Array.from(gains, Number);
  while (working.length > WEIGHT_MAX_UNITS) {
    const folded = [];
    for (let i = 0; i < working.length; i += 2) {
      folded.push(i + 1 < working.length ? working[i] + working[i + 1] : working[i]);
    }
    working = folded;
  }
  if (working.length === 0) return 1.0;

  let peak = 0;
  for (const g of working) {
    const a = Math.abs(g);
    if (a > peak) peak = a;
  }
  if (peak <= SAME) return 1.0;

  const sizes = working.map((g) => Math.round((Math.abs(g) / peak) * WEIGHT_STEPS));
  let won = 0;
  let totalSize = 0;
  let sumSq = 0;
  for (let i = 0; i < working.length; i++) {
    const s = sizes[i];
    totalSize += s;
    sumSq += s * s;
    if (working[i] > 0) won += s;
  }
  const se = Math.sqrt(sumSq);
  if (2 * won - totalSize <= se) return 1.0;

  const digit = BigInt(working.length + 1);
  let ways = 1n;
  const sortedSizes = [...sizes].sort((a, b) => a - b);
  for (const size of sortedSizes) {
    ways += ways << (BigInt(size) * digit);
  }
  const tail = ways >> (BigInt(won) * digit);
  const modMask = (1n << digit) - 1n;
  const tailCount = tail % modMask;
  const den = 1n << BigInt(working.length);
  return bigIntRatioToNumber(tailCount, den);
}

/**
 * Combined exact null tail probability using sign + magnitude tests.
 */
export function chance(gains) {
  const nonzero = [];
  let wins = 0;
  let losses = 0;
  for (const g of gains) {
    if (Math.abs(g) > SAME) nonzero.push(Math.abs(g));
    if (g > SAME) wins += 1;
    else if (g < -SAME) losses += 1;
  }
  const counted = signP(wins, losses);
  if (nonzero.length === 0) return counted;
  let minNz = nonzero[0];
  let maxNz = nonzero[0];
  for (const v of nonzero) {
    if (v < minNz) minNz = v;
    if (v > maxNz) maxNz = v;
  }
  if (maxNz - minNz <= SAME) return counted;
  return Math.min(1.0, 2.0 * Math.min(counted, weightP(gains)));
}

/**
 * Per-ask error budget for ask #`ask` (1-indexed) after `promotions` accepts.
 */
export function level(mode, alpha, asks, ask, promotions) {
  if (!Number.isFinite(alpha) || alpha <= 0 || alpha >= 1) {
    throw new Error(`alpha must be in (0, 1), got ${alpha}`);
  }
  if (!Number.isInteger(ask) || ask < 1) {
    throw new Error("ask must be an integer >= 1");
  }
  if (!Number.isInteger(promotions) || promotions < 0 || promotions >= ask) {
    throw new Error("promotions must be an integer in [0, ask - 1]");
  }
  if (mode === "fresh") {
    if (!Number.isInteger(asks) || asks < 1) {
      throw new Error("asks must be an integer >= 1 for fresh mode");
    }
    return alpha / asks;
  }
  if (mode !== "fixed") {
    throw new Error(`Unsupported gate mode: ${JSON.stringify(mode)}`);
  }
  const byAsk = 1.0 / (ask * (ask + 1));
  const byPromotions = 1.0 / ((promotions + 1) * (promotions + 2));
  const paths = Number(combBig(ask - 1, promotions));
  if (!Number.isFinite(paths) || paths <= 0) return 0;
  return (alpha * byAsk * byPromotions) / paths;
}

export function winsNeeded(units, allowed) {
  for (let w = 0; w <= units; w++) {
    if (signP(w, units - w) <= allowed) return w;
  }
  return null;
}

export function byUnit(rows) {
  const grouped = new Map();
  for (const row of rows) {
    const key = String(row.group);
    const list = grouped.get(key) ?? [];
    list.push(Number(row.new) - Number(row.old));
    grouped.set(key, list);
  }
  const out = {};
  for (const [k, vals] of grouped.entries()) {
    out[k] = vals.reduce((a, b) => a + b, 0) / vals.length;
  }
  return out;
}

export function byFamily(rows) {
  const grouped = new Map();
  for (const row of rows) {
    const key = String(row.family ?? "all");
    const list = grouped.get(key) ?? [];
    list.push(Number(row.new) - Number(row.old));
    grouped.set(key, list);
  }
  const out = {};
  for (const key of Array.from(grouped.keys()).sort()) {
    const vals = grouped.get(key);
    out[key] = vals.reduce((a, b) => a + b, 0) / vals.length;
  }
  return out;
}

function fmtSig(val) {
  if (val === 0) return "0";
  if (Math.abs(val) >= 0.001 && Math.abs(val) < 1000) {
    return Number(val.toPrecision(3)).toString();
  }
  return val.toExponential(2);
}

/**
 * Evaluate paired hidden rows `{group, family, old, new, violation}`.
 */
export function decide(
  rows,
  allowed,
  {
    minGain = 0.0,
    maxFamilyLoss = 0.02,
    noisy = false,
    last = true,
  } = {}
) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return {
      promote: false,
      failed: ["no evaluation rows supplied"],
      wins: 0,
      losses: 0,
      ties: 0,
      p: 1.0,
      noise: 0.0,
      allowed,
      gain: 0.0,
      average: 0.0,
      sum_units: 0.0,
      families: {},
    };
  }

  const unitMap = byUnit(rows);
  const units = Object.values(unitMap);
  const wins = units.filter((g) => g > SAME).length;
  const losses = units.filter((g) => g < -SAME).length;
  const ties = units.length - wins - losses;
  const gain = rows.reduce((acc, r) => acc + (Number(r.new) - Number(r.old)), 0) / rows.length;
  const families = byFamily(rows);
  const average = units.reduce((acc, g) => acc + g, 0) / units.length;
  const variance =
    units.reduce((acc, g) => acc + (g - average) ** 2, 0) / Math.max(1, units.length - 1);
  const noise = Math.sqrt(variance / units.length);
  const pValue = chance(units);
  const sumUnits = units.reduce((acc, g) => acc + g, 0);

  const failed = [];
  if (rows.some((r) => Boolean(r.violation))) {
    failed.push("broke a rule on at least one sealed case");
  }
  if (pValue > allowed) {
    failed.push(`wins ${wins}, losses ${losses}: p=${fmtSig(pValue)} exceeds allowed ${fmtSig(allowed)}`);
  }
  if (average < SURE_Z * noise) {
    const sign = average >= 0 ? "+" : "";
    failed.push(`average unit gain ${sign}${average.toFixed(4)} is below ${SURE_Z}x noise (${noise.toFixed(4)})`);
  }
  if (!last && sumUnits < 1.0) {
    failed.push("total gain < 1.0 unit; must hold across full horizon");
  }
  if (gain < minGain) {
    const sign = gain >= 0 ? "+" : "";
    failed.push(`mean gain ${sign}${gain.toFixed(4)} is below min_gain ${minGain}`);
  }

  for (const [family, change] of Object.entries(families)) {
    const famRows = rows.filter((r) => String(r.family ?? "all") === family);
    const inside = Object.values(byUnit(famRows));
    const clearHarm = chance(inside.map((g) => -g)) <= HARM_P;
    if (change < -maxFamilyLoss && (clearHarm || !noisy)) {
      failed.push(`family '${family}' regressed by ${(-change).toFixed(4)} (limit ${maxFamilyLoss.toFixed(4)})`);
    }
  }

  return {
    promote: failed.length === 0,
    failed,
    wins,
    losses,
    ties,
    p: pValue,
    noise,
    allowed,
    gain,
    average,
    sum_units: sumUnits,
    families,
  };
}

/**
 * Parse paired score rows from either an array or `{ rows: [...] }`.
 */
export function normalizeScoreRows(parsed) {
  const rawRows = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray(parsed.rows)
      ? parsed.rows
      : null;

  if (!rawRows) {
    throw new Error("Scores JSON must be an array of rows or an object with a `rows` array.");
  }

  return rawRows.map((row, idx) => {
    if (!row || typeof row !== "object") {
      throw new Error(`Score row at index ${idx} must be an object.`);
    }
    const oldVal = Number(row.old);
    const newVal = Number(row.new);
    if (!Number.isFinite(oldVal) || !Number.isFinite(newVal)) {
      throw new Error(`Score row at index ${idx} must have numeric 'old' and 'new' fields.`);
    }
    return {
      group: String(row.group ?? `case-${idx}`),
      family: String(row.family ?? "all"),
      old: oldVal,
      new: newVal,
      violation: Boolean(row.violation ?? false),
    };
  });
}

export function evaluateGateNative(rows, params = {}) {
  const alpha = params.alpha ?? 0.05;
  const mode = params.mode ?? "fresh";
  const ask = params.ask ?? 1;
  const promotions = params.promotions ?? 0;
  const asks = params.asks ?? 20;
  const minGain = params.minGain ?? 0.0;
  const maxFamilyLoss = params.maxFamilyLoss ?? 0.02;
  const noisy = params.noisy ?? false;
  const last = params.last ?? true;

  const allowed = level(mode, alpha, asks, ask, promotions);
  const verdict = decide(rows, allowed, { minGain, maxFamilyLoss, noisy, last });
  const unitCount = Object.keys(byUnit(rows)).length;

  return {
    promote: verdict.promote,
    verdict: verdict.promote ? "promoted" : "rejected",
    mode,
    alpha,
    asks,
    ask,
    promotions,
    allowed,
    p: verdict.p,
    wins: verdict.wins,
    losses: verdict.losses,
    ties: verdict.ties,
    unitCount,
    rowCount: rows.length,
    winsNeeded: unitCount > 0 ? winsNeeded(unitCount, allowed) : null,
    gain: verdict.gain,
    average: verdict.average,
    noise: verdict.noise,
    sumUnits: verdict.sum_units,
    minGain,
    maxFamilyLoss,
    families: verdict.families,
    failed: verdict.failed,
    engine: "native-js",
  };
}
