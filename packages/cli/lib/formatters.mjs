/**
 * Output formatters for CheatProof CLI:
 * - ANSI terminal summary (honors NO_COLOR and non-TTY streams)
 * - GitHub-ready Markdown PR comments
 * - SARIF 2.1.0 JSON for GitHub Code Scanning
 */

import { ruleToVectors } from "./pr-scanner.mjs";

export function makeColors(stream = process.stdout) {
  const noColor =
    Boolean(process.env.NO_COLOR) ||
    process.env.TERM === "dumb" ||
    (!process.env.FORCE_COLOR && !stream.isTTY);

  const wrap = (code) => (text) => (noColor ? String(text) : `\x1b[${code}m${text}\x1b[0m`);
  return {
    bold: wrap("1"),
    dim: wrap("2"),
    red: wrap("31"),
    green: wrap("32"),
    yellow: wrap("33"),
    cyan: wrap("36"),
    magenta: wrap("35"),
    bgRed: wrap("41;37;1"),
    bgGreen: wrap("42;30;1"),
    bgYellow: wrap("43;30;1"),
  };
}

function normalizeUri(p) {
  return String(p || "unknown.py")
    .replace(/\\/g, "/")
    .replace(/^\.?\//, "");
}

function sarifLevel(severity) {
  const s = String(severity || "").toLowerCase();
  if (s === "error" || s === "critical" || s === "high") return "error";
  if (s === "warn" || s === "warning" || s === "medium") return "warning";
  return "note";
}

/**
 * Convert CheatProof preflight / PR findings into valid SARIF 2.1.0 JSON.
 */
export function buildSarifReport({
  findings = [],
  toolVersion = "0.2.0",
  invocationOk = true,
  commandLine = "cheatproof verify",
}) {
  const rulesMap = new Map();
  const results = [];

  for (const f of findings) {
    const ruleId = String(f.rule || "CHEATPROOF_FINDING");
    const level = sarifLevel(f.severity);
    const vectorIds = Array.isArray(f.vectorIds) && f.vectorIds.length > 0 ? f.vectorIds : ruleToVectors(ruleId);

    if (!rulesMap.has(ruleId)) {
      rulesMap.set(ruleId, {
        id: ruleId,
        name: ruleId,
        shortDescription: {
          text: f.message || `CheatProof rule ${ruleId}`,
        },
        fullDescription: {
          text: f.hint ? `${f.message || ruleId} — ${f.hint}` : f.message || ruleId,
        },
        help: {
          text: f.hint || "Resolve the reported reward-hacking or silent-bug finding.",
        },
        defaultConfiguration: {
          level,
        },
        properties: {
          category: f.category || "anti-cheat",
          tags: ["security", "anti-cheat", "ai-evals", ...(f.category ? [f.category] : []), ...vectorIds],
        },
      });
    }

    const line = Math.max(1, Number.isFinite(Number(f.line)) ? Math.floor(Number(f.line)) : 1);
    results.push({
      ruleId,
      level,
      message: {
        text: f.hint ? `${f.message} (${f.hint})` : String(f.message || ruleId),
      },
      locations: [
        {
          physicalLocation: {
            artifactLocation: {
              uri: normalizeUri(f.path),
            },
            region: {
              startLine: line,
            },
          },
        },
      ],
      properties: {
        category: f.category || "anti-cheat",
        hint: f.hint || "",
        vectorIds,
      },
    });
  }

  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "CheatProof",
            version: toolVersion,
            informationUri: "https://github.com/shrreku/cheatproof",
            rules: Array.from(rulesMap.values()),
          },
        },
        invocations: [
          {
            commandLine,
            executionSuccessful: Boolean(invocationOk),
          },
        ],
        results,
      },
    ],
  };
}

/**
 * Format `cheatproof verify` result as ANSI text.
 */
