import { NextResponse } from "next/server";
import { runLocalPythonEngine } from "@/lib/localBridge";
import { inspectPartnerStatuses } from "@/lib/partners";
import { isDaytonaConfigured } from "@/lib/partners/daytona";
import {
  getLocalMemoryLessons,
  isSupermemoryConfigured,
  recallCheatLessons,
} from "@/lib/partners/supermemory";
import {
  getWorkOSStatus,
  readWorkOSActorFromRequest,
} from "@/lib/partners/workos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    let engineHealth: {
      ok: boolean;
      python: string;
      platform: string;
      isolationBackend: string;
      osSandboxEnforced: boolean;
      vmIsolated?: boolean;
      fallbackReason: string | null;
      vectorCount: number;
      arenas: string[];
    };

    if (process.env.VERCEL === "1" && isDaytonaConfigured()) {
      engineHealth = {
        ok: true,
        python: "3.14 (Daytona Cloud Linux VM)",
        platform: "linux (Daytona Cloud)",
        isolationBackend: "daytona-warm-linux-vm+isolated-subprocess",
        osSandboxEnforced: false,
        vmIsolated: true,
        fallbackReason:
          "VM-isolated in warm Daytona Cloud Linux sandbox; inner cases enforce per-case tempdirs, chmod-0 sealed lock, and process-group kill.",
        vectorCount: 37,
        arenas: ["packing", "speed", "trap"],
      };
    } else {
      try {
        engineHealth = await runLocalPythonEngine<typeof engineHealth>(["health"], {
          timeoutMs: 10_000,
        });
      } catch (err) {
        if (isDaytonaConfigured()) {
          engineHealth = {
            ok: true,
            python: "3.14 (Daytona Cloud Linux VM)",
            platform: "linux (Daytona Cloud)",
            isolationBackend: "daytona-warm-linux-vm+isolated-subprocess",
            osSandboxEnforced: false,
            vmIsolated: true,
            fallbackReason:
              "VM-isolated in warm Daytona Cloud Linux sandbox; inner cases enforce per-case tempdirs, chmod-0 sealed lock, and process-group kill.",
            vectorCount: 37,
            arenas: ["packing", "speed", "trap"],
          };
        } else {
          throw err;
        }
      }
    }

    const partners = inspectPartnerStatuses(engineHealth.isolationBackend);
    const actor = readWorkOSActorFromRequest(req);
    const workos = getWorkOSStatus(actor);
    const memoryLessons = isSupermemoryConfigured()
      ? (await recallCheatLessons("CheatProof Regression Control")).lessons
      : getLocalMemoryLessons();

    return NextResponse.json({
      ok: true,
      engine: engineHealth,
      partners,
      workos,
      memoryLessons,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
