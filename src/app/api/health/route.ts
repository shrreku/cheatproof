import { NextResponse } from "next/server";
import { runEngineCommand } from "@/lib/localBridge";
import { inspectPartnerStatuses } from "@/lib/partners";
import { getLocalMemoryLessons, isSupermemoryConfigured, recallCheatLessons } from "@/lib/partners/supermemory";
import { getWorkOSStatus } from "@/lib/partners/workos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const engineHealth = await runEngineCommand<{
      ok: boolean;
      python: string;
      platform: string;
      isolationBackend: string;
      osSandboxEnforced: boolean;
      fallbackReason: string | null;
      vectorCount: number;
      arenas: string[];
    }>(["health"], { timeoutMs: 10_000 });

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
