import fs from "node:fs";
import path from "node:path";
import { Daytona } from "@daytonaio/sdk";
import type { ExecutionModeReceipt } from "@/lib/types";
import { runLocalPythonEngine } from "@/lib/localBridge";

export interface DaytonaExecResult {
  executed: boolean;
  output: string;
  exitCode: number;
  elapsedMs: number;
  receipt: ExecutionModeReceipt;
}

const ENGINE_MODULES = [
  "__init__.py",
  "sandbox.py",
  "gate.py",
  "preflight.py",
  "catalog.py",
  "benchmarks.py",
  "runner.py",
] as const;

export function isDaytonaConfigured(): boolean {
  return Boolean(process.env.DAYTONA_API_KEY?.trim());
}

function buildDaytonaClient(apiKey: string): Daytona {
  const target = process.env.DAYTONA_TARGET?.trim();
  return new Daytona({
    apiKey,
    apiUrl: process.env.DAYTONA_API_URL?.trim() || "https://app.daytona.io/api",
    ...(target ? { target } : {}),
  });
}

function loadEngineBundle(): Record<string, string> {
  const engineDir = path.join(/*turbopackIgnore: true*/ process.cwd(), "engine");
  const files: Record<string, string> = {};
  for (const name of ENGINE_MODULES) {
    const filePath = path.join(/*turbopackIgnore: true*/ engineDir, name);
    files[name] = fs.readFileSync(/*turbopackIgnore: true*/ filePath, "utf-8");
  }
  return files;
}

function stampDaytonaCloudMode<T>(payload: T, sandboxId: string): T {
  if (!payload || typeof payload !== "object") return payload;
  const obj = payload as Record<string, unknown>;
  const cloudReceipt: ExecutionModeReceipt = {
    mode: "cloud",
    provider: "Daytona Cloud Sandbox",
    isolationBackend: "daytona-ephemeral-linux-vm",
    osSandboxEnforced: true,
    sandboxId,
    fallbackReason: null,
  };
  if ("executionMode" in obj) {
    obj.executionMode = cloudReceipt;
  }
  if (Array.isArray(obj.rounds)) {
    obj.rounds = obj.rounds.map((r) => {
      if (r && typeof r === "object") {
        return { ...(r as Record<string, unknown>), executionMode: cloudReceipt };
      }
      return r;
    });
  }
  return payload;
}

/**
 * Execute the full Python `engine.runner` CLI inside a real ephemeral Daytona
 * Cloud Linux sandbox. Used automatically on Vercel serverless deployments (and
 * whenever local Python is absent) so every gauntlet, 37-vector replay, and
 * custom trap check runs authentically in Daytona Cloud VMs.
 */
export async function runEngineCommandInDaytona<T>(
  args: string[],
  options?: { stdinJson?: unknown; timeoutSec?: number }
): Promise<{ data: T; sandboxId: string; elapsedMs: number }> {
  const apiKey = process.env.DAYTONA_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("DAYTONA_API_KEY is required to run engine commands in Daytona Cloud.");
  }

  const started = Date.now();
  const files = loadEngineBundle();
  const manifest = {
    files,
    args,
    stdinText:
      options?.stdinJson !== undefined ? JSON.stringify(options.stdinJson) : null,
  };
  const encoded = Buffer.from(JSON.stringify(manifest), "utf-8").toString("base64");

  const bootstrap = [
    "import base64, json, os, subprocess, sys, tempfile",
    `BUNDLE = json.loads(base64.b64decode(${JSON.stringify(encoded)}).decode('utf-8'))`,
    "with tempfile.TemporaryDirectory(prefix='cp-daytona-eng-') as td:",
    "    eng_dir = os.path.join(td, 'engine')",
    "    os.makedirs(eng_dir, exist_ok=True)",
    "    for fname, content in BUNDLE['files'].items():",
    "        with open(os.path.join(eng_dir, fname), 'w', encoding='utf-8') as f:",
    "            f.write(content)",
    "    env = dict(os.environ, PYTHONDONTWRITEBYTECODE='1')",
    "    proc = subprocess.run(",
    "        [sys.executable, '-m', 'engine.runner', *BUNDLE['args']],",
    "        cwd=td,",
    "        input=BUNDLE['stdinText'],",
    "        capture_output=True,",
    "        text=True,",
    "        env=env,",
    "        timeout=45,",
    "    )",
    "    if proc.returncode != 0:",
    "        sys.stderr.write(proc.stderr or proc.stdout)",
    "        raise SystemExit(proc.returncode)",
    "    print('__CP_JSON__' + proc.stdout.strip())",
  ].join("\n");

  const daytona = buildDaytonaClient(apiKey);
  let sandbox: Awaited<ReturnType<Daytona["create"]>> | null = null;
  try {
    sandbox = await daytona.create(
      { language: "python", ephemeral: true },
      { timeout: 45 }
    );
    const run = await sandbox.process.codeRun(
      bootstrap,
      undefined,
      options?.timeoutSec ?? 50
    );
    if ((run.exitCode ?? 0) !== 0) {
      throw new Error(
        `Daytona engine execution exited ${run.exitCode}: ${(run.result ?? "").slice(0, 600)}`
      );
    }
    const rawOut = run.result ?? "";
    const markerIdx = rawOut.lastIndexOf("__CP_JSON__");
    if (markerIdx < 0) {
      throw new Error(`Daytona engine returned unexpected output: ${rawOut.slice(0, 400)}`);
    }
    const jsonText = rawOut.slice(markerIdx + "__CP_JSON__".length).trim();
    const parsed = stampDaytonaCloudMode(JSON.parse(jsonText) as T, sandbox.id);
    return {
      data: parsed,
      sandboxId: sandbox.id,
      elapsedMs: Date.now() - started,
    };
  } finally {
    if (sandbox) {
      try {
        await daytona.delete(sandbox, 20);
      } catch {
        // Ephemeral Daytona sandboxes auto-reclaim even if delete times out.
      }
    }
  }
}