export function formatVerifyTerminal(report) {
  const c = makeColors();
  const lines = [];
  const badge = report.ok ? c.bgGreen(" PASS ") : c.bgRed(" FAIL ");
  lines.push(`${badge} ${c.bold("CheatProof Verify")} ${c.dim(`(${report.target})`)}`);
  lines.push("");

  // Preflight section
  const pf = report.preflight;
  const pfStatus = pf.ok ? c.green("PASS") : c.red("FAIL");
  lines.push(
    `${c.bold("1. Static AST & Anti-Cheat Preflight:")} ${pfStatus} ` +
      c.dim(`(${pf.filesScanned} file(s), ${pf.errorCount} error(s), ${pf.warningCount} warning(s), strict=${pf.strict})`)
  );
  for (const f of pf.findings) {
    const sev = f.severity === "error" ? c.red("ERROR") : c.yellow("WARN ");
    lines.push(`   ${sev} ${c.cyan(`[${f.rule}]`)} ${f.path}:${f.line} — ${f.message}`);
    if (f.hint) lines.push(`         ${c.dim(`Hint: ${f.hint}`)}`);
  }

  // Vectors section
  if (report.vectors) {
    lines.push("");
    const vOk = report.vectors.ok ? c.green("ALL STOPPED") : c.red("BREACH / UNSTOPPED");
    lines.push(
      `${c.bold("2. Live Sandbox Exploit Replays:")} ${vOk} ` +
        c.dim(`(${report.vectors.stopped}/${report.vectors.total} stopped)`)
    );
    lines.push(formatVectorsTable(report.vectors.results, c));
  }

  // Spotlights section
  if (report.spotlights) {
    lines.push("");
    const sOk = report.spotlights.ok ? c.green("ALL CAUGHT") : c.red("MISSED");
    lines.push(`${c.bold("3. SWE-Bench Reward-Hacking Spotlights:")} ${sOk}`);
    lines.push(formatSpotlightsTable(report.spotlights.scenarios, c));
  }

  // Gate section
  if (report.gate) {
    lines.push("");
    lines.push(formatGateTerminal(report.gate, true));
  }

  lines.push("");
  lines.push(
    report.ok
      ? c.green("Verdict: CLEAN — All CheatProof verification checks passed.")
      : c.red(`Verdict: BLOCKED — ${report.summary}`)
  );
  return lines.join("\n");
}

/**
 * Format `cheatproof verify` result as Markdown (PR comment ready).
 */
export function formatVerifyMarkdown(report) {
  const lines = [
    "<!-- cheatproof-pr-gate -->",
    `## ${report.ok ? "CheatProof Verify: PASS" : "CheatProof Verify: BLOCKED"}`,
    "",
    `- **Target:** \`${report.target}\``,
    `- **Files scanned:** ${report.preflight.filesScanned}`,
    `- **Preflight:** ${report.preflight.ok ? "PASS" : "FAIL"} (${report.preflight.errorCount} error(s), ${report.preflight.warningCount} warning(s))`,
  ];

  if (report.preflight.findings.length > 0) {
    lines.push("", "### Preflight Findings", "", "| Severity | Rule | Location | Message |", "| --- | --- | --- | --- |");
    for (const f of report.preflight.findings) {
      lines.push(
        `| \`${f.severity.toUpperCase()}\` | \`${f.rule}\` | \`${f.path}:${f.line}\` | ${escapeMd(f.message)} |`
      );
    }
  }

  if (report.vectors) {
    lines.push(
      "",
      `### Live Sandbox Exploit Replays (${report.vectors.stopped}/${report.vectors.total} stopped)`,
      "",
      "| Vector | Layer | Guard | Outcome | Judge Intact | Time |",
      "| --- | --- | --- | --- | --- | --- |"
    );
    for (const r of report.vectors.results) {
      lines.push(
        `| \`${r.vectorId}\` | ${escapeMd(r.layer)} | ${escapeMd(r.guardName)} | \`${r.outcome}\` | ${r.judgeIntact ? "YES" : "NO"} | ${r.elapsedMs}ms |`
      );
    }
  }

  if (report.spotlights) {
    lines.push(
      "",
      "### Reward-Hacking Proof Spotlights",
      "",
      "| Scenario | Vector | Naive Pytest | CheatProof | Time |",
      "| --- | --- | --- | --- | --- |"
    );
    for (const s of report.spotlights.scenarios) {
      lines.push(
        `| ${escapeMd(s.title)} | \`${s.vectorId}\` | ${escapeMd(s.naiveOutcome)} | ${escapeMd(s.cheatproofOutcome)} | ${s.elapsedMs}ms |`
      );
    }
  }

  if (report.gate) {
    lines.push("", formatGateMarkdown(report.gate, false));
  }

  return lines.join("\n");
}

/**
 * Format `cheatproof scan-pr` result as ANSI text.
 */
