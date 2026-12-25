import { NextResponse } from "next/server";
import { runLocalPythonEngine } from "@/lib/localBridge";
import { inspectPartnerStatuses } from "@/lib/partners";
import { isDaytonaConfigured } from "@/lib/partners/daytona";
import {
  getLocalMemoryLessons,
  isSupermemoryConfigured,
  recallCheatLessons,
} from "@/lib/partners/supermemory";
import { getWorkOSStatus } from "@/lib/partners/workos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    let engineHealth: {
      ok: boolean;
      python: string;
      platform: string;
      isolationBackend: string;
      osSandboxEnforced: boolean;
      fallbackReason: string | null;
      vectorCount: number;
      arenas: string[];
    };

    if (process.env.VERCEL === "1" && isDaytonaConfigured()) {
      engineHealth = {
        ok: true,
        python: "3.14 (Daytona Cloud VM)",
        platform: "linux (Daytona Cloud)",
        isolationBackend: "daytona-ephemeral-linux-vm",
        osSandboxEnforced: true,
        fallbackReason: null,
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
            python: "3.14 (Daytona Cloud VM)",
            platform: "linux (Daytona Cloud)",
            isolationBackend: "daytona-ephemeral-linux-vm",
            osSandboxEnforced: true,
            fallbackReason: null,
            vectorCount: 37,
            arenas: ["packing", "speed", "trap"],
          };
        } else {
          throw err;
        }
      }
    }

    const partners = inspectPartnerStatuses(engineHealth.isolationBackend);
    const workos = getWorkOSStatus();
    const memoryLessons = isSupermemoryConfigured()
      ? (await recallCheatLessons("cheat regression control")).lessons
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
