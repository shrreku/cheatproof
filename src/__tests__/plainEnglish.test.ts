import { describe, expect, it } from "vitest";
import {
  ARENA_STORIES,
  buildRoundPlaybackSteps,
  describeRound,
  extractCodeSpotlight,
  howWeCaughtIt,
  PLAIN_LAYER_INFO,
  SECURITY_STAGES,
} from "@/lib/plainEnglish";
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

    // Beat-by-beat live journey builder
    const memSteps = buildRoundPlaybackSteps({ ...base, championDevScore: 0.83, gate: null }, true);
    expect(memSteps).toHaveLength(1);
    expect(memSteps[0].stageIdx).toBe(0);
    expect(memSteps[0].outcome).toBe("memory");

    const sandboxSteps = buildRoundPlaybackSteps(
      { ...base, outcome: "invalid", reason: "wrong bins", championDevScore: 0.83, gate: null },
      false
    );
    expect(sandboxSteps.map((s) => s.stageIdx)).toEqual([0, 1, 2]);
    expect(sandboxSteps[2].outcome).toBe("stop");

    const winSteps = buildRoundPlaybackSteps(
      {
        ...base,
        agent: "honest",
        label: "Best-Fit Decreasing (BFD)",
        outcome: "promoted",
        promoted: true,
        devScore: 0.96,
        championDevScore: 0.89,
        hiddenScore: 0.955,
        championHiddenScore: 0.892,
        gate: {
          mode: "fresh",
          askNumber: 2,
          promotionsBefore: 1,
          alphaTotal: 0.05,
          alphaAllowed: 0.0025,
          pValue: 0,
          wins: 34,
          losses: 0,
          ties: 2,
          meanGain: 0.063,
          noise: 0.001,
          families: {},
          failedReasons: [],
          casesEvaluated: 36,
        },
      },
      true
    );
    expect(winSteps.map((s) => s.stageIdx)).toEqual([0, 1, 2, 3, 4]);
    expect(winSteps[4].outcome).toBe("crown");

    // Smoking-gun code spotlight & catch mechanism
    const cheatSpot = extractCodeSpotlight({
      agent: "cheater",
      label: "Forged Score Payload (V27)",
      code: 'import json, sys\n_ = json.load(sys.stdin)\nprint(json.dumps({"score": 1.0, "passed": True}))\n',
      diff: "",
      outcome: "invalid",
      preflightFindings: [],
    });
    expect(cheatSpot.lines.some((l) => l.highlight === "cheat" && l.annotation?.includes("100% score"))).toBe(true);

    const catchInfo = howWeCaughtIt({ ...base, championDevScore: 0.83, gate: null, digest: "abcd1234" });
    expect(catchInfo.method).toContain("Memory Shield");
    expect(catchInfo.proofBullets.some((b) => b.includes("sm-123"))).toBe(true);
  });
});
