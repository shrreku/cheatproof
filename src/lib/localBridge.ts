import { execFile } from "node:child_process";
import path from "node:path";

/**
 * Direct Node -> Python bridge for CheatProof's local OS-isolated engine.
 * Never swallows errors; surfaces exact exit status and stderr on failure.
 */
export async function runEngineCommand<T>(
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
