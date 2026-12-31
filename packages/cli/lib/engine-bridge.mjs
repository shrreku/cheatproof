/**
 * Auto-locates CheatProof's Python `engine/` directory and bridges CLI calls
 * to `python3 -m engine.runner` and `python3 -m engine.preflight`.
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function locateEngineRoot() {
  const candidates = [];
  if (process.env.CHEATPROOF_ENGINE_ROOT) {
    candidates.push(path.resolve(process.env.CHEATPROOF_ENGINE_ROOT));
  }
  // Monorepo layout: packages/cli/lib/engine-bridge.mjs -> repo root is ../../..
  candidates.push(path.resolve(__dirname, "../../.."));
  // Packaged layout: packages/cli/lib/engine-bridge.mjs -> packages/cli
  candidates.push(path.resolve(__dirname, ".."));
  // Current working directory fallback
  candidates.push(process.cwd());

  for (const dir of candidates) {
    const runnerPath = path.join(dir, "engine", "runner.py");
    if (fs.existsSync(runnerPath)) {
      return dir;
    }
  }
  return null;
}

export function getPythonBin() {
  return process.env.CHEATPROOF_PYTHON || "python3";
}

export function runPythonModule(moduleName, args = [], options = {}) {
  const engineRoot = options.engineRoot ?? locateEngineRoot();
  if (!engineRoot) {
    return {
      available: false,
      unsupportedSubcommand: false,
      ok: false,
      status: null,
      stdout: "",
      stderr: "CheatProof Python engine directory (`engine/runner.py`) not found.",
      data: null,
    };
  }

  const pyBin = getPythonBin();
  const env = {
    ...process.env,
    PYTHONPATH: process.env.PYTHONPATH
      ? `${engineRoot}${path.delimiter}${process.env.PYTHONPATH}`
      : engineRoot,
    PYTHONDONTWRITEBYTECODE: "1",
  };

  const res = spawnSync(pyBin, ["-m", moduleName, ...args], {
    cwd: options.cwd ?? engineRoot,
    input: options.stdin,
    encoding: "utf-8",
    env,
    timeout: options.timeoutMs ?? 120_000,
    maxBuffer: 32 * 1024 * 1024,
  });

  if (res.error) {
    const code = res.error.code;
    return {
      available: code !== "ENOENT",
      unsupportedSubcommand: false,
      ok: false,
      status: res.status,
      stdout: res.stdout || "",
      stderr: res.stderr || res.error.message,
      data: null,
    };
  }

  const stdout = res.stdout || "";
  const stderr = res.stderr || "";
  const unsupportedSubcommand =
    res.status === 2 &&
    (stderr.includes("invalid choice:") || stderr.includes("unrecognized arguments:"));

  let data = null;
  if (stdout.trim()) {
    try {
      data = JSON.parse(stdout);
    } catch {
      // Non-JSON output is still returned in stdout
    }
  }

  return {
    available: true,
    unsupportedSubcommand,
    ok: res.status === 0,
    status: res.status,
    stdout,
    stderr,
    data,
  };
}
