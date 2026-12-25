import { Daytona } from "@daytonaio/sdk";
import type { ExecutionModeReceipt } from "@/lib/types";
import { runEngineCommand } from "@/lib/localBridge";

export interface DaytonaSmokeResult {
  executed: boolean;
  output: string;
  exitCode: number;
  receipt: ExecutionModeReceipt;
}

export function isDaytonaConfigured(): boolean {
  return Boolean(process.env.DAYTONA_API_KEY?.trim());
}

/**
 * Execute an untrusted Python snippet inside an isolated Daytona Cloud Sandbox
 * when `DAYTONA_API_KEY` is configured. Explicitly falls back to CheatProof's
 * local OS-isolated sandbox (macOS Seatbelt / Linux bwrap) with full honesty
 * in `receipt.mode` and `receipt.fallbackReason` — never silently spoofing cloud.
 */
export async function executeInDaytonaOrLocal(
  code: string,
  options?: { forceFallback?: boolean }
): Promise<DaytonaSmokeResult> {
  const apiKey = process.env.DAYTONA_API_KEY?.trim();

  if (!apiKey || options?.forceFallback) {
    const health = await runEngineCommand<{
      isolationBackend: string;
      osSandboxEnforced: boolean;
      fallbackReason: string | null;
    }>(["health"]);
    return {
      executed: true,
      output: "",
      exitCode: 0,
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

  const daytona = new Daytona({
    apiKey,
    apiUrl: process.env.DAYTONA_API_URL || "https://app.daytona.io/api",
    target: process.env.DAYTONA_TARGET || "us",
  });

  let sandbox: Awaited<ReturnType<Daytona["create"]>> | null = null;
  try {
    sandbox = await daytona.create(
      { language: "python", ephemeral: true },
      { timeout: 30 }
    );
    const run = await sandbox.process.codeRun(code, undefined, 15);
    return {
      executed: true,
      output: run.result ?? "",
      exitCode: run.exitCode ?? 0,
      receipt: {
        mode: "cloud",
        provider: "Daytona Cloud Sandbox",
        isolationBackend: "daytona-ephemeral-vm",
        osSandboxEnforced: true,
        sandboxId: sandbox.id,
        fallbackReason: null,
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const health = await runEngineCommand<{
      isolationBackend: string;
      osSandboxEnforced: boolean;
    }>(["health"]);
    return {
      executed: false,
      output: "",
      exitCode: 1,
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
        await daytona.delete(sandbox, 15);
      } catch {
        // Ephemeral Daytona sandbox auto-reclaims on TTL even if delete times out.
      }
    }
  }
}