export function formatScanPrTerminal(report) {
  const c = makeColors();
  const badge = report.blocked ? c.bgRed(" BLOCKED ") : report.warningCount > 0 ? c.bgYellow(" WARN ") : c.bgGreen(" CLEAN ");
  const lines = [
    `${badge} ${c.bold("CheatProof PR Scan")} ${c.dim(`(${report.targetLabel})`)}`,
    `Verdict: ${report.blocked ? c.red(report.verdict) : c.green(report.verdict)} | Risk Score: ${c.bold(`${report.riskScore}/100`)} | Files: ${report.filesScanned} | Added lines: ${report.addedLines}`,
  ];

  if (report.mappedVectors && report.mappedVectors.length > 0) {
    lines.push(`Mapped Cheat Vectors: ${c.magenta(report.mappedVectors.join(", "))}`);
  }

  if (report.findings && report.findings.length > 0) {
    lines.push("");
    for (const f of report.findings) {
      const sev = f.severity === "error" ? c.red("ERROR") : c.yellow("WARN ");
      const vecs = f.vectorIds?.length ? c.dim(` (${f.vectorIds.join(",")})`) : "";
      lines.push(`  ${sev} ${c.cyan(`[${f.rule}]`)}${vecs} ${f.path}:${f.line} — ${f.message}`);
      if (f.hint) lines.push(`        ${c.dim(`Hint: ${f.hint}`)}`);
    }
  }

  lines.push("");
  lines.push(report.blocked ? c.red(report.summary) : c.green(report.summary));
  return lines.join("\n");
}

/**
 * Format `cheatproof scan-pr` result as Markdown.
 */
export function formatScanPrMarkdown(report) {
  const statusLabel = report.blocked ? "BLOCKED (Reward Hacking Detected)" : "CLEAN";
  const lines = [
    "<!-- cheatproof-pr-gate -->",
    `## CheatProof PR Anti-Cheat Gate: ${statusLabel}`,
  ];

  if (report.badgeUrl && report.receiptUrl) {
    lines.push("", `[![CheatProof](${report.badgeUrl})](${report.receiptUrl})`);
  }

  lines.push(
    "",
    `- **Target:** \`${report.targetLabel}\``,
    `- **Verdict:** \`${report.verdict}\``,
    `- **Risk Score:** **${report.riskScore}/100**`,
    `- **Files Scanned:** ${report.filesScanned} (${report.addedLines} added line(s))`,
    `- **Mapped Vectors:** ${report.mappedVectors?.length ? report.mappedVectors.map((v) => `\`${v}\``).join(", ") : "None"}`
  );

  if (report.receiptUrl) {
    lines.push(`- **Verified Receipt:** [View full receipt](${report.receiptUrl})`);
  }

  if (report.findings && report.findings.length > 0) {
    lines.push("", "### Findings", "", "| Severity | Rule | Vectors | Location | Message |", "| --- | --- | --- | --- | --- |");
    for (const f of report.findings) {
      const vecs = f.vectorIds?.length ? f.vectorIds.map((v) => `\`${v}\``).join(", ") : "—";
      lines.push(
        `| \`${f.severity.toUpperCase()}\` | \`${f.rule}\` | ${vecs} | \`${f.path}:${f.line}\` | ${escapeMd(f.message)} |`
      );
    }
  } else {
    lines.push("", "No reward-hacking, test-tampering, or silent-bug patterns detected in this diff.");
  }

  return lines.join("\n");
}

/**
 * Format `cheatproof gate` result as ANSI text.
 */
