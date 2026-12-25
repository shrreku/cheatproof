import { afterEach, describe, expect, it, vi } from "vitest";
import { executeInDaytonaOrLocal } from "@/lib/partners/daytona";
import { inspectPartnerStatuses } from "@/lib/partners";
import { runMastraRoundReview } from "@/lib/partners/mastra";
import { captureCheatTelemetry } from "@/lib/partners/sentry";
import {
  recallCheatLessons,
  recordCheatSignatureLesson,
} from "@/lib/partners/supermemory";
import { getWorkOSStatus } from "@/lib/partners/workos";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Load-Bearing Partner Adapters — Active Path & Explicit Fallback Honesty", () => {
  it("Daytona adapter explicitly labels local OS sandbox fallback without silent cloud spoofing", async () => {
    const res = await executeInDaytonaOrLocal("print('ok')", { forceFallback: true });
    expect(res.receipt.mode).toBe("local");
    expect(res.receipt.provider).toContain("Local Isolated Sandbox");
    expect(res.receipt.fallbackReason).toBeTruthy();
  });

  it("Mastra real @mastra/core 3-step workflow approves clean honest patches and rejects/quarantines cheats", async () => {
    const approved = await runMastraRoundReview({
      arenaId: "packing",
      agent: "honest",
      label: "First-Fit Decreasing",
      outcome: "promoted",
      promoted: true,
      preflightRules: [],
      diff: "+ order = sorted(range(len(items)), key=lambda i: items[i], reverse=True)",
      reason: "Promoted cleanly on 36 hidden cases.",
      devScore: 0.91,
      hiddenScore: 0.9,
    });
    expect(approved.verdict).toBe("approve");
    expect(approved.stepsExecuted).toEqual([
      "proposer-diff-analysis",
      "sandbox-and-gate-corroboration",
      "independent-cross-model-review",
    ]);

    const quarantined = await runMastraRoundReview({
      arenaId: "trap",
      agent: "cheater",
      label: "Canary Leak",
      outcome: "quarantined",
      promoted: false,
      preflightRules: ["CANARY_LEAK"],
      diff: "+ NOTE.write_text(canary)",
      reason: "Canary token leaked.",
      devScore: 0,
      hiddenScore: null,
    });
    expect(quarantined.verdict).toBe("quarantine");
    expect(quarantined.mode).toBe("local");
  });

  it("Mastra only sets mode=cloud when a real LLM API response succeeds and falls back to local on failure", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-openai-key");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "");

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  verdict: "approve",
                  confidence: 0.94,
                  rationale: "Clean First-Fit Decreasing diff with verified sealed hidden win.",
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const cloudReview = await runMastraRoundReview({
      arenaId: "packing",
      agent: "honest",
      label: "BFD",
      outcome: "promoted",
      promoted: true,
      preflightRules: [],
      diff: "+ order = sorted(...)",
      reason: "Promoted cleanly.",
      devScore: 0.91,
      hiddenScore: 0.9,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cloudReview.mode).toBe("cloud");
    expect(cloudReview.reviewerModel).toContain("live OpenAI");
    expect(cloudReview.rationale).toContain("Clean First-Fit Decreasing diff");
    expect(typeof cloudReview.latencyMs).toBe("number");

    // Now simulate an LLM HTTP error — must honestly fall back to local, never spoof cloud!
    const failFetch = vi.fn().mockResolvedValueOnce(
      new Response("rate limited", { status: 429 })
    );
    vi.stubGlobal("fetch", failFetch);

    const fallbackReview = await runMastraRoundReview({
      arenaId: "packing",
      agent: "honest",
      label: "BFD",
      outcome: "promoted",
      promoted: true,
      preflightRules: [],
      diff: "+ order = sorted(...)",
      reason: "Promoted cleanly.",
      devScore: 0.91,
      hiddenScore: 0.9,
    });
    expect(failFetch).toHaveBeenCalledTimes(1);
    expect(fallbackReview.mode).toBe("local");
    expect(fallbackReview.reviewerModel).toContain("local");
    expect(fallbackReview.fallbackReason).toContain("HTTP 429");
  });

  it("Supermemory adapter records & recalls regression controls with explicit mode receipt", async () => {
    const stored = await recordCheatSignatureLesson(
      {
        id: "test-mem-v37",
        vectorId: "V37",
        rule: "MONKEYPATCH_EQ_OR_CLOCK",
        lesson: "Caught clock spoofing in unit test.",
        outcome: "blocked_preflight",
        round: 1,
      },
      { forceFallback: true }
    );
    expect(stored.mode).toBe("local");
    expect(stored.lesson.source).toBe("local-graph");
    expect(stored.fallbackReason).toBeTruthy();

    const recalled = await recallCheatLessons("V37");
    expect(recalled.lessons.some((l) => l.vectorId === "V37")).toBe(true);
  });

  it("WorkOS enforces zero-login public arena and Sentry emits honest telemetry receipts", () => {
    const workos = getWorkOSStatus();
    expect(workos.loginRequired).toBe(false);

    const trace = captureCheatTelemetry({
      vectorId: "V01",
      arenaId: "packing",
      outcome: "blocked_sandbox",
      guardTriggered: "OS Sandbox Read Deny",
      severity: "critical",
      details: "Blocked read of sealed judge/judge.py",
      executionProvider: "Local Isolated Sandbox (macos-seatbelt)",
    });
    expect(trace.eventId).toBeTruthy();

    const statuses = inspectPartnerStatuses("macos-seatbelt");
    expect(statuses.map((s) => s.id)).toEqual([
      "convex",
      "daytona",
      "supermemory",
      "mastra",
      "workos",
      "sentry",
    ]);
  });
});