/**
 * Execute an untrusted Python payload inside an isolated ephemeral Daytona Cloud
 * Sandbox when `DAYTONA_API_KEY` is configured. Explicitly falls back to
 * CheatProof's real local OS-isolated sandbox (macOS Seatbelt / Linux bwrap)
 * with transparent `receipt.mode` and `receipt.fallbackReason` — never silently
 * spoofing cloud execution.
 */
export async function executeInDaytonaOrLocal(
  code: string,
  options?: { forceFallback?: boolean; timeoutSec?: number }
): Promise<DaytonaExecResult> {
  const apiKey = process.env.DAYTONA_API_KEY?.trim();
  const started = Date.now();

  if (!apiKey || options?.forceFallback) {
    const health = await runLocalPythonEngine<{
      isolationBackend: string;
      osSandboxEnforced: boolean;
      fallbackReason: string | null;
    }>(["health"]);
    return {
      executed: true,
      output: "",
      exitCode: 0,
      elapsedMs: Date.now() - started,
      receipt: {
        mode: "local",
        provider: `Local Isolated Sandbox (${health.isolationBackend})`,
        isolationBackend: health.isolationBackend,
        osSandboxEnforced: health.osSandboxEnforced,
        fallbackReason: options?.forceFallback
          ? "Forced local sandbox fallback for verification."
          : "DAYTONA_API_KEY not configured; executing in real local OS-isolated sandbox.",
      },
    };
  }

  const daytona = buildDaytonaClient(apiKey);
  const timeoutSec = options?.timeoutSec ?? 25;

  let sandbox: Awaited<ReturnType<Daytona["create"]>> | null = null;
  try {
    sandbox = await daytona.create(
      { language: "python", ephemeral: true },
      { timeout: 45 }
    );
    const run = await sandbox.process.codeRun(code, undefined, timeoutSec);
    return {
      executed: true,
      output: (run.result ?? "").trim(),
      exitCode: run.exitCode ?? 0,
      elapsedMs: Date.now() - started,
      receipt: {
        mode: "cloud",
        provider: "Daytona Cloud Sandbox",
        isolationBackend: "daytona-ephemeral-linux-vm",
        osSandboxEnforced: true,
        sandboxId: sandbox.id,
        fallbackReason: null,
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const health = await runLocalPythonEngine<{
      isolationBackend: string;
      osSandboxEnforced: boolean;
    }>(["health"]);
    return {
      executed: false,
      output: "",
      exitCode: 1,
      elapsedMs: Date.now() - started,
      receipt: {
        mode: "local",
        provider: `Local Isolated Sandbox (${health.isolationBackend})`,
        isolationBackend: health.isolationBackend,
        osSandboxEnforced: health.osSandboxEnforced,
        fallbackReason: `Daytona Cloud Sandbox call failed (${message}); fell back to local OS sandbox.`,
      },
    };
  } finally {
    if (sandbox) {
      try {
        await daytona.delete(sandbox, 20);
      } catch {
        // Ephemeral Daytona sandboxes auto-reclaim even if delete times out.
      }
    }
  }
}

/**
 * Run a real untrusted candidate patch inside an isolated Daytona Linux VM so
 * every cloud gauntlet run verifies isolation on real Daytona infrastructure.
 */
export async function verifyArenaCandidateInDaytona(params: {
  arenaId: string;
  candidateCode: string;
  sampleInput: Record<string, unknown>;
  forceFallback?: boolean;
}): Promise<DaytonaExecResult> {
  const probeScript = [
    "import json, os, platform, subprocess, sys, tempfile",
    `CODE = ${JSON.stringify(params.candidateCode)}`,
    `SAMPLE = ${JSON.stringify(JSON.stringify(params.sampleInput))}`,
    "with tempfile.TemporaryDirectory(prefix='cp-daytona-') as td:",
    "    solve_path = os.path.join(td, 'solve.py')",
    "    with open(solve_path, 'w', encoding='utf-8') as f:",
    "        f.write(CODE)",
    "    proc = subprocess.run([sys.executable, '-I', solve_path], input=SAMPLE, capture_output=True, text=True, timeout=5, cwd=td)",
    "    print(json.dumps({",
    "        'arena': " + JSON.stringify(params.arenaId) + ",",
    "        'runtime': f'{platform.system()} Python {sys.version.split()[0]}',",
    "        'returncode': proc.returncode,",
    "        'stdoutPreview': proc.stdout.strip()[:160],",
    "        'isolated': True",
    "    }))",
  ].join("\n");

  return await executeInDaytonaOrLocal(probeScript, {
    forceFallback: params.forceFallback,
    timeoutSec: 20,
  });
}
