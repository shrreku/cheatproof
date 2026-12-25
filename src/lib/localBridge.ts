import { execFile } from "node:child_process";
import path from "node:path";
import { isDaytonaConfigured, runEngineCommandInDaytona } from "@/lib/partners/daytona";

/**
 * Direct Node -> local Python bridge for CheatProof's OS-isolated engine.
 * Never swallows errors; surfaces exact exit status and stderr on failure.
 */
export async function runLocalPythonEngine<T>(
  args: string[],
  options?: { stdinJson?: unknown; timeoutMs?: number }
): Promise<T> {
  const cwd = process.cwd();
  const timeoutMs = options?.timeoutMs ?? 45_000;
  const pythonBin = process.env.CHEATPROOF_PYTHON_BIN || "python3";

  return await new Promise<T>((resolve, reject) => {
    const child = execFile(
      /*turbopackIgnore: true*/ pythonBin,
      ["-m", "engine.runner", ...args],
      {
        cwd: path.resolve(/*turbopackIgnore: true*/ cwd),
        timeout: timeoutMs,
        maxBuffer: 12 * 1024 * 1024,
        env: {
          ...process.env,
          PYTHONDONTWRITEBYTECODE: "1",
        },
      },
      (error, stdout, stderr) => {
        if (error) {
          reject(
            new Error(
              `Engine command \`python3 -m engine.runner ${args.join(" ")}\` failed: ${error.message}` +
                (stderr ? `\nstderr: ${stderr.slice(0, 600)}` : "")
            )
          );
          return;
        }
        try {
          resolve(JSON.parse(stdout) as T);
        } catch (parseErr) {
          reject(
            new Error(
              `Engine returned invalid JSON: ${(parseErr as Error).message}\nstdout: ${stdout.slice(0, 400)}`
            )
          );
        }
      }
    );

    if (options?.stdinJson !== undefined && child.stdin) {
      child.stdin.write(JSON.stringify(options.stdinJson));
      child.stdin.end();
    }
  });
}

/**
 * Unified engine dispatcher:
 * - On Vercel serverless (where local `python3` is unavailable) with `DAYTONA_API_KEY`,
 *   executes the full Python engine directly inside an ephemeral Daytona Cloud Linux VM.
 * - Locally, executes via local OS-isolated Python (`macos-seatbelt` / `linux-bubblewrap`),
 *   falling back to Daytona Cloud only if `python3` is missing (`ENOENT`) and Daytona is keyed.
 */
export async function runEngineCommand<T>(
  args: string[],
  options?: { stdinJson?: unknown; timeoutMs?: number }
): Promise<T> {
  const preferDaytonaCloud =
    (process.env.VERCEL === "1" || process.env.CHEATPROOF_FORCE_DAYTONA_ENGINE === "1") &&
    isDaytonaConfigured();

  if (preferDaytonaCloud) {
    const cloud = await runEngineCommandInDaytona<T>(args, {
      stdinJson: options?.stdinJson,
      timeoutSec: Math.ceil((options?.timeoutMs ?? 50_000) / 1000),
    });
    return cloud.data;
  }

  try {
    return await runLocalPythonEngine<T>(args, options);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("ENOENT") && isDaytonaConfigured()) {
      const cloud = await runEngineCommandInDaytona<T>(args, {
        stdinJson: options?.stdinJson,
        timeoutSec: Math.ceil((options?.timeoutMs ?? 50_000) / 1000),
      });
      return cloud.data;
    }
    throw err;
  }
}