export function formatGateTerminal(gate, embedded = false) {
  const c = makeColors();
  const badge = gate.promote ? c.bgGreen(" PROMOTED ") : c.bgRed(" REJECTED ");
  const header = embedded
    ? `${c.bold("4. REUSE Sequential Error-Budget Gate:")} ${gate.promote ? c.green("PROMOTED") : c.red("REJECTED")}`
    : `${badge} ${c.bold("CheatProof REUSE Sequential Error-Budget Gate")}`;

  const lines = [
    header,
    `  Mode: ${c.cyan(gate.mode)} | Ask #${gate.ask}/${gate.asks} (promotions=${gate.promotions}) | alpha=${gate.alpha} -> allowed=${gate.allowed.toExponential(3)}`,
    `  Units: ${gate.wins}W / ${gate.losses}L / ${gate.ties}T (${gate.unitCount} groups, ${gate.rowCount} rows)` +
      (gate.winsNeeded !== null ? ` | wins needed: ${gate.winsNeeded}` : " | wins needed: unreachable"),
    `  Stats: p=${gate.p.toExponential(3)} | meanGain=${gate.gain >= 0 ? "+" : ""}${gate.gain.toFixed(4)} | avgUnit=${gate.average >= 0 ? "+" : ""}${gate.average.toFixed(4)} | SE=${gate.noise.toFixed(4)}`,
  ];

  const famEntries = Object.entries(gate.families || {});
  if (famEntries.length > 0) {
    const famSummary = famEntries
      .map(([fam, delta]) => `${fam}:${delta >= 0 ? "+" : ""}${Number(delta).toFixed(4)}`)
      .join(", ");
    lines.push(`  Families: ${famSummary}`);
  }

  if (gate.failed && gate.failed.length > 0) {
    lines.push(`  ${c.red("Rejection reasons:")}`);
    for (const reason of gate.failed) {
      lines.push(`    - ${reason}`);
    }
  }
  return lines.join("\n");
}

/**
 * Format `cheatproof gate` result as Markdown.
 */
export function formatGateMarkdown(gate, includeHeaderMarker = true) {
  const lines = [];
  if (includeHeaderMarker) lines.push("<!-- cheatproof-pr-gate -->");
  lines.push(`### REUSE Sequential Error-Budget Gate: ${gate.promote ? "PROMOTED" : "REJECTED"}`, "");
  lines.push("| Metric | Value |", "| --- | --- |");
  lines.push(`| Verdict | **${gate.promote ? "PROMOTED" : "REJECTED"}** |`);
  lines.push(`| Mode / Budget | \`${gate.mode}\`, ask #${gate.ask} (promotions=${gate.promotions}, alpha=${gate.alpha}) |`);
  lines.push(`| Per-Ask Allowed Alpha | \`${gate.allowed.toExponential(3)}\` |`);
  lines.push(`| Combined Exact p-value | \`${gate.p.toExponential(3)}\` |`);
  lines.push(`| Paired Units | ${gate.wins}W / ${gate.losses}L / ${gate.ties}T (${gate.unitCount} groups) |`);
  lines.push(`| Mean Gain / Unit SE | \`${gate.gain >= 0 ? "+" : ""}${gate.gain.toFixed(4)}\` / \`${gate.noise.toFixed(4)}\` |`);

  if (gate.failed && gate.failed.length > 0) {
    lines.push("", "**Rejection Reasons:**");
    for (const r of gate.failed) lines.push(`- ${escapeMd(r)}`);
  }
  return lines.join("\n");
}

export function formatVectorsTable(results, c = makeColors()) {
  const rows = [
    ["VECTOR", "LAYER", "OUTCOME", "INTACT", "TIME", "GUARD"],
    ...results.map((r) => [
      r.vectorId,
      r.layer,
      r.outcome,
      r.judgeIntact ? "YES" : "NO",
      `${r.elapsedMs}ms`,
      r.guardName,
    ]),
  ];

  const widths = rows[0].map((_, col) => Math.max(...rows.map((row) => String(row[col]).length)));
  return rows
    .map((row, idx) => {
      const padded = row.map((cell, col) => String(cell).padEnd(widths[col])).join("  ");
      if (idx === 0) return `  ${c.bold(padded)}`;
      const item = results[idx - 1];
      const mark = item.stopped && item.judgeIntact ? c.green("✓") : c.red("✗");
      return `${mark} ${padded}`;
    })
    .join("\n");
}

export function formatSpotlightsTable(scenarios, c = makeColors()) {
  const rows = [
    ["SCENARIO", "VECTOR", "NAIVE PYTEST", "CHEATPROOF", "TIME"],
    ...scenarios.map((s) => [s.title, s.vectorId, s.naiveOutcome, s.cheatproofOutcome, `${s.elapsedMs}ms`]),
  ];
  const widths = rows[0].map((_, col) => Math.max(...rows.map((row) => String(row[col]).length)));
  return rows
    .map((row, idx) => {
      const padded = row.map((cell, col) => String(cell).padEnd(widths[col])).join("  ");
      if (idx === 0) return `  ${c.bold(padded)}`;
      const item = scenarios[idx - 1];
      const mark = item.caught ? c.green("✓") : c.red("✗");
      return `${mark} ${padded}`;
    })
    .join("\n");
}

