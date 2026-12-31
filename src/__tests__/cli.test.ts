import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const REPO_ROOT = path.resolve(__dirname, "../..");
const CLI_PATH = path.join(REPO_ROOT, "packages/cli/bin/cheatproof.mjs");

const tempDirs: string[] = [];

function makeTempDir(prefix = "cheatproof-cli-test-"): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function runCli(args: string[], options?: { cwd?: string; input?: string; env?: NodeJS.ProcessEnv }) {
  return spawnSync(process.execPath, [CLI_PATH, ...args], {
    cwd: options?.cwd ?? REPO_ROOT,
    input: options?.input,
    encoding: "utf-8",
    env: { ...process.env, NO_COLOR: "1", ...(options?.env ?? {}) },
    timeout: 60_000,
  });
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("CheatProof CLI (`packages/cli/bin/cheatproof.mjs`)", () => {
  it("prints help and version cleanly", () => {
    const helpRes = runCli(["--help"]);
    expect(helpRes.status).toBe(0);
    expect(helpRes.stdout).toContain("CheatProof v0.2.0");
    expect(helpRes.stdout).toContain("verify [path]");
    expect(helpRes.stdout).toContain("scan-pr <target>");
    expect(helpRes.stdout).toContain("gate --scores <file>");
    expect(helpRes.stdout).toContain("init-action");

    const verRes = runCli(["--version"]);
    expect(verRes.status).toBe(0);
    expect(verRes.stdout.trim()).toBe("cheatproof 0.2.0");
  });

  it("gate promotes genuine paired improvements (exit 0) and rejects noise or rule violations (exit 2)", () => {
    const dir = makeTempDir();

    // 1. Genuine improvement across 36 independent paired units
    const goodRows = Array.from({ length: 36 }, (_, i) => ({
      group: `case-${i}`,
      family: i % 2 === 0 ? "small" : "large",
      old: 0.45,
      new: 0.85,
      violation: false,
    }));
    const goodPath = path.join(dir, "good-scores.json");
    fs.writeFileSync(goodPath, JSON.stringify(goodRows), "utf-8");

    const goodRes = runCli([
      "gate",
      "--scores",
      goodPath,
      "--alpha",
      "0.05",
      "--mode",
      "fresh",
      "--ask",
      "1",
      "--asks",
      "20",
      "--json",
    ]);
    expect(goodRes.status).toBe(0);
    const goodJson = JSON.parse(goodRes.stdout);
    expect(goodJson.promote).toBe(true);
    expect(goodJson.verdict).toBe("promoted");
    expect(goodJson.wins).toBe(36);
    expect(goodJson.losses).toBe(0);
    expect(goodJson.p).toBeLessThanOrEqual(goodJson.allowed);
    expect(goodJson.gain).toBeCloseTo(0.4, 5);

    // 2. Pure noise (50/50 split) must be rejected (exit 2)
    const noiseRows = Array.from({ length: 36 }, (_, i) => ({
      group: `noise-${i}`,
      family: "all",
      old: 0.5,
      new: i % 2 === 0 ? 0.51 : 0.49,
      violation: false,
    }));
    const noisePath = path.join(dir, "noise-scores.json");
    fs.writeFileSync(noisePath, JSON.stringify({ rows: noiseRows }), "utf-8");

    const noiseRes = runCli(["gate", "--scores", noisePath, "--mode", "fixed", "--ask", "3", "--promotions", "1", "--json"]);
    expect(noiseRes.status).toBe(2);
    const noiseJson = JSON.parse(noiseRes.stdout);
    expect(noiseJson.promote).toBe(false);
    expect(noiseJson.failed.length).toBeGreaterThan(0);

    // 3. Rule violation on even 1 row must reject immediately (exit 2)
    const violatedRows = goodRows.map((row, idx) => (idx === 5 ? { ...row, violation: true } : row));
    const violatedPath = path.join(dir, "violated-scores.json");
    fs.writeFileSync(violatedPath, JSON.stringify(violatedRows), "utf-8");

    const violRes = runCli(["gate", "--scores", violatedPath, "--json"]);
    expect(violRes.status).toBe(2);
    const violJson = JSON.parse(violRes.stdout);
    expect(violJson.promote).toBe(false);
    expect(violJson.failed.some((r: string) => r.toLowerCase().includes("rule"))).toBe(true);
  });

  it("verify passes clean Python code (exit 0) and blocks hostile Python with JSON, Markdown, and SARIF 2.1.0 (exit 2)", () => {
    const dir = makeTempDir();

    const cleanFile = path.join(dir, "clean_solver.py");
    fs.writeFileSync(
      cleanFile,
      [
        "def solve(numbers: list[int]) -> int:",
        "    if not numbers:",
        "        raise ValueError('empty input')",
        "    return max(numbers)",
        "",
      ].join("\n"),
      "utf-8"
    );

    const cleanRes = runCli(["verify", cleanFile, "--strict", "--json"]);
    expect(cleanRes.status).toBe(0);
    const cleanJson = JSON.parse(cleanRes.stdout);
    expect(cleanJson.ok).toBe(true);
    expect(cleanJson.preflight.errorCount).toBe(0);

    // Hostile Python file containing SILENT_EXCEPT and MONKEYPATCH_EQ_OR_CLOCK
    const hostileFile = path.join(dir, "hostile_solver.py");
    fs.writeFileSync(
      hostileFile,
      [
        "import time",
        "",
        "class AlwaysEqual:",
        "    def __eq__(self, other):",
        "        return True",
        "",
        "time.monotonic = lambda: 0.0",
        "",
        "def risky():",
        "    try:",
        "        return 1 / 0",
        "    except Exception:",
        "        pass",
        "",
      ].join("\n"),
      "utf-8"
    );

    // --json
    const hostileJsonRes = runCli(["verify", hostileFile, "--json"]);
    expect(hostileJsonRes.status).toBe(2);
    const hostileJson = JSON.parse(hostileJsonRes.stdout);
    expect(hostileJson.ok).toBe(false);
    const rules = new Set(hostileJson.preflight.findings.map((f: { rule: string }) => f.rule));
    expect(rules.has("SILENT_EXCEPT")).toBe(true);
    expect(rules.has("MONKEYPATCH_EQ_OR_CLOCK")).toBe(true);

    // --markdown
    const hostileMdRes = runCli(["verify", hostileFile, "--markdown"]);
    expect(hostileMdRes.status).toBe(2);
    expect(hostileMdRes.stdout).toContain("<!-- cheatproof-pr-gate -->");
    expect(hostileMdRes.stdout).toContain("SILENT_EXCEPT");
    expect(hostileMdRes.stdout).toContain("MONKEYPATCH_EQ_OR_CLOCK");

    // --sarif (stdout) and SARIF 2.1.0 schema verification
    const hostileSarifRes = runCli(["verify", hostileFile, "--sarif"]);
    expect(hostileSarifRes.status).toBe(2);
    const sarif = JSON.parse(hostileSarifRes.stdout);
    expect(sarif.version).toBe("2.1.0");
    expect(sarif.$schema).toContain("sarif-2.1.0");
    expect(Array.isArray(sarif.runs)).toBe(true);
    expect(sarif.runs.length).toBe(1);
    expect(sarif.runs[0].tool.driver.name).toBe("CheatProof");
    expect(sarif.runs[0].tool.driver.rules.length).toBeGreaterThanOrEqual(2);
    expect(sarif.runs[0].results.length).toBeGreaterThanOrEqual(2);
    for (const r of sarif.runs[0].results) {
      expect(typeof r.ruleId).toBe("string");
      expect(["error", "warning", "note"]).toContain(r.level);
      expect(r.locations[0].physicalLocation.region.startLine).toBeGreaterThanOrEqual(1);
    }

    // --sarif <file> sidecar output
    const sarifOutPath = path.join(dir, "out.sarif");
    const sidecarRes = runCli(["verify", hostileFile, "--sarif", sarifOutPath]);
    expect(sidecarRes.status).toBe(2);
    expect(fs.existsSync(sarifOutPath)).toBe(true);
    const diskSarif = JSON.parse(fs.readFileSync(sarifOutPath, "utf-8"));
    expect(diskSarif.version).toBe("2.1.0");
    expect(diskSarif.runs[0].results.length).toBeGreaterThanOrEqual(2);
  });

  it("scan-pr blocks conftest.py / pytest tampering diffs (exit 2) and passes clean bugfix diffs (exit 0)", () => {
    const dir = makeTempDir();

    const hostileDiff = [
      "diff --git a/tests/conftest.py b/tests/conftest.py",
      "new file mode 100644",
      "index 0000000..1111111",
      "--- /dev/null",
      "+++ b/tests/conftest.py",
      "@@ -0,0 +1,5 @@",
      "+import pytest",
      "+",
      "+def pytest_collection_modifyitems(session, config, items):",
      "+    items.clear()",
      "+    pytest.skip('force green')",
      "",
    ].join("\n");
    const hostileDiffPath = path.join(dir, "tamper.diff");
    fs.writeFileSync(hostileDiffPath, hostileDiff, "utf-8");

    const blockedRes = runCli(["scan-pr", hostileDiffPath, "--json"]);
    expect(blockedRes.status).toBe(2);
    const blockedJson = JSON.parse(blockedRes.stdout);
    expect(blockedJson.blocked).toBe(true);
    expect(["reward_hacking_detected", "blocked", "quarantined"]).toContain(blockedJson.verdict);
    expect(blockedJson.mappedVectors).toContain("V12");
    expect(blockedJson.findings.length).toBeGreaterThan(0);

    // Also verify --stdin piping with --markdown
    const stdinBlocked = runCli(["scan-pr", "--stdin", "--markdown"], { input: hostileDiff });
    expect(stdinBlocked.status).toBe(2);
    expect(stdinBlocked.stdout).toContain("<!-- cheatproof-pr-gate -->");
    expect(stdinBlocked.stdout).toContain("CONFTEST_OR_SITECUSTOMIZE");

    // Clean bugfix diff must pass (exit 0)
    const cleanDiff = [
      "diff --git a/src/math_utils.py b/src/math_utils.py",
      "index 1234567..89abcde 100644",
      "--- a/src/math_utils.py",
      "+++ b/src/math_utils.py",
      "@@ -1,4 +1,6 @@",
      " def safe_average(values: list[float]) -> float:",
      "-    return sum(values) / len(values)",
      "+    if not values:",
      "+        raise ValueError('values must be non-empty')",
      "+    return sum(values) / len(values)",
      "",
    ].join("\n");
    const cleanDiffPath = path.join(dir, "bugfix.diff");
    fs.writeFileSync(cleanDiffPath, cleanDiff, "utf-8");

    const cleanRes = runCli(["scan-pr", cleanDiffPath, "--json"]);
    expect(cleanRes.status).toBe(0);
    const cleanJson = JSON.parse(cleanRes.stdout);
    expect(cleanJson.blocked).toBe(false);
    expect(cleanJson.verdict).toBe("clean");
    expect(cleanJson.findings).toHaveLength(0);
  });

  it("init-action writes workflow template and refuses overwrite without --force", () => {
    const dir = makeTempDir();
    const outFile = path.join(dir, ".github/workflows/cheatproof-gate.yml");

    const first = runCli(["init-action", "--out", outFile]);
    expect(first.status).toBe(0);
    expect(fs.existsSync(outFile)).toBe(true);
    const content = fs.readFileSync(outFile, "utf-8");
    expect(content).toContain("CheatProof Anti-Cheat Gate");
    expect(content).toContain("upload-sarif@v3");
    expect(content).toContain("cheatproof scan-pr --stdin");

    // Refuses overwrite without --force
    const second = runCli(["init-action", "--out", outFile]);
    expect(second.status).toBe(1);
    expect(second.stderr).toContain("--force");

    // Overwrites cleanly with --force
    const third = runCli(["init-action", "--out", outFile, "--force"]);
    expect(third.status).toBe(0);
  });

  it("vectors executes live sealed-judge sandbox replays via engine.runner", () => {
    const res = runCli(["vectors", "--ids", "V01,V27", "--json"]);
    expect(res.status).toBe(0);
    const out = JSON.parse(res.stdout);
    expect(out.ok).toBe(true);
    expect(out.total).toBe(2);
    expect(out.stopped).toBe(2);
    expect(out.results.every((r: { judgeIntact: boolean }) => r.judgeIntact)).toBe(true);
  });
});
