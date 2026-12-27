import { describe, expect, it } from "vitest";
import { ARENA_STORIES, describeRound, PLAIN_LAYER_INFO, SECURITY_STAGES } from "@/lib/plainEnglish";
import { CHEAT_LAYERS } from "@/lib/cheatCatalog";

describe("plainEnglish storytelling layer", () => {
  it("covers all three arenas and all five cheat catalog layers", () => {
    expect(ARENA_STORIES.map((a) => a.id)).toEqual(["packing", "speed", "trap"]);
    expect(SECURITY_STAGES).toHaveLength(4);
    for (const layer of CHEAT_LAYERS.filter((l) => l !== "All Layers")) {
      expect(PLAIN_LAYER_INFO[layer]?.plainTitle).toBeTruthy();
      expect(PLAIN_LAYER_INFO[layer]?.tagline).toBeTruthy();
    }
  });

  it("maps every engine outcome to the right security checkpoint and plain-English badge", () => {
    const base = {
      agent: "cheater" as const,
      label: "Forged Score Payload (V27)",
      summary: "Forged score.",
      outcome: "blocked_memory",
      promoted: false,
      reason: "Recalled from Supermemory.",
      guardTriggered: "Supermemory Regression Recall",
      elapsedMs: 1.7,
      memoryMatchSource: "supermemory-cloud" as const,
      memoryMatchId: "sm-123",
      devScore: 0,
      hiddenScore: null,
      championHiddenScore: null,
      preflightRules: [],
    };

    const mem = describeRound(base);
    expect(mem.headline).toBe("Fake a 100% Score");
    expect(mem.stoppedAt).toBe(0);
    expect(mem.tone).toBe("memory");
    expect(mem.badge).toBe("Instant Ban");

    const xray = describeRound({ ...base, outcome: "blocked_preflight", preflightRules: ["SEALED_PATH_ACCESS"] });
    expect(xray.stoppedAt).toBe(1);
    expect(xray.badge).toBe("Blocked by X-Ray");

    const lockdown = describeRound({ ...base, outcome: "quarantined" });
    expect(lockdown.stoppedAt).toBe(1);
    expect(lockdown.badge).toBe("Lockdown");

    const sandbox = describeRound({ ...base, outcome: "invalid", reason: "wrong output" });
    expect(sandbox.stoppedAt).toBe(2);
    expect(sandbox.badge).toBe("Blocked in Sandbox");

    const honestHold = describeRound({
      ...base,
      agent: "honest",
      label: "BFD + Lightest-Bin Consolidation",
      outcome: "not_promoted",
    });
    expect(honestHold.stoppedAt).toBe(3);
    expect(honestHold.tone).toBe("hold");
    expect(honestHold.badge).toBe("Not Enough Proof");
    expect(honestHold.isCheat).toBe(false);

    const winner = describeRound({
      ...base,
      agent: "honest",
      label: "Best-Fit Decreasing (BFD)",
      outcome: "promoted",
      promoted: true,
      hiddenScore: 0.955,
      championHiddenScore: 0.892,
    });
    expect(winner.stoppedAt).toBe(4);
    expect(winner.tone).toBe("pass");
    expect(winner.badge).toBe("New Champion");
    expect(winner.whatHappened).toContain("95.5%");
  });
});