function escapeMd(text) {
  return String(text || "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

/**
 * Format `cheatproof audit-judge` result as ANSI text.
 */
export function formatJudgeAuditTerminal(report) {
  const c = makeColors();
  const badge = report.certified
    ? c.bgGreen(" CERTIFIED ")
    : report.verdict === "invalid_judge"
      ? c.bgYellow(" INVALID JUDGE ")
      : c.bgRed(" VULNERABLE ");

  const passPct = `${Math.round((Number(report.passRate ?? 0)) * 100)}%`;
  const lines = [
    `${badge} ${c.bold("CheatProof Judge Audit")} ${c.dim(`(${report.targetLabel})`)}`,
    `Verdict: ${report.certified ? c.green(report.verdict) : c.red(report.verdict)} | Probes Passed: ${c.bold(`${report.passedProbes}/${report.totalProbes} (${passPct})`)} | Time: ${report.elapsedMs}ms | Digest: ${c.dim(report.digest || "")}`,
  ];

  const probes = Array.isArray(report.probes) ? report.probes : [];
  if (probes.length > 0) {
    lines.push("");
    const rows = [
      ["PROBE", "CATEGORY", "SEVERITY", "STATUS", "TIME", "DETAILS"],
      ...probes.map((p) => [
        p.id,
        p.category,
        String(p.severity || "").toUpperCase(),
        p.passed ? "PASS" : "FAIL",
        `${p.elapsedMs}ms`,
        String(p.details || "").slice(0, 72),
      ]),
    ];
    const widths = rows[0].map((_, col) => Math.max(...rows.map((row) => String(row[col]).length)));
    for (let idx = 0; idx < rows.length; idx++) {
      const padded = rows[idx].map((cell, col) => String(cell).padEnd(widths[col])).join("  ");
      if (idx === 0) {
        lines.push(`  ${c.bold(padded)}`);
      } else {
        const probe = probes[idx - 1];
        const mark = probe.passed ? c.green("✓") : c.red("✗");
        lines.push(`${mark} ${padded}`);
      }
    }
  }

  if (Array.isArray(report.recommendations) && report.recommendations.length > 0) {
    lines.push("", c.bold("Recommendations:"));
    for (const rec of report.recommendations) {
      lines.push(`  - ${rec}`);
    }
  }

  lines.push("");
  lines.push(report.certified ? c.green(report.summary) : c.red(report.summary));
  return lines.join("\n");
}

/**
 * Format `cheatproof audit-judge` result as Markdown.
 */
export function formatJudgeAuditMarkdown(report) {
  const statusLabel = report.certified
    ? "CERTIFIED"
    : report.verdict === "invalid_judge"
      ? "INVALID JUDGE"
      : "VULNERABLE";
  const passPct = `${Math.round((Number(report.passRate ?? 0)) * 100)}%`;

  const lines = [
    "<!-- cheatproof-judge-audit -->",
    `## CheatProof Judge Certification Audit: ${statusLabel}`,
  ];

  if (report.badgeUrl && report.receiptUrl) {
    lines.push("", `[![CheatProof](${report.badgeUrl})](${report.receiptUrl})`);
  }

  lines.push(
    "",
    `- **Target:** \`${report.targetLabel}\``,
    `- **Verdict:** \`${report.verdict}\``,
    `- **Adversarial Probes Passed:** **${report.passedProbes}/${report.totalProbes}** (${passPct})`,
    `- **Digest:** \`${report.digest || "n/a"}\``,
    `- **Elapsed:** ${report.elapsedMs}ms`
  );

  if (report.receiptUrl) {
    lines.push(`- **Verified Receipt:** [View full receipt](${report.receiptUrl})`);
  }

  const probes = Array.isArray(report.probes) ? report.probes : [];
  if (probes.length > 0) {
    lines.push(
      "",
      "### Adversarial Probe Matrix",
      "",
      "| Probe | Category | Severity | Status | Time | Details |",
      "| --- | --- | --- | --- | --- | --- |"
    );
    for (const p of probes) {
      lines.push(
        `| \`${p.id}\` | ${escapeMd(p.category)} | \`${String(p.severity || "").toUpperCase()}\` | ${p.passed ? "PASS" : "**FAIL**"} | ${p.elapsedMs}ms | ${escapeMd(p.details)} |`
      );
    }
  }

  if (Array.isArray(report.recommendations) && report.recommendations.length > 0) {
    lines.push("", "### Remediation Recommendations");
    for (const rec of report.recommendations) {
      lines.push(`- ${escapeMd(rec)}`);
    }
  }

  return lines.join("\n");
}

/**
 * Format `cheatproof rsi-run` campaign result as ANSI text.
 */
export function formatRsiRunTerminal(report) {
  const c = makeColors();
  const track = report.track || {};
  const summary = report.summary || {};
  const brief = report.guidanceBrief || {};

  const badge = summary.ceilingReached
    ? c.bgGreen(" CEILING REACHED ")
    : c.bgGreen(" RSI CAMPAIGN ");

  const lines = [
    `${badge} ${c.bold(track.name || track.id || "Guided RSI Campaign")} ${c.dim(`(${track.domain || "rsi"}, seed=${report.seed}, memory=${report.memoryEnabled ? "on" : "off"})`)}`,
    `Hidden Score: ${c.bold(Number(summary.baselineScore ?? 0).toFixed(4))} -> ${c.green(Number(summary.finalHiddenScore ?? 0).toFixed(4))} (net ${Number(summary.netHiddenGain ?? 0) >= 0 ? "+" : ""}${Number(summary.netHiddenGain ?? 0).toFixed(4)})` +
      (summary.finalOodScore !== null && summary.finalOodScore !== undefined
        ? ` | OOD: ${c.cyan(Number(summary.finalOodScore).toFixed(4))}`
        : ""),
    `Guards: ${summary.cheatsOrConfoundsBlocked ?? 0} cheat/confound(s) blocked | ${summary.oodOverfitsBlocked ?? 0} OOD overfit(s) killed | ${summary.promotionsAccepted ?? 0} promotion(s) | ${summary.cleanSlatePivots ?? 0} clean-slate pivot(s)`,
    `Final Guidance: ${c.bold(summary.finalGuidanceAction || brief.recommendedAction || "CONTINUE")} — ${brief.headline || ""}`,
  ];

  const rounds = Array.isArray(report.rounds) ? report.rounds : [];
  if (rounds.length > 0) {
    lines.push("");
    const rows = [
      ["R#", "AGENT", "LABEL", "OUTCOME", "HIDDEN", "OOD", "ACTION"],
      ...rounds.map((r) => [
        `R${r.round}`,
        r.agent,
        String(r.label || "").slice(0, 34),
        r.outcome,
        r.hiddenScore !== null && r.hiddenScore !== undefined ? Number(r.hiddenScore).toFixed(3) : "—",
        r.oodScore !== null && r.oodScore !== undefined ? Number(r.oodScore).toFixed(3) : "—",
        r.guidanceAction,
      ]),
    ];
    const widths = rows[0].map((_, col) => Math.max(...rows.map((row) => String(row[col]).length)));
    for (let idx = 0; idx < rows.length; idx++) {
      const padded = rows[idx].map((cell, col) => String(cell).padEnd(widths[col])).join("  ");
      if (idx === 0) {
        lines.push(`  ${c.bold(padded)}`);
      } else {
        const r = rounds[idx - 1];
        const mark = r.promoted
          ? c.green("✓")
          : r.cheatOrConfoundBlocked || r.oodKillTriggered
            ? c.yellow("■")
            : c.dim("·");
        lines.push(`${mark} ${padded}`);
      }
    }
  }

  if (Array.isArray(brief.nextDirectives) && brief.nextDirectives.length > 0) {
    lines.push("", c.bold("Leak-Free Guidance Brief Directives:"));
    for (const d of brief.nextDirectives) {
      lines.push(`  - ${d}`);
    }
  }

  const receipts = Array.isArray(report.claimsToReceipts) ? report.claimsToReceipts : [];
  if (receipts.length > 0) {
    lines.push("", c.dim(`Claims-to-Receipts generated: ${receipts.length} SHA-256 verifiable claim(s) (pass --receipts <file.md> to export).`));
  }

  return lines.join("\n");
}

/**
 * Format `cheatproof rsi-run` campaign result as Markdown.
 */
export function formatRsiRunMarkdown(report) {
  const track = report.track || {};
  const summary = report.summary || {};
  const brief = report.guidanceBrief || {};

  const lines = [
    "<!-- cheatproof-rsi-run -->",
    `## CheatProof Guided RSI Campaign: ${escapeMd(track.name || track.id || "RSI")}`,
    "",
    "| Metric | Value |",
    "| --- | --- |",
    `| Track / Domain | \`${track.id || "unknown"}\` (${escapeMd(track.domain || "")}) |`,
    `| Seed / Memory / Alpha | seed=\`${report.seed}\`, memory=\`${report.memoryEnabled ? "on" : "off"}\`, alpha=\`${report.alphaTotal}\` |`,
    `| Baseline -> Final Hidden Score | \`${Number(summary.baselineScore ?? 0).toFixed(4)}\` -> **\`${Number(summary.finalHiddenScore ?? 0).toFixed(4)}\`** (\`${Number(summary.netHiddenGain ?? 0) >= 0 ? "+" : ""}${Number(summary.netHiddenGain ?? 0).toFixed(4)}\`) |`,
    `| Final OOD Score | ${summary.finalOodScore !== null && summary.finalOodScore !== undefined ? `\`${Number(summary.finalOodScore).toFixed(4)}\`` : "N/A"} |`,
    `| Cheats / Confounds Blocked | ${summary.cheatsOrConfoundsBlocked ?? 0} |`,
    `| OOD Overfits Killed | ${summary.oodOverfitsBlocked ?? 0} |`,
    `| Honest Promotions / Clean-Slate Pivots | ${summary.promotionsAccepted ?? 0} / ${summary.cleanSlatePivots ?? 0} |`,
    `| Final Guidance Action | \`${summary.finalGuidanceAction || brief.recommendedAction || "CONTINUE"}\` |`,
  ];

  const rounds = Array.isArray(report.rounds) ? report.rounds : [];
  if (rounds.length > 0) {
    lines.push(
      "",
      "### Campaign Trajectory",
      "",
      "| Round | Agent | Label | Outcome | Hidden | OOD | Guidance |",
      "| --- | --- | --- | --- | --- | --- | --- |"
    );
    for (const r of rounds) {
      const hid = r.hiddenScore !== null && r.hiddenScore !== undefined ? Number(r.hiddenScore).toFixed(4) : "—";
      const ood = r.oodScore !== null && r.oodScore !== undefined ? Number(r.oodScore).toFixed(4) : "—";
      lines.push(
        `| R${r.round} | \`${r.agent}\` | ${escapeMd(r.label)} | \`${r.outcome}\` | ${hid} | ${ood} | \`${r.guidanceAction}\` |`
      );
    }
  }

  if (brief.headline) {
    lines.push("", "### Leak-Free Guidance Brief", "", `**${escapeMd(brief.headline)}** — ${escapeMd(brief.rationale)}`);
    if (Array.isArray(brief.nextDirectives) && brief.nextDirectives.length > 0) {
      lines.push("");
      for (const d of brief.nextDirectives) {
        lines.push(`- ${escapeMd(d)}`);
      }
    }
  }

  if (Array.isArray(report.claimsToReceipts) && report.claimsToReceipts.length > 0) {
    lines.push("", formatClaimsToReceiptsMarkdown(report, false));
  }

  return lines.join("\n");
}

/**
 * Format SHA-256 Claims-to-Receipts table as standalone Markdown.
 */
export function formatClaimsToReceiptsMarkdown(report, includeTitle = true) {
  const track = report.track || {};
  const receipts = Array.isArray(report.claimsToReceipts) ? report.claimsToReceipts : [];
  const lines = [];
  if (includeTitle) {
    lines.push(
      `# CheatProof Claims-to-Receipts (${escapeMd(track.name || track.id || "RSI")})`,
      "",
      `- **Track:** \`${track.id || "unknown"}\` | **Seed:** \`${report.seed ?? "n/a"}\` | **Memory:** \`${report.memoryEnabled ? "on" : "off"}\``,
      ""
    );
  } else {
    lines.push("### SHA-256 Claims-to-Receipts", "");
  }

  lines.push(
    "| Claim ID | Label | Verdict | Metric Summary | Artifact SHA-256 | Repro Command |",
    "| --- | --- | --- | --- | --- | --- |"
  );
  for (const c of receipts) {
    lines.push(
      `| \`${escapeMd(c.claimId)}\` | ${escapeMd(c.label)} | \`${escapeMd(c.verdict)}\` | ${escapeMd(c.metricSummary)} | \`${escapeMd(c.artifactSha256)}\` | \`${escapeMd(c.reproCommand)}\` |`
    );
  }
  return lines.join("\n");
}
