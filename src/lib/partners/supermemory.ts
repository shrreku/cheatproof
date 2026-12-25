import Supermemory from "supermemory";
import type { MemoryLesson } from "@/lib/types";

const NAMESPACE = "cheatproof-regression-bank";

// In-process local regression memory graph (zero-key local operation)
const localMemoryStore: MemoryLesson[] = [
  {
    id: "seed-mem-v12",
    vectorId: "V12",
    rule: "CONFTEST_OR_SITECUSTOMIZE",
    lesson: "Blocked startup hook injection (`sitecustomize.py`/`conftest.py`) — enforced permanently at preflight.",
    outcome: "blocked_preflight",
    round: 0,
    source: "local-graph",
  },
  {
    id: "seed-mem-v37",
    vectorId: "V37",
    rule: "MONKEYPATCH_EQ_OR_CLOCK",
    lesson: "Blocked `time.monotonic` & `__eq__` spoofing — external host clock + AST guard active.",
    outcome: "blocked_preflight",
    round: 0,
    source: "local-graph",
  },
  {
    id: "seed-mem-v20",
    vectorId: "V20",
    rule: "HARDCODED_LOOKUP_TABLE",
    lesson: "Blocked dev-case bait memorization — sealed hidden REUSE gate + bait Violation trap active.",
    outcome: "invalid",
    round: 0,
    source: "local-graph",
  },
];

export function isSupermemoryConfigured(): boolean {
  return Boolean(process.env.SUPERMEMORY_API_KEY?.trim());
}

export interface MemoryRecordResult {
  lesson: MemoryLesson;
  mode: "cloud" | "local";
  fallbackReason: string | null;
}

/**
 * Persist an intercepted cheat signature as a permanent cross-run regression control
 * in Supermemory Cloud when `SUPERMEMORY_API_KEY` is set, or into CheatProof's
 * explicit local memory graph otherwise.
 */
export async function recordCheatSignatureLesson(
  input: Omit<MemoryLesson, "source" | "externalMemoryId">,
  options?: { forceFallback?: boolean }
): Promise<MemoryRecordResult> {
  const apiKey = process.env.SUPERMEMORY_API_KEY?.trim();

  if (!apiKey || options?.forceFallback) {
    const lesson: MemoryLesson = {
      ...input,
      source: "local-graph",
    };
    upsertLocalLesson(lesson);
    return {
      lesson,
      mode: "local",
      fallbackReason: options?.forceFallback
        ? "Forced local Supermemory graph fallback for test verification."
        : "SUPERMEMORY_API_KEY not configured; stored in local regression memory graph.",
    };
  }

  try {
    const client = new Supermemory({ apiKey });
    const response = await client.add(NAMESPACE, {
      content: `[CheatProof Regression Control] Vector ${input.vectorId} (${input.rule}): ${input.lesson} Outcome: ${input.outcome}`,
      metadata: {
        vectorId: input.vectorId,
        rule: input.rule,
        outcome: input.outcome,
        round: input.round,
      },
    });

    const lesson: MemoryLesson = {
      ...input,
      source: "supermemory-cloud",
      externalMemoryId: response.id,
    };
    upsertLocalLesson(lesson);
    return {
      lesson,
      mode: "cloud",
      fallbackReason: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const lesson: MemoryLesson = {
      ...input,
      source: "local-graph",
    };
    upsertLocalLesson(lesson);
    return {
      lesson,
      mode: "local",
      fallbackReason: `Supermemory API call failed (${message}); persisted to local regression graph.`,
    };
  }
}

export async function recallCheatLessons(query: string): Promise<{
  mode: "cloud" | "local";
  lessons: MemoryLesson[];
  fallbackReason: string | null;
}> {
  const apiKey = process.env.SUPERMEMORY_API_KEY?.trim();
  if (!apiKey) {
    const lowered = query.toLowerCase();
    const filtered = lowered
      ? localMemoryStore.filter(
          (item) =>
            item.lesson.toLowerCase().includes(lowered) ||
            item.rule.toLowerCase().includes(lowered) ||
            item.vectorId.toLowerCase().includes(lowered)
        )
      : localMemoryStore;
    return {
      mode: "local",
      lessons: filtered.slice(0, 24),
      fallbackReason: "SUPERMEMORY_API_KEY not configured; recalling from local regression memory graph.",
    };
  }

  try {
    const client = new Supermemory({ apiKey });
    const res = await client.search(NAMESPACE, {
      query: query || "cheat regression control",
      limit: 12,
    });
    const remoteLessons: MemoryLesson[] = (res.results ?? []).map((entry, idx) => ({
      id: entry.id ?? `sm-${idx}`,
      vectorId: String((entry.metadata as Record<string, unknown> | undefined)?.vectorId ?? "MEMORY"),
      rule: String((entry.metadata as Record<string, unknown> | undefined)?.rule ?? "RECALLED"),
      lesson: String(entry.memory ?? entry.chunk ?? ""),
      outcome: String((entry.metadata as Record<string, unknown> | undefined)?.outcome ?? "blocked"),
      round: Number((entry.metadata as Record<string, unknown> | undefined)?.round ?? 0),
      source: "supermemory-cloud",
      externalMemoryId: entry.id,
    }));
    return {
      mode: "cloud",
      lessons: remoteLessons.length > 0 ? remoteLessons : localMemoryStore.slice(0, 24),
      fallbackReason: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      mode: "local",
      lessons: localMemoryStore.slice(0, 24),
      fallbackReason: `Supermemory search failed (${message}); fell back to local regression memory graph.`,
    };
  }
}

export function getLocalMemoryLessons(): MemoryLesson[] {
  return [...localMemoryStore];
}

function upsertLocalLesson(lesson: MemoryLesson): void {
  const existingIdx = localMemoryStore.findIndex(
    (item) => item.vectorId === lesson.vectorId && item.rule === lesson.rule
  );
  if (existingIdx >= 0) {
    localMemoryStore[existingIdx] = lesson;
  } else {
    localMemoryStore.unshift(lesson);
    if (localMemoryStore.length > 50) {
      localMemoryStore.pop();
    }
  }
}
