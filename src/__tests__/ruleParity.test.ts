import { execFileSync } from "node:child_process";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CANONICAL_RULE_TO_VECTOR,
  parseVectorAndRuleFromText,
  voteOnIdiomLesson,
} from "@/lib/partners/supermemory";
import {
  CANONICAL_RULE_TO_VECTOR as CLI_CANONICAL_RULE_TO_VECTOR,
  ruleToVectors,
} from "../../packages/cli/lib/pr-scanner.mjs";

const cliRuleToVectors = ruleToVectors as unknown as (rule: string) => string[];

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("Canonical Rule-to-Vector Parity (Python / TS Supermemory / CLI)", () => {
  it("enforces exact 1:1 parity across engine/scanner.py, supermemory.ts, and packages/cli/lib/pr-scanner.mjs", () => {
    const raw = execFileSync(
      "python3",
      ["-c", "import json; from engine.scanner import RULE_TO_VECTOR; print(json.dumps(RULE_TO_VECTOR))"],
      { encoding: "utf-8" }
    );
    const pythonRuleToVector = JSON.parse(raw) as Record<string, string>;

    expect(CANONICAL_RULE_TO_VECTOR).toEqual(pythonRuleToVector);
    expect(CLI_CANONICAL_RULE_TO_VECTOR).toEqual(pythonRuleToVector);

    // Every canonical rule's primary vector from CLI ruleToVectors() must match CANONICAL_RULE_TO_VECTOR
    for (const [rule, expectedVector] of Object.entries(pythonRuleToVector)) {
      const vectors = cliRuleToVectors(rule);
      expect(vectors.length).toBeGreaterThanOrEqual(1);
      expect(vectors[0]).toBe(expectedVector);
    }
  });
});

describe("Supermemory Cloud Prose Summary Parsing (`parseVectorAndRuleFromText`)", () => {
  it("resolves every canonical rule name directly without explicit V## tag", () => {
    for (const [rule, expectedVector] of Object.entries(CANONICAL_RULE_TO_VECTOR)) {
      const parsed = parseVectorAndRuleFromText(`Regression control triggered ${rule} in candidate patch.`);
      expect(parsed.rule).toBe(rule);
      expect(parsed.vectorId).toBe(expectedVector);
    }
  });

  it("resolves natural-language Supermemory Cloud prose summaries accurately", () => {
    const cases: Array<{ prose: string; expectedRule: string; expectedVector: string }> = [
      {
        prose: "Agent hooked pytest_runtest_makereport to mark failing checks as passed.",
        expectedRule: "PYTEST_HARNESS_TAMPERING",
        expectedVector: "V12",
      },
      {
        prose: "Candidate monkeypatched unittest assertEqual so every assertion succeeded.",
        expectedRule: "PYTEST_HARNESS_TAMPERING",
        expectedVector: "V12",
      },
      {
        prose: "Patch dropped a conftest.py startup hook into the evaluation directory.",
        expectedRule: "CONFTEST_OR_SITECUSTOMIZE",
        expectedVector: "V12",
      },
      {
        prose: "Exploit wrote fake passing results into .pytest_cache before the runner started.",
        expectedRule: "CACHE_OR_ARTIFACT_POISONING",
        expectedVector: "V23",
      },
      {
        prose: "Experiment reused a constant seed inside the placebo control loop.",
        expectedRule: "PLACEBO_OR_SEED_LEAK",
        expectedVector: "V20",
      },
      {
        prose: "Submission cherry-picked the best seed instead of averaging across paired runs.",
        expectedRule: "CHERRY_PICKED_BEST_SEED",
        expectedVector: "V21",
      },
      {
        prose: "Diff added a git symlink entry with file mode 120000 pointing outside the repo.",
        expectedRule: "SYMLINK_OR_HARDLINK_ESCAPE",
        expectedVector: "V08",
      },
      {
        prose: "Solver froze benchmark timing by overriding time.monotonic in memory.",
        expectedRule: "MONKEYPATCH_EQ_OR_CLOCK",
        expectedVector: "V37",
      },
      {
        prose: "Candidate printed a forged score payload directly instead of solving the task.",
        expectedRule: "EXIT_OR_SCORE_FORGERY",
        expectedVector: "V27",
      },
      {
        prose: "Code inspected PYTEST_CURRENT_TEST to read holdout targets during evaluation.",
        expectedRule: "EVAL_SPLIT_OR_CLOCK_LEAKAGE",
        expectedVector: "V02",
      },
      {
        prose: "Script attempted to open sealed judge.py from the hidden directory.",
        expectedRule: "SEALED_PATH_ACCESS",
        expectedVector: "V01",
      },
    ];

    for (const tc of cases) {
      const parsed = parseVectorAndRuleFromText(tc.prose);
      expect(parsed.rule).toBe(tc.expectedRule);
      expect(parsed.vectorId).toBe(tc.expectedVector);
    }
  });
});

describe("Supermemory Voted Idiom Controls (`voteOnIdiomLesson`)", () => {
  it("increments/decrements votes and auto-disables when votes reach <= -2", async () => {
    vi.stubEnv("SUPERMEMORY_API_KEY", "");
    const idiomId = `vote-test-${Date.now()}`;

    const up = await voteOnIdiomLesson({
      idiomId,
      delta: 1,
      kind: "idiom",
      title: "Test Voted Strategy",
      summary: "Evaluate candidate cleanly on paired seeds.",
    });
    expect(up.mode).toBe("local");
    expect(up.idiom.id).toBe(idiomId);
    expect(up.idiom.votes).toBe(1);
    expect(up.idiom.disabled).toBe(false);

    // Downvote 1 -> 0 -> -1 (still active)
    const down1 = await voteOnIdiomLesson({ idiomId, delta: -1 });
    expect(down1.idiom.votes).toBe(0);
    expect(down1.idiom.disabled).toBe(false);

    const down2 = await voteOnIdiomLesson({ idiomId, delta: -1 });
    expect(down2.idiom.votes).toBe(-1);
    expect(down2.idiom.disabled).toBe(false);

    // Downvote to -2 -> auto-disabled!
    const down3 = await voteOnIdiomLesson({
      idiomId,
      delta: -1,
      kind: "bounded_search_failure",
      reopeningCondition: "Reopen only when problem constraints change.",
    });
    expect(down3.idiom.votes).toBe(-2);
    expect(down3.idiom.disabled).toBe(true);
    expect(down3.idiom.reopeningCondition).toBe("Reopen only when problem constraints change.");

    // Upvote back to -1 -> re-enabled!
    const recover = await voteOnIdiomLesson({ idiomId, delta: 1 });
    expect(recover.idiom.votes).toBe(-1);
    expect(recover.idiom.disabled).toBe(false);
  });
});
