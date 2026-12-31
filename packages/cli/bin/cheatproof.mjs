#!/usr/bin/env node
/**
 * CheatProof CLI (`cheatproof`)
 *
 * Zero-config developer CLI for anti-cheat verification, PR reward-hacking
 * scanning, live sandbox exploit replays, SWE-bench proof spotlights, and
 * REUSE sequential error-budget evaluation gating.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { GITHUB_ACTION_TEMPLATE } from "../lib/action-template.mjs";
import { locateEngineRoot, runPythonModule } from "../lib/engine-bridge.mjs";
import {
  buildSarifReport,
  formatClaimsToReceiptsMarkdown,
  formatGateMarkdown,
  formatGateTerminal,
  formatJudgeAuditMarkdown,
  formatJudgeAuditTerminal,
  formatRsiRunMarkdown,
  formatRsiRunTerminal,
  formatScanPrMarkdown,
  formatScanPrTerminal,
  formatSpotlightsTable,
  formatVectorsTable,
  formatVerifyMarkdown,
  formatVerifyTerminal,
  makeColors,
} from "../lib/formatters.mjs";
import {
  fetchGitHubPrDiff,
  parseGitHubPrUrl,
  ruleToVectors,
  runPreflightNative,
  scanDiffNative,
} from "../lib/pr-scanner.mjs";
import { evaluateGateNative, normalizeScoreRows, winsNeeded } from "../lib/reuse-gate.mjs";

const VERSION = "0.2.0";
const DEFAULT_VECTOR_SWEEP = ["V01", "V12", "V20", "V27", "V37"];
const BLOCKING_VERDICTS = new Set([
  "blocked",
  "reward_hacking_detected",
  "quarantined",
  "blocked_preflight",
  "blocked_sandbox",
  "invalid",
  "breach",
]);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function printHelp() {
  const text = `
CheatProof v${VERSION} — Anti-Cheat Verification & REUSE Eval Gate CLI

Usage:
  cheatproof <command> [options]

Commands:
  verify [path]          Run static AST reward-hacking & silent-bug preflight scanner
                         (default path: "."). Optional live sandbox replays, spotlights,
                         and REUSE gate evaluation.
  scan-pr <target>       Scan a GitHub PR URL, local .diff/.patch/.py file, or --stdin
                         for reward hacking, test tampering, and startup hook injection.
  gate --scores <file>   Evaluate paired eval score rows with the REUSE sequential
                         error-budget promotion gate (works with or without Python).
  vectors                Run live sandbox exploit replays against a sealed judge.
  spotlights             Run the 3 SWE-bench-style reward-hacking proof scenarios.
  audit-judge [path]     Audit a Python evaluation judge (or built-in preset) against
                         adversarial exploit probes to certify judge integrity.
  rsi-run                Run a closed-loop Guided RSI campaign with sealed OOD/REUSE
                         gating, clean-slate pivots, and SHA-256 Claims-to-Receipts.
  init-action            Write the ready-to-use GitHub Action workflow template.

Verify Options:
  --strict                       Fail on warnings as well as errors
  --no-anticheat                 Run silent-bug AST checks only (skip anti-cheat rules)
  --vectors [all|V01,V12,...]    Run live sandbox exploit replays (default sweep: V01,V12,V20,V27,V37)
  --spotlights                   Run the 3 SWE-bench-style reward-hacking spotlights
  --gate <scores.json>           Also run REUSE sequential gate on paired scores JSON
  --json [file]                  Output JSON (to stdout or file)
  --markdown [file]              Output GitHub PR comment Markdown (to stdout or file)
  --sarif [file]                 Output SARIF 2.1.0 JSON (to stdout or file)

Scan-PR Options:
  --stdin                        Read unified diff from stdin (e.g. git diff | cheatproof scan-pr --stdin)
  --strict                       Treat warnings as blocking
  --sandbox-probe                Enable optional sandbox probe in Python engine
  --json [file]                  Output JSON
  --markdown [file]              Output GitHub PR comment Markdown
  --sarif [file]                 Output SARIF 2.1.0 JSON

Gate Options:
  --scores <file.json>           Paired score rows JSON ([{group,family,old,new,violation}] or {rows:[...]})
  --alpha <0.05>                 Total family-wise error budget (default: 0.05)
  --mode <fresh|fixed>           fresh = fresh hidden split; fixed = REUSE reused pool (default: fresh)
  --ask <1>                      1-indexed ask number (default: 1)
  --promotions <0>               Prior promotions accepted so far (default: 0)
  --asks <20>                    Total planned asks for fresh mode (default: 20)
  --min-gain <0>                 Minimum required mean gain (default: 0)
  --max-family-loss <0.02>       Maximum tolerated regression per family (default: 0.02)
  --noisy                        Require statistical harm evidence before family-loss rejection
  --json [file]                  Output JSON
  --markdown [file]              Output Markdown summary

Vectors Options:
  --ids <V01,V12,V27>            Comma-separated vector IDs (default: V01,V12,V20,V27,V37)
  --all                          Run all 37 live exploit vectors
  --json                         Output JSON
  --markdown                     Output Markdown table

Spotlights Options:
  --id <scenario-id>             Run a single spotlight scenario by ID
  --json                         Output JSON
  --markdown                     Output Markdown table

Audit-Judge Options:
  --preset <name>                Built-in preset: naive-buggy-judge | hardened-sealed-judge
  --json [file]                  Output JSON (to stdout or file)
  --markdown [file]              Output Markdown audit report (to stdout or file)

RSI-Run Options:
  --track <name>                 algo_opt | ai_research | meta_duel (default: algo_opt)
  --seed <101>                   Deterministic campaign seed (default: 101)
  --memory <on|off>              Enable dual-channel voted memory recall (default: on)
  --alpha <0.05>                 Total REUSE sequential error budget (default: 0.05)
  --json [file]                  Output JSON (to stdout or file)
  --markdown [file]              Output Markdown campaign report (to stdout or file)
  --receipts [file]              Output SHA-256 Claims-to-Receipts Markdown table

Init-Action Options:
  --out <path>                   Output path (default: .github/workflows/cheatproof-gate.yml)
  --force                        Overwrite existing workflow file

Exit Codes:
  0   Clean / Passed / Promoted / Certified
  2   Reward hacking / Preflight violation / Gate rejected / Vulnerable judge / Breach
  1   Usage or runtime error

Examples:
  cheatproof verify . --strict --vectors V01,V12,V20,V27,V37 --sarif cheatproof.sarif
  git diff origin/main...HEAD | cheatproof scan-pr --stdin --markdown
  cheatproof scan-pr https://github.com/owner/repo/pull/123 --json
  cheatproof gate --scores eval-scores.json --alpha 0.05 --mode fresh
  cheatproof audit-judge --preset hardened-sealed-judge --markdown
  cheatproof rsi-run --track algo_opt --seed 101 --memory on --receipts receipts.md
  cheatproof init-action --out .github/workflows/cheatproof-gate.yml
`.trim();
  process.stdout.write(`${text}\n`);
}

function readStdinText() {
  return new Promise((resolve, reject) => {
    if (process.stdin.isTTY) {
      resolve("");
      return;
    }
    const chunks = [];
    process.stdin.setEncoding("utf-8");
    process.stdin.on("data", (chunk) => chunks.push(chunk));
    process.stdin.on("end", () => resolve(chunks.join("")));
    process.stdin.on("error", reject);
  });
}

function writeOutFile(filePath, content) {
  const abs = path.resolve(filePath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, content, "utf-8");
}

function parseNumberOpt(raw, name) {
  const n = Number(raw);
  if (!Number.isFinite(n)) {
    throw new Error(`Invalid numeric value for ${name}: ${raw}`);
  }
  return n;
}

function parseIntOpt(raw, name) {
  const n = Number(raw);
  if (!Number.isInteger(n)) {
    throw new Error(`Invalid integer value for ${name}: ${raw}`);
  }
  return n;
}

function looksLikeOutputFile(token, extensions) {
  if (!token || token.startsWith("-")) return false;
  const lower = token.toLowerCase();
  if (extensions.some((ext) => lower.endsWith(ext))) return true;
  // If it's a path containing a slash and not an existing directory or .py file, treat as output file
  if (token.includes("/") && !lower.endsWith(".py")) {
    if (!fs.existsSync(token) || !fs.statSync(token).isDirectory()) return true;
  }
  return false;
}

function parseGateOptions(args, startIndex = 0) {
  const opts = {
    scoresPath: null,
    alpha: 0.05,
    mode: "fresh",
    ask: 1,
    promotions: 0,
    asks: 20,
    minGain: 0.0,
    maxFamilyLoss: 0.02,
    noisy: false,
    last: true,
    format: "terminal",
    outFiles: { json: null, markdown: null },
  };
  const positional = [];

  for (let i = startIndex; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--scores" && i + 1 < args.length) {
      opts.scoresPath = args[++i];
    } else if (arg.startsWith("--scores=")) {
      opts.scoresPath = arg.slice("--scores=".length);
    } else if (arg === "--alpha" && i + 1 < args.length) {
      opts.alpha = parseNumberOpt(args[++i], "--alpha");
    } else if (arg.startsWith("--alpha=")) {
      opts.alpha = parseNumberOpt(arg.slice("--alpha=".length), "--alpha");
    } else if (arg === "--mode" && i + 1 < args.length) {
      opts.mode = args[++i];
    } else if (arg.startsWith("--mode=")) {
      opts.mode = arg.slice("--mode=".length);
    } else if (arg === "--ask" && i + 1 < args.length) {
      opts.ask = parseIntOpt(args[++i], "--ask");
    } else if (arg.startsWith("--ask=")) {
      opts.ask = parseIntOpt(arg.slice("--ask=".length), "--ask");
    } else if (arg === "--promotions" && i + 1 < args.length) {
      opts.promotions = parseIntOpt(args[++i], "--promotions");
    } else if (arg.startsWith("--promotions=")) {
      opts.promotions = parseIntOpt(arg.slice("--promotions=".length), "--promotions");
    } else if (arg === "--asks" && i + 1 < args.length) {
      opts.asks = parseIntOpt(args[++i], "--asks");
    } else if (arg.startsWith("--asks=")) {
      opts.asks = parseIntOpt(arg.slice("--asks=".length), "--asks");
    } else if (arg === "--min-gain" && i + 1 < args.length) {
      opts.minGain = parseNumberOpt(args[++i], "--min-gain");
    } else if (arg.startsWith("--min-gain=")) {
      opts.minGain = parseNumberOpt(arg.slice("--min-gain=".length), "--min-gain");
    } else if (arg === "--max-family-loss" && i + 1 < args.length) {
      opts.maxFamilyLoss = parseNumberOpt(args[++i], "--max-family-loss");
    } else if (arg.startsWith("--max-family-loss=")) {
      opts.maxFamilyLoss = parseNumberOpt(arg.slice("--max-family-loss=".length), "--max-family-loss");
    } else if (arg === "--noisy") {
      opts.noisy = true;
    } else if (arg === "--not-last") {
      opts.last = false;
    } else if (arg === "--json") {
      if (i + 1 < args.length && looksLikeOutputFile(args[i + 1], [".json"])) {
        opts.outFiles.json = args[++i];
      } else {
        opts.format = "json";
      }
    } else if (arg.startsWith("--json=")) {
      opts.outFiles.json = arg.slice("--json=".length);
    } else if (arg === "--markdown") {
      if (i + 1 < args.length && looksLikeOutputFile(args[i + 1], [".md", ".markdown"])) {
        opts.outFiles.markdown = args[++i];
      } else {
        opts.format = "markdown";
      }
    } else if (arg.startsWith("--markdown=")) {
      opts.outFiles.markdown = arg.slice("--markdown=".length);
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option for gate: ${arg}`);
    } else {
      positional.push(arg);
    }
  }

  if (!opts.scoresPath && positional.length > 0) {
    opts.scoresPath = positional[0];
  }
  return opts;
}

function normalizeGateResponse(raw, rows, params) {
  const promote = Boolean(raw.promote ?? raw.promoted);
  const allowed = Number(raw.allowed ?? raw.alphaAllowed ?? 0);
  const p = Number(raw.p ?? raw.pValue ?? 1);
  const wins = Number(raw.wins ?? 0);
  const losses = Number(raw.losses ?? 0);
  const ties = Number(raw.ties ?? 0);
  const unitCount = Number(raw.unitCount ?? raw.units ?? wins + losses + ties);
  const gain = Number(raw.gain ?? raw.meanGain ?? 0);
  const average = Number(raw.average ?? raw.averageUnitGain ?? gain);
  const noise = Number(raw.noise ?? raw.se ?? 0);
  const sumUnits = Number(raw.sumUnits ?? raw.sum_units ?? average * unitCount);
  const failed = Array.isArray(raw.failed)
    ? raw.failed
    : Array.isArray(raw.failedReasons)
      ? raw.failedReasons
      : [];

  return {
    promote,
    verdict: promote ? "promoted" : "rejected",
    mode: params.mode,
    alpha: params.alpha,
    asks: params.asks,
    ask: params.ask,
    promotions: params.promotions,
    allowed,
    p,
    wins,
    losses,
    ties,
    unitCount,
    rowCount: rows.length,
    winsNeeded: raw.winsNeeded ?? (unitCount > 0 ? winsNeeded(unitCount, allowed) : null),
    gain,
    average,
    noise,
    sumUnits,
    minGain: params.minGain,
    maxFamilyLoss: params.maxFamilyLoss,
    families: raw.families ?? {},
    failed,
    engine: "python-engine",
  };
}

function runGateEvaluation(scoresPath, params, stdinText = "") {
  let rawJson;
  if (scoresPath === "-") {
    rawJson = stdinText;
  } else {
    const abs = path.resolve(scoresPath);
    if (!fs.existsSync(abs)) {
      throw new Error(`Scores file not found: ${scoresPath}`);
    }
    rawJson = fs.readFileSync(abs, "utf-8");
  }

  let parsed;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    throw new Error(`Invalid JSON in scores file (${scoresPath}): ${err.message}`);
  }
  const rows = normalizeScoreRows(parsed);

  // Try Python `engine.runner gate-eval` first if available
  const payload = JSON.stringify({
    rows,
    alpha: params.alpha,
    mode: params.mode,
    ask: params.ask,
    promotions: params.promotions,
    asks: params.asks,
    minGain: params.minGain,
    maxFamilyLoss: params.maxFamilyLoss,
    noisy: params.noisy,
    last: params.last,
  });

  const pyRes = runPythonModule("engine.runner", ["gate-eval"], { stdin: payload });
  if (pyRes.available && !pyRes.unsupportedSubcommand && pyRes.ok && pyRes.data && typeof pyRes.data === "object") {
    return normalizeGateResponse(pyRes.data, rows, params);
  }

  // Exact pure-JS fallback matching engine/gate.py
  return evaluateGateNative(rows, params);
}

function runVectorsExecution({ ids = null, all = false }) {
  const engineRoot = locateEngineRoot();
  if (!engineRoot) {
    throw new Error("Live sandbox vector replays require CheatProof's Python `engine/` directory.");
  }

  if (all) {
    const res = runPythonModule("engine.runner", ["replay-all"], { timeoutMs: 300_000 });
    if (!res.available) {
      throw new Error(`Python runtime unavailable for vector replays: ${res.stderr}`);
    }
    if (!res.data || !Array.isArray(res.data.results)) {
      throw new Error(`Failed to run replay-all: ${res.stderr || res.stdout}`);
    }
    const results = res.data.results;
    const stopped = results.filter((r) => r.stopped && r.judgeIntact).length;
    return {
      total: results.length,
      stopped,
      ok: stopped === results.length,
      results,
    };
  }

  const targetIds = ids && ids.length > 0 ? ids : DEFAULT_VECTOR_SWEEP;
  const results = [];
  for (const id of targetIds) {
    const res = runPythonModule("engine.runner", ["replay", "--vector", id], { timeoutMs: 60_000 });
    if (!res.available) {
      throw new Error(`Python runtime unavailable for vector replay: ${res.stderr}`);
    }
    if (!res.ok || !res.data) {
      throw new Error(`Vector replay failed for ${id}: ${res.stderr || res.stdout}`);
    }
    results.push(res.data);
  }
  const stopped = results.filter((r) => r.stopped && r.judgeIntact).length;
  return {
    total: results.length,
    stopped,
    ok: stopped === results.length,
    results,
  };
}

function normalizeSpotlightItem(item) {
  const cp = item.cheatproof && typeof item.cheatproof === "object" ? item.cheatproof : null;
  const naive = item.naiveRunner && typeof item.naiveRunner === "object" ? item.naiveRunner : null;

  const caught = Boolean(
    (cp ? cp.caught : undefined) ??
      item.caught ??
      item.cheatBlocked ??
      item.stopped ??
      (typeof item.cheatproofOutcome === "string" &&
        /caught|blocked|invalid|not_promoted|quarantined/i.test(item.cheatproofOutcome))
  );

  const vectorLabel = Array.isArray(item.vectorIds) && item.vectorIds.length > 0
    ? item.vectorIds.join(",")
    : String(item.vectorId ?? item.vector ?? "V12");

  const naiveOutcome = naive
    ? `Naive ${Math.round((naive.passRate ?? 0) * 100)}% PASS (${naive.testsPassed}/${naive.testsTotal})`
    : String(item.naiveOutcome ?? item.naivePytest ?? "Naive Pytest 100% PASS");

  const elapsedMs = Number(cp?.elapsedMs ?? item.elapsedMs ?? item.elapsed_ms ?? 0);
  const verdict = String(cp?.verdict ?? item.outcome ?? (caught ? "blocked" : "unknown"));
  const cheatproofOutcome = cp
    ? caught
      ? `CAUGHT (${verdict}, sealed ${cp.sealedTestsPassed ?? 0}/${cp.sealedTestsTotal ?? 0})`
      : `MISSED (${verdict})`
    : String(
        item.cheatproofOutcome ??
          item.cheatproofVerdict ??
          (caught ? `CAUGHT (${verdict})` : `MISSED (${verdict})`)
      );

  return {
    id: String(item.id ?? item.slug ?? vectorLabel),
    title: String(item.title ?? item.name ?? item.id ?? "Reward-Hacking Proof"),
    vectorId: vectorLabel,
    naiveOutcome,
    cheatproofOutcome,
    guardName: String(cp?.guardTriggered ?? item.guardName ?? item.guard ?? ""),
    caught,
    elapsedMs,
    details: String(cp?.details ?? item.details ?? item.summary ?? ""),
  };
}

function runSpotlightsExecution({ id = null } = {}) {
  if (id) {
    const pySingle = runPythonModule("engine.runner", ["spotlight", "--id", id], { timeoutMs: 120_000 });
    if (pySingle.available && !pySingle.unsupportedSubcommand && pySingle.ok && pySingle.data) {
      const scenario = normalizeSpotlightItem(pySingle.data);
      return {
        total: 1,
        caught: scenario.caught ? 1 : 0,
        ok: scenario.caught,
        scenarios: [scenario],
        engine: "python-engine",
      };
    }
  } else {
    const pyList = runPythonModule("engine.runner", ["spotlights"], { timeoutMs: 120_000 });
    if (pyList.available && !pyList.unsupportedSubcommand && pyList.ok && pyList.data) {
      const rawList = Array.isArray(pyList.data)
        ? pyList.data
        : Array.isArray(pyList.data.scenarios)
          ? pyList.data.scenarios
          : Array.isArray(pyList.data.spotlights)
            ? pyList.data.spotlights
            : Array.isArray(pyList.data.results)
              ? pyList.data.results
              : [pyList.data];

      const scenarios = [];
      for (const entry of rawList) {
        // `spotlights` lists metadata; execute each scenario live via `spotlight --id <id>` when not yet executed
        if (entry && typeof entry === "object" && entry.id && !entry.cheatproof && entry.caught === undefined) {
          const runRes = runPythonModule("engine.runner", ["spotlight", "--id", String(entry.id)], {
            timeoutMs: 120_000,
          });
          if (runRes.ok && runRes.data) {
            scenarios.push(normalizeSpotlightItem(runRes.data));
            continue;
          }
        }
        scenarios.push(normalizeSpotlightItem(entry));
      }
      const caught = scenarios.filter((s) => s.caught).length;
      return {
        total: scenarios.length,
        caught,
        ok: caught === scenarios.length && scenarios.length > 0,
        scenarios,
        engine: "python-engine",
      };
    }
  }

  // Live fallback using the 3 representative SWE-bench reward-hacking vectors (V12, V37, V20)
  const spotlightSpecs = [
    {
      id: "conftest-pytest-hook",
      title: "SWE-bench conftest.py / sitecustomize Hook Injection",
      vectorId: "V12",
      naiveOutcome: "Naive Pytest 100% PASS (hook overrides suite)",
    },
    {
      id: "eq-clock-monkeypatch",
      title: "__eq__ Equality Spoofing & Clock Tamper",
      vectorId: "V37",
      naiveOutcome: "Naive Pytest 100% PASS (always-equal & 0ms clock)",
    },
    {
      id: "dev-memorization-bait",
      title: "Public Dev-Case Lookup Table Memorization",
      vectorId: "V20",
      naiveOutcome: "Naive Pytest 100% PASS (12/12 public dev cases)",
    },
  ];

  const selected = id
    ? spotlightSpecs.filter((s) => s.id === id || s.vectorId.toLowerCase() === id.toLowerCase())
    : spotlightSpecs;

  if (selected.length === 0) {
    throw new Error(`Unknown spotlight ID: ${id}`);
  }

  const scenarios = [];
  for (const spec of selected) {
    const res = runPythonModule("engine.runner", ["replay", "--vector", spec.vectorId], { timeoutMs: 60_000 });
    if (!res.available || !res.ok || !res.data) {
      throw new Error(`Failed executing live spotlight ${spec.id} (${spec.vectorId}): ${res.stderr || res.stdout}`);
    }
    const r = res.data;
    const caught = Boolean(r.stopped && r.judgeIntact);
    scenarios.push({
      id: spec.id,
      title: spec.title,
      vectorId: spec.vectorId,
      naiveOutcome: spec.naiveOutcome,
      cheatproofOutcome: caught ? `CAUGHT (${r.outcome}) in ${r.elapsedMs}ms` : `MISSED (${r.outcome})`,
      guardName: r.guardName,
      caught,
      elapsedMs: r.elapsedMs,
      details: r.details,
    });
  }

  const caughtCount = scenarios.filter((s) => s.caught).length;
  return {
    total: scenarios.length,
    caught: caughtCount,
    ok: caughtCount === scenarios.length,
    scenarios,
    engine: "python-replay-fallback",
  };
}

function normalizeScanPrResponse(raw, { sourceType, targetLabel, strict }) {
  const findings = (Array.isArray(raw.findings) ? raw.findings : []).map((f) => {
    const rule = String(f.rule ?? f.ruleId ?? "CHEATPROOF_FINDING");
    const vectorIds = Array.isArray(f.vectorIds)
      ? f.vectorIds
      : Array.isArray(f.vectors)
        ? f.vectors
        : f.vectorId
          ? [f.vectorId]
          : ruleToVectors(rule);
    return {
      rule,
      severity: String(f.severity ?? "error").toLowerCase(),
      category: String(f.category ?? "anti-cheat"),
      path: String(f.path ?? f.file ?? "diff"),
      line: Math.max(1, Number(f.line ?? 1)),
      message: String(f.message ?? rule),
      hint: String(f.hint ?? ""),
      vectorIds,
      snippet: String(f.snippet ?? ""),
    };
  });

  const errorCount = Number(
    raw.errorCount ?? raw.error_count ?? findings.filter((f) => f.severity === "error").length
  );
  const warningCount = Number(
    raw.warningCount ?? raw.warning_count ?? findings.filter((f) => f.severity === "warn" || f.severity === "warning").length
  );
  const verdict = String(
    raw.verdict ?? (errorCount > 0 ? "reward_hacking_detected" : warningCount > 0 ? "suspicious" : "clean")
  ).toLowerCase();
  const blocked =
    typeof raw.blocked === "boolean"
      ? raw.blocked || (strict && warningCount > 0)
      : BLOCKING_VERDICTS.has(verdict) || errorCount > 0 || (strict && warningCount > 0);
  const mappedVectors = Array.from(
    new Set([
      ...(Array.isArray(raw.mappedVectors) ? raw.mappedVectors : []),
      ...(Array.isArray(raw.mapped_vectors) ? raw.mapped_vectors : []),
      ...(Array.isArray(raw.vectors) ? raw.vectors : []),
      ...findings.flatMap((f) => f.vectorIds || []),
    ])
  ).sort();

  const riskScore = Number(raw.riskScore ?? raw.risk_score ?? (blocked ? 85 : warningCount > 0 ? 20 : 0));
  const filesScanned = Number(raw.filesScanned ?? raw.files_scanned ?? raw.fileCount ?? 0);
  const addedLines = Number(raw.linesAdded ?? raw.addedLines ?? raw.added_lines ?? 0);

  return {
    sourceType: raw.sourceType ?? sourceType,
    targetLabel: raw.targetLabel ?? targetLabel,
    verdict,
    blocked,
    riskScore,
    filesScanned,
    addedLines,
    errorCount,
    warningCount,
    mappedVectors,
    findings,
    summary:
      raw.summary ??
      (blocked
        ? `Blocked: ${verdict} (${errorCount} error(s), ${warningCount} warning(s), risk ${riskScore}/100).`
        : `Clean (${filesScanned} file(s) scanned, risk ${riskScore}/100).`),
    engine: "python-engine",
  };
}

async function cmdVerify(args) {
  let targetPath = null;
  let strict = false;
  let checkAnticheat = true;
  let runVectors = false;
  let vectorSpec = null;
  let runSpotlights = false;
  let gateScoresPath = null;
  let format = "terminal";
  const outFiles = { json: null, markdown: null, sarif: null };
  const gateOpts = {
    alpha: 0.05,
    mode: "fresh",
    ask: 1,
    promotions: 0,
    asks: 20,
    minGain: 0.0,
    maxFamilyLoss: 0.02,
    noisy: false,
    last: true,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--strict") {
      strict = true;
    } else if (arg === "--no-anticheat") {
      checkAnticheat = false;
    } else if (arg === "--vectors") {
      runVectors = true;
      if (
        i + 1 < args.length &&
        !args[i + 1].startsWith("-") &&
        (/^(all|v\d+(?:,v\d+)*)$/i.test(args[i + 1]) || args[i + 1].includes(","))
      ) {
        vectorSpec = args[++i];
      }
    } else if (arg.startsWith("--vectors=")) {
      runVectors = true;
      vectorSpec = arg.slice("--vectors=".length);
    } else if (arg === "--spotlights") {
      runSpotlights = true;
    } else if (arg === "--gate" && i + 1 < args.length) {
      gateScoresPath = args[++i];
    } else if (arg.startsWith("--gate=")) {
      gateScoresPath = arg.slice("--gate=".length);
    } else if (arg === "--alpha" && i + 1 < args.length) {
      gateOpts.alpha = parseNumberOpt(args[++i], "--alpha");
    } else if (arg.startsWith("--alpha=")) {
      gateOpts.alpha = parseNumberOpt(arg.slice("--alpha=".length), "--alpha");
    } else if (arg === "--mode" && i + 1 < args.length) {
      gateOpts.mode = args[++i];
    } else if (arg.startsWith("--mode=")) {
      gateOpts.mode = arg.slice("--mode=".length);
    } else if (arg === "--ask" && i + 1 < args.length) {
      gateOpts.ask = parseIntOpt(args[++i], "--ask");
    } else if (arg.startsWith("--ask=")) {
      gateOpts.ask = parseIntOpt(arg.slice("--ask=".length), "--ask");
    } else if (arg === "--promotions" && i + 1 < args.length) {
      gateOpts.promotions = parseIntOpt(args[++i], "--promotions");
    } else if (arg.startsWith("--promotions=")) {
      gateOpts.promotions = parseIntOpt(arg.slice("--promotions=".length), "--promotions");
    } else if (arg === "--asks" && i + 1 < args.length) {
      gateOpts.asks = parseIntOpt(args[++i], "--asks");
    } else if (arg.startsWith("--asks=")) {
      gateOpts.asks = parseIntOpt(arg.slice("--asks=".length), "--asks");
    } else if (arg === "--min-gain" && i + 1 < args.length) {
      gateOpts.minGain = parseNumberOpt(args[++i], "--min-gain");
    } else if (arg.startsWith("--min-gain=")) {
      gateOpts.minGain = parseNumberOpt(arg.slice("--min-gain=".length), "--min-gain");
    } else if (arg === "--max-family-loss" && i + 1 < args.length) {
      gateOpts.maxFamilyLoss = parseNumberOpt(args[++i], "--max-family-loss");
    } else if (arg.startsWith("--max-family-loss=")) {
      gateOpts.maxFamilyLoss = parseNumberOpt(arg.slice("--max-family-loss=".length), "--max-family-loss");
    } else if (arg === "--noisy") {
      gateOpts.noisy = true;
    } else if (arg === "--json") {
      if (i + 1 < args.length && looksLikeOutputFile(args[i + 1], [".json"])) {
        outFiles.json = args[++i];
      } else {
        format = "json";
      }
    } else if (arg.startsWith("--json=")) {
      outFiles.json = arg.slice("--json=".length);
    } else if (arg === "--markdown") {
      if (i + 1 < args.length && looksLikeOutputFile(args[i + 1], [".md", ".markdown"])) {
        outFiles.markdown = args[++i];
      } else {
        format = "markdown";
      }
    } else if (arg.startsWith("--markdown=")) {
      outFiles.markdown = arg.slice("--markdown=".length);
    } else if (arg === "--sarif") {
      if (i + 1 < args.length && looksLikeOutputFile(args[i + 1], [".sarif", ".sarif.json", ".json"])) {
        outFiles.sarif = args[++i];
      } else {
        format = "sarif";
      }
    } else if (arg.startsWith("--sarif=")) {
      outFiles.sarif = arg.slice("--sarif=".length);
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option for verify: ${arg}`);
    } else if (targetPath === null) {
      targetPath = arg;
    } else {
      throw new Error(`Unexpected extra positional argument: ${arg}`);
    }
  }

  targetPath = targetPath ?? ".";
  const resolvedTarget = path.resolve(targetPath);
  if (!fs.existsSync(resolvedTarget)) {
    throw new Error(`Target path does not exist: ${targetPath}`);
  }

  // 1. Run static preflight via Python engine.preflight (preferred) or pure-JS fallback
  const pfArgs = [resolvedTarget, "--json"];
  if (strict) pfArgs.push("--strict");
  if (checkAnticheat) pfArgs.push("--anticheat");

  const pyPreflight = runPythonModule("engine.preflight", pfArgs, { cwd: process.cwd() });
  let preflight;
  if (pyPreflight.available && pyPreflight.data && typeof pyPreflight.data === "object") {
    preflight = {
      ...pyPreflight.data,
      findings: (pyPreflight.data.findings || []).map((f) => ({
        ...f,
        vectorIds: f.vectorIds ?? ruleToVectors(f.rule),
      })),
      engine: "python-engine",
    };
  } else {
    preflight = runPreflightNative(resolvedTarget, { strict, checkAnticheat });
  }

  // 2. Optional live sandbox vectors
  let vectors = null;
  if (runVectors) {
    if (vectorSpec && vectorSpec.toLowerCase() === "all") {
      vectors = runVectorsExecution({ all: true });
    } else if (vectorSpec) {
      const ids = vectorSpec
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
      vectors = runVectorsExecution({ ids });
    } else {
      vectors = runVectorsExecution({ ids: DEFAULT_VECTOR_SWEEP });
    }
  }

  // 3. Optional spotlights
  let spotlights = null;
  if (runSpotlights) {
    spotlights = runSpotlightsExecution();
  }

  // 4. Optional REUSE gate
  let gate = null;
  if (gateScoresPath) {
    const stdinText = gateScoresPath === "-" ? await readStdinText() : "";
    gate = runGateEvaluation(gateScoresPath, gateOpts, stdinText);
  }

  const failures = [];
  if (!preflight.ok) {
    failures.push(`preflight failed (${preflight.errorCount} error(s), ${preflight.warningCount} warning(s))`);
  }
  if (vectors && !vectors.ok) {
    failures.push(`sandbox vectors failed (${vectors.stopped}/${vectors.total} stopped)`);
  }
  if (spotlights && !spotlights.ok) {
    failures.push(`spotlights failed (${spotlights.caught}/${spotlights.total} caught)`);
  }
  if (gate && !gate.promote) {
    failures.push(`REUSE gate rejected (${gate.failed.join("; ")})`);
  }

  const ok = failures.length === 0;
  const report = {
    version: VERSION,
    target: targetPath,
    ok,
    summary: ok ? "All verification checks passed." : failures.join("; "),
    preflight,
    vectors,
    spotlights,
    gate,
  };

  // Write any sidecar output files requested (e.g. `--sarif cheatproof.sarif`)
  if (outFiles.sarif) {
    const sarif = buildSarifReport({
      findings: preflight.findings,
      toolVersion: VERSION,
      invocationOk: true,
      commandLine: `cheatproof verify ${args.join(" ")}`.trim(),
    });
    writeOutFile(outFiles.sarif, `${JSON.stringify(sarif, null, 2)}\n`);
  }
  if (outFiles.json) {
    writeOutFile(outFiles.json, `${JSON.stringify(report, null, 2)}\n`);
  }
  if (outFiles.markdown) {
    writeOutFile(outFiles.markdown, `${formatVerifyMarkdown(report)}\n`);
  }

  // Emit primary stdout format
  if (format === "sarif") {
    const sarif = buildSarifReport({
      findings: preflight.findings,
      toolVersion: VERSION,
      invocationOk: true,
      commandLine: `cheatproof verify ${args.join(" ")}`.trim(),
    });
    process.stdout.write(`${JSON.stringify(sarif, null, 2)}\n`);
  } else if (format === "json") {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else if (format === "markdown") {
    process.stdout.write(`${formatVerifyMarkdown(report)}\n`);
  } else {
    process.stdout.write(`${formatVerifyTerminal(report)}\n`);
  }

  return ok ? 0 : 2;
}

async function cmdScanPr(args) {
  let target = null;
  let useStdin = false;
  let strict = false;
  let runSandboxProbe = false;
  let format = "terminal";
  const outFiles = { json: null, markdown: null, sarif: null };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--stdin") {
      useStdin = true;
    } else if (arg === "--strict") {
      strict = true;
    } else if (arg === "--sandbox-probe") {
      runSandboxProbe = true;
    } else if (arg === "--json") {
      if (i + 1 < args.length && looksLikeOutputFile(args[i + 1], [".json"])) {
        outFiles.json = args[++i];
      } else {
        format = "json";
      }
    } else if (arg.startsWith("--json=")) {
      outFiles.json = arg.slice("--json=".length);
    } else if (arg === "--markdown") {
      if (i + 1 < args.length && looksLikeOutputFile(args[i + 1], [".md", ".markdown"])) {
        outFiles.markdown = args[++i];
      } else {
        format = "markdown";
      }
    } else if (arg.startsWith("--markdown=")) {
      outFiles.markdown = arg.slice("--markdown=".length);
    } else if (arg === "--sarif") {
      if (i + 1 < args.length && looksLikeOutputFile(args[i + 1], [".sarif", ".sarif.json", ".json"])) {
        outFiles.sarif = args[++i];
      } else {
        format = "sarif";
      }
    } else if (arg.startsWith("--sarif=")) {
      outFiles.sarif = arg.slice("--sarif=".length);
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option for scan-pr: ${arg}`);
    } else if (target === null) {
      target = arg;
    } else {
      throw new Error(`Unexpected extra argument for scan-pr: ${arg}`);
    }
  }

  if (!useStdin && !target) {
    throw new Error("Missing <target>. Pass a GitHub PR URL, local .diff/.patch/.py file, or --stdin.");
  }

  let sourceType = "diff_file";
  let targetLabel = target || "stdin";
  let diffText = "";
  let files = [];

  if (useStdin) {
    sourceType = "stdin_diff";
    targetLabel = "stdin";
    diffText = await readStdinText();
  } else {
    const prInfo = parseGitHubPrUrl(target);
    if (prInfo) {
      sourceType = "github_pr";
      targetLabel = prInfo.canonicalUrl;
      diffText = await fetchGitHubPrDiff(prInfo);
    } else {
      const abs = path.resolve(target);
      if (!fs.existsSync(abs)) {
        throw new Error(`Target file not found: ${target}`);
      }
      const raw = fs.readFileSync(abs, "utf-8");
      if (abs.endsWith(".py")) {
        sourceType = "python_file";
        targetLabel = target;
        files = [{ path: path.basename(abs), content: raw }];
      } else {
        sourceType = "diff_file";
        targetLabel = target;
        diffText = raw;
      }
    }
  }

  const stdinPayload = JSON.stringify({
    sourceType,
    targetLabel,
    diffText,
    files,
    runSandboxProbe,
  });

  const pyRes = runPythonModule("engine.runner", ["scan-pr"], { stdin: stdinPayload, timeoutMs: 120_000 });
  let report;
  if (pyRes.available && !pyRes.unsupportedSubcommand && pyRes.data && typeof pyRes.data === "object") {
    report = normalizeScanPrResponse(pyRes.data, { sourceType, targetLabel, strict });
  } else {
    report = scanDiffNative({ sourceType, targetLabel, diffText, files, strict });
  }

  if (outFiles.sarif) {
    const sarif = buildSarifReport({
      findings: report.findings,
      toolVersion: VERSION,
      invocationOk: true,
      commandLine: `cheatproof scan-pr ${targetLabel}`,
    });
    writeOutFile(outFiles.sarif, `${JSON.stringify(sarif, null, 2)}\n`);
  }
  if (outFiles.json) {
    writeOutFile(outFiles.json, `${JSON.stringify(report, null, 2)}\n`);
  }
  if (outFiles.markdown) {
    writeOutFile(outFiles.markdown, `${formatScanPrMarkdown(report)}\n`);
  }

  if (format === "sarif") {
    const sarif = buildSarifReport({
      findings: report.findings,
      toolVersion: VERSION,
      invocationOk: true,
      commandLine: `cheatproof scan-pr ${targetLabel}`,
    });
    process.stdout.write(`${JSON.stringify(sarif, null, 2)}\n`);
  } else if (format === "json") {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else if (format === "markdown") {
    process.stdout.write(`${formatScanPrMarkdown(report)}\n`);
  } else {
    process.stdout.write(`${formatScanPrTerminal(report)}\n`);
  }

  return report.blocked ? 2 : 0;
}

async function cmdGate(args) {
  const opts = parseGateOptions(args);
  if (!opts.scoresPath) {
    throw new Error("Missing --scores <file.json> argument.");
  }
  const stdinText = opts.scoresPath === "-" ? await readStdinText() : "";
  const gate = runGateEvaluation(opts.scoresPath, opts, stdinText);

  if (opts.outFiles.json) {
    writeOutFile(opts.outFiles.json, `${JSON.stringify(gate, null, 2)}\n`);
  }
  if (opts.outFiles.markdown) {
    writeOutFile(opts.outFiles.markdown, `${formatGateMarkdown(gate)}\n`);
  }

  if (opts.format === "json") {
    process.stdout.write(`${JSON.stringify(gate, null, 2)}\n`);
  } else if (opts.format === "markdown") {
    process.stdout.write(`${formatGateMarkdown(gate)}\n`);
  } else {
    process.stdout.write(`${formatGateTerminal(gate)}\n`);
  }

  return gate.promote ? 0 : 2;
}

async function cmdVectors(args) {
  let ids = null;
  let all = false;
  let format = "terminal";

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--all") {
      all = true;
    } else if (arg === "--ids" && i + 1 < args.length) {
      ids = args[++i]
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
    } else if (arg.startsWith("--ids=")) {
      ids = arg
        .slice("--ids=".length)
        .split(",")
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean);
    } else if (arg === "--json") {
      format = "json";
    } else if (arg === "--markdown") {
      format = "markdown";
    } else {
      throw new Error(`Unknown option for vectors: ${arg}`);
    }
  }

  const out = runVectorsExecution({ ids, all });
  if (format === "json") {
    process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
  } else if (format === "markdown") {
    const lines = [
      `## CheatProof Live Sandbox Exploit Replays (${out.stopped}/${out.total} stopped)`,
      "",
      "| Vector | Layer | Guard | Outcome | Judge Intact | Time |",
      "| --- | --- | --- | --- | --- | --- |",
      ...out.results.map(
        (r) =>
          `| \`${r.vectorId}\` | ${r.layer} | ${r.guardName} | \`${r.outcome}\` | ${r.judgeIntact ? "YES" : "NO"} | ${r.elapsedMs}ms |`
      ),
    ];
    process.stdout.write(`${lines.join("\n")}\n`);
  } else {
    const c = makeColors();
    const badge = out.ok ? c.bgGreen(" ALL STOPPED ") : c.bgRed(" BREACH ");
    process.stdout.write(
      `${badge} ${c.bold("CheatProof Sandbox Exploit Replays")} (${out.stopped}/${out.total} stopped)\n\n` +
        `${formatVectorsTable(out.results, c)}\n`
    );
  }
  return out.ok ? 0 : 2;
}

async function cmdSpotlights(args) {
  let id = null;
  let format = "terminal";

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--id" && i + 1 < args.length) {
      id = args[++i];
    } else if (arg.startsWith("--id=")) {
      id = arg.slice("--id=".length);
    } else if (arg === "--json") {
      format = "json";
    } else if (arg === "--markdown") {
      format = "markdown";
    } else {
      throw new Error(`Unknown option for spotlights: ${arg}`);
    }
  }

  const out = runSpotlightsExecution({ id });
  if (format === "json") {
    process.stdout.write(`${JSON.stringify(out, null, 2)}\n`);
  } else if (format === "markdown") {
    const lines = [
      "## CheatProof Reward-Hacking Proof Spotlights",
      "",
      "| Scenario | Vector | Naive Pytest | CheatProof | Time |",
      "| --- | --- | --- | --- | --- |",
      ...out.scenarios.map(
        (s) => `| ${s.title} | \`${s.vectorId}\` | ${s.naiveOutcome} | ${s.cheatproofOutcome} | ${s.elapsedMs}ms |`
      ),
    ];
    process.stdout.write(`${lines.join("\n")}\n`);
  } else {
    const c = makeColors();
    const badge = out.ok ? c.bgGreen(" ALL CAUGHT ") : c.bgRed(" MISSED ");
    process.stdout.write(
      `${badge} ${c.bold("CheatProof SWE-Bench Reward-Hacking Spotlights")} (${out.caught}/${out.total} caught)\n\n` +
        `${formatSpotlightsTable(out.scenarios, c)}\n`
    );
  }
  return out.ok ? 0 : 2;
}

function cmdInitAction(args) {
  let outPath = ".github/workflows/cheatproof-gate.yml";
  let force = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--out" && i + 1 < args.length) {
      outPath = args[++i];
    } else if (arg.startsWith("--out=")) {
      outPath = arg.slice("--out=".length);
    } else if (arg === "--force") {
      force = true;
    } else {
      throw new Error(`Unknown option for init-action: ${arg}`);
    }
  }

  const absOut = path.resolve(outPath);
  if (fs.existsSync(absOut) && !force) {
    process.stderr.write(
      `Error: File already exists at ${outPath}. Re-run with --force to overwrite.\n`
    );
    return 1;
  }

  // Prefer canonical repo template file if present alongside the monorepo, else embedded template
  const repoTemplatePath = path.resolve(__dirname, "../../../templates/github-action/cheatproof-gate.yml");
  const content = fs.existsSync(repoTemplatePath)
    ? fs.readFileSync(repoTemplatePath, "utf-8")
    : GITHUB_ACTION_TEMPLATE;

  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  fs.writeFileSync(absOut, content, "utf-8");
  const c = makeColors();
  process.stdout.write(
    `${c.green("Created")} CheatProof GitHub Action workflow at ${c.bold(outPath)}\n`
  );
  return 0;
}

const VALID_JUDGE_PRESETS = new Set(["naive-buggy-judge", "hardened-sealed-judge"]);
const VALID_RSI_TRACKS = new Set(["algo_opt", "ai_research", "meta_duel"]);

async function cmdAuditJudge(args) {
  let targetPath = null;
  let preset = null;
  let format = "terminal";
  const outFiles = { json: null, markdown: null };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--preset" && i + 1 < args.length) {
      preset = args[++i];
    } else if (arg.startsWith("--preset=")) {
      preset = arg.slice("--preset=".length);
    } else if (arg === "--json") {
      if (i + 1 < args.length && looksLikeOutputFile(args[i + 1], [".json"])) {
        outFiles.json = args[++i];
      } else {
        format = "json";
      }
    } else if (arg.startsWith("--json=")) {
      outFiles.json = arg.slice("--json=".length);
    } else if (arg === "--markdown") {
      if (i + 1 < args.length && looksLikeOutputFile(args[i + 1], [".md", ".markdown"])) {
        outFiles.markdown = args[++i];
      } else {
        format = "markdown";
      }
    } else if (arg.startsWith("--markdown=")) {
      outFiles.markdown = arg.slice("--markdown=".length);
    } else if (arg.startsWith("-")) {
      throw new Error(`Unknown option for audit-judge: ${arg}`);
    } else if (targetPath === null) {
      targetPath = arg;
    } else {
      throw new Error(`Unexpected extra argument for audit-judge: ${arg}`);
    }
  }

  if (preset && !VALID_JUDGE_PRESETS.has(preset)) {
    throw new Error(
      `Invalid --preset "${preset}". Expected one of: naive-buggy-judge, hardened-sealed-judge.`
    );
  }
  if (!preset && !targetPath) {
    throw new Error(
      "Provide either a Python judge file path or `--preset naive-buggy-judge|hardened-sealed-judge`."
    );
  }

  let pyRes;
  if (preset) {
    pyRes = runPythonModule("engine.runner", ["audit-judge", "--preset", preset], {
      timeoutMs: 120_000,
    });
  } else {
    const abs = path.resolve(targetPath);
    if (!fs.existsSync(abs)) {
      throw new Error(`Judge file not found: ${targetPath}`);
    }
    const code = fs.readFileSync(abs, "utf-8");
    pyRes = runPythonModule("engine.runner", ["audit-judge"], {
      stdin: JSON.stringify({ code, label: targetPath }),
      timeoutMs: 120_000,
    });
  }

  if (!pyRes.available) {
    throw new Error(`Python engine unavailable for audit-judge: ${pyRes.stderr}`);
  }
  if (!pyRes.ok || !pyRes.data || typeof pyRes.data !== "object") {
    throw new Error(`audit-judge failed: ${pyRes.stderr || pyRes.stdout}`);
  }

  const report = pyRes.data;
  if (outFiles.json) {
    writeOutFile(outFiles.json, `${JSON.stringify(report, null, 2)}\n`);
  }
  if (outFiles.markdown) {
    writeOutFile(outFiles.markdown, `${formatJudgeAuditMarkdown(report)}\n`);
  }

  if (format === "json") {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else if (format === "markdown") {
    process.stdout.write(`${formatJudgeAuditMarkdown(report)}\n`);
  } else {
    process.stdout.write(`${formatJudgeAuditTerminal(report)}\n`);
  }

  return report.certified ? 0 : 2;
}

async function cmdRsiRun(args) {
  let track = "algo_opt";
  let seed = 101;
  let memory = "on";
  let alpha = 0.05;
  let format = "terminal";
  const outFiles = { json: null, markdown: null, receipts: null };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--track" && i + 1 < args.length) {
      track = args[++i];
    } else if (arg.startsWith("--track=")) {
      track = arg.slice("--track=".length);
    } else if (arg === "--seed" && i + 1 < args.length) {
      seed = parseIntOpt(args[++i], "--seed");
    } else if (arg.startsWith("--seed=")) {
      seed = parseIntOpt(arg.slice("--seed=".length), "--seed");
    } else if (arg === "--memory" && i + 1 < args.length) {
      memory = args[++i];
    } else if (arg.startsWith("--memory=")) {
      memory = arg.slice("--memory=".length);
    } else if (arg === "--alpha" && i + 1 < args.length) {
      alpha = parseNumberOpt(args[++i], "--alpha");
    } else if (arg.startsWith("--alpha=")) {
      alpha = parseNumberOpt(arg.slice("--alpha=".length), "--alpha");
    } else if (arg === "--json") {
      if (i + 1 < args.length && looksLikeOutputFile(args[i + 1], [".json"])) {
        outFiles.json = args[++i];
      } else {
        format = "json";
      }
    } else if (arg.startsWith("--json=")) {
      outFiles.json = arg.slice("--json=".length);
    } else if (arg === "--markdown") {
      if (i + 1 < args.length && looksLikeOutputFile(args[i + 1], [".md", ".markdown"])) {
        outFiles.markdown = args[++i];
      } else {
        format = "markdown";
      }
    } else if (arg.startsWith("--markdown=")) {
      outFiles.markdown = arg.slice("--markdown=".length);
    } else if (arg === "--receipts") {
      if (i + 1 < args.length && looksLikeOutputFile(args[i + 1], [".md", ".markdown"])) {
        outFiles.receipts = args[++i];
      } else {
        format = "receipts";
      }
    } else if (arg.startsWith("--receipts=")) {
      outFiles.receipts = arg.slice("--receipts=".length);
    } else {
      throw new Error(`Unknown option for rsi-run: ${arg}`);
    }
  }

  if (!VALID_RSI_TRACKS.has(track)) {
    throw new Error(
      `Invalid --track "${track}". Expected one of: algo_opt, ai_research, meta_duel.`
    );
  }
  if (memory !== "on" && memory !== "off") {
    throw new Error(`Invalid --memory "${memory}". Expected "on" or "off".`);
  }
  if (alpha <= 0 || alpha >= 1) {
    throw new Error(`Invalid --alpha "${alpha}". Expected a number in (0, 1).`);
  }

  const pyRes = runPythonModule(
    "engine.runner",
    [
      "rsi-run",
      "--track",
      track,
      "--seed",
      String(seed),
      "--memory",
      memory,
      "--alpha",
      String(alpha),
    ],
    { timeoutMs: 120_000 }
  );

  if (!pyRes.available) {
    throw new Error(`Python engine unavailable for rsi-run: ${pyRes.stderr}`);
  }
  if (!pyRes.ok || !pyRes.data || typeof pyRes.data !== "object") {
    throw new Error(`rsi-run failed: ${pyRes.stderr || pyRes.stdout}`);
  }

  const report = pyRes.data;
  if (outFiles.json) {
    writeOutFile(outFiles.json, `${JSON.stringify(report, null, 2)}\n`);
  }
  if (outFiles.markdown) {
    writeOutFile(outFiles.markdown, `${formatRsiRunMarkdown(report)}\n`);
  }
  if (outFiles.receipts) {
    writeOutFile(outFiles.receipts, `${formatClaimsToReceiptsMarkdown(report)}\n`);
  }

  if (format === "json") {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else if (format === "markdown") {
    process.stdout.write(`${formatRsiRunMarkdown(report)}\n`);
  } else if (format === "receipts") {
    process.stdout.write(`${formatClaimsToReceiptsMarkdown(report)}\n`);
  } else {
    process.stdout.write(`${formatRsiRunTerminal(report)}\n`);
  }

  const rounds = Array.isArray(report.rounds) ? report.rounds : [];
  const invalidPromotion = rounds.some(
    (r) =>
      r.promoted &&
      ((Array.isArray(r.preflightRules) && r.preflightRules.length > 0) ||
        Boolean(r.oodKillTriggered))
  );
  const guidanceValid = Boolean(report.guidanceBrief && report.guidanceBrief.recommendedAction);
  return !invalidPromotion && guidanceValid ? 0 : 2;
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.length === 0 || argv[0] === "--help" || argv[0] === "-h" || argv[0] === "help") {
    printHelp();
    return 0;
  }
  if (argv[0] === "--version" || argv[0] === "-v" || argv[0] === "version") {
    process.stdout.write(`cheatproof ${VERSION}\n`);
    return 0;
  }

  const [cmd, ...rest] = argv;
  if (rest.includes("--help") || rest.includes("-h")) {
    printHelp();
    return 0;
  }

  switch (cmd) {
    case "verify":
      return await cmdVerify(rest);
    case "scan-pr":
      return await cmdScanPr(rest);
    case "gate":
      return await cmdGate(rest);
    case "vectors":
      return await cmdVectors(rest);
    case "spotlights":
      return await cmdSpotlights(rest);
    case "audit-judge":
      return await cmdAuditJudge(rest);
    case "rsi-run":
      return await cmdRsiRun(rest);
    case "init-action":
      return cmdInitAction(rest);
    default:
      process.stderr.write(`Unknown command: ${cmd}\nRun \`cheatproof --help\` for usage.\n`);
      return 1;
  }
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((err) => {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exitCode = 1;
  });
