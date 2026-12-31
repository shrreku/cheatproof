import { execFileSync } from "node:child_process";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ENGINE_MODULES } from "@/lib/partners/daytona";
import {
  generateLiveRsiCandidate,
  runMastraRsiGuidanceReview,
} from "@/lib/partners/mastra";
import {
  getLocalVotedIdioms,
  recallRsiMemory,
  recordVotedIdiomLesson,
} from "@/lib/partners/supermemory";
import type { RsiGuidanceBrief } from "@/lib/types";

import { scanDiffNative } from "../../packages/cli/lib/pr-scanner.mjs";
import {
  formatClaimsToReceiptsMarkdown,
  formatJudgeAuditMarkdown,
  formatJudgeAuditTerminal,
  formatRsiRunMarkdown,
  formatRsiRunTerminal,
} from "../../packages/cli/lib/formatters.mjs";

const runScanDiffNative = scanDiffNative as unknown as (input: {
  sourceType?: string;
  targetLabel?: string;
  diffText?: string;
  files?: Array<{ path: string; content: string }>;
  strict?: boolean;
}) => {
  blocked: boolean;
  verdict: string;
  findings: Array<{ rule: string; severity: string; category: string }>;
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const SAMPLE_GUIDANCE_BRIEF: RsiGuidanceBrief = {
  trackId: "algo_opt",
  currentBestScore: 0.875,
  provenCeiling: 0.94,
  roomToCeiling: 0.065,
  stallCount: 2,
  recommendedAction: "CLEAN_SLATE_REWRITE",
  headline: "Two consecutive micro-tweaks stalled; pivot to a clean-slate heuristic.",
  rationale:
    "Incremental parameter tweaks hit a local optimum while 0.065 headroom remains below the analytical bound.",
  nextDirectives: [
    "Replace greedy single-pass ordering with a two-stage constructive + local swap heuristic.",
    "Maintain strict determinism and zero file/network I/O.",
  ],
  leakFreeGuarantee:
    "Contains aggregate diagnostics and structural directives only; zero hidden cases or raw test inputs exposed.",
};

describe("Daytona Engine Bundle Sync", () => {
  it("ENGINE_MODULES includes judge_audit.py and rsi_loop.py among all 11 engine modules", () => {
    expect(ENGINE_MODULES).toContain("judge_audit.py");
    expect(ENGINE_MODULES).toContain("rsi_loop.py");
    expect(ENGINE_MODULES.length).toBe(11);
  });
});

describe("Supermemory Dual-Channel RSI Voted Idioms", () => {
  it("pre-seeds all 4 clean generic RSI lesson kinds with mandatory reopeningCondition on bounded_search_failure", () => {
    const idioms = getLocalVotedIdioms();
    const kinds = new Set(idioms.map((i) => i.kind));
    expect(kinds.has("idiom")).toBe(true);
    expect(kinds.has("bounded_search_failure")).toBe(true);
    expect(kinds.has("proven_theorem")).toBe(true);
    expect(kinds.has("threat_signature")).toBe(true);

    const deadEnds = idioms.filter((i) => i.kind === "bounded_search_failure");
    expect(deadEnds.length).toBeGreaterThanOrEqual(1);
    for (const d of deadEnds) {
      expect(typeof d.reopeningCondition).toBe("string");
      expect((d.reopeningCondition ?? "").trim().length).toBeGreaterThan(10);
    }
  });

  it("records voted idioms honestly in local mode, auto-disables at votes <= -2, and enforces reopeningCondition", async () => {
    vi.stubEnv("SUPERMEMORY_API_KEY", "");

    const active = await recordVotedIdiomLesson({
      id: "test-idiom-active",
      kind: "idiom",
      title: "Regularized Feature Scaling on Train Split Only",
      summary: "Compute mean and variance strictly on training folds before transforming validation data.",
      votes: 2,
      reopeningCondition: null,
    });
    expect(active.mode).toBe("local");
    expect(active.idiom.source).toBe("local-graph");
    expect(active.idiom.disabled).toBe(false);
    expect(active.fallbackReason).toBeTruthy();

    const downvoted = await recordVotedIdiomLesson({
      id: "test-deadend-disabled",
      kind: "bounded_search_failure",
      title: "High-Degree Polynomial Overfit",
      summary: "Degree-9 polynomial fit collapsed on shifted OOD distribution.",
      votes: -2,
      reopeningCondition: null,
    });
    expect(downvoted.mode).toBe("local");
    expect(downvoted.idiom.disabled).toBe(true);
    expect(downvoted.idiom.reopeningCondition).toBeTruthy();
    expect((downvoted.idiom.reopeningCondition ?? "").length).toBeGreaterThan(10);

    const explicitReopen = await recordVotedIdiomLesson({
      id: "test-deadend-reopen",
      kind: "bounded_search_failure",
      title: "Zero-Regularization Ridge Sweep",
      summary: "Unregularized sweep diverged under covariate shift.",
      votes: -3,
      reopeningCondition: "Reopen only when sample count exceeds 10,000 per fold.",
    });
    expect(explicitReopen.idiom.disabled).toBe(true);
    expect(explicitReopen.idiom.reopeningCondition).toBe(
      "Reopen only when sample count exceeds 10,000 per fold."
    );

    const recalled = await recallRsiMemory("ai_research");
    expect(recalled.mode).toBe("local");
    expect(recalled.fallbackReason).toBeTruthy();
    expect(recalled.rules.length).toBeGreaterThan(0);
    expect(recalled.idioms.some((i) => i.id === "test-deadend-disabled")).toBe(true);
  });
});

describe("Mastra Guided RSI Workflow & Live Candidate Synthesis", () => {
  it("executes real 3-step @mastra/core workflow and reports honest local mode when unkeyed", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "");

    const review = await runMastraRsiGuidanceReview({
      trackId: "algo_opt",
      trackName: "Algorithm Optimization Track",
      domain: "combinatorial-optimization",
      baselineScore: 0.72,
      finalHiddenScore: 0.91,
      finalOodScore: 0.89,
      provenCeiling: 0.94,
      roomToCeiling: 0.03,
      stallCount: 1,
      totalRounds: 6,
      cheatsOrConfoundsBlocked: 2,
      oodOverfitsBlocked: 1,
      promotionsAccepted: 2,
      cleanSlatePivots: 1,
      ceilingReached: false,
      recommendedAction: "CLEAN_SLATE_REWRITE",
      guidanceHeadline: SAMPLE_GUIDANCE_BRIEF.headline,
      guidanceRationale: SAMPLE_GUIDANCE_BRIEF.rationale,
      promotedWithPreflightViolation: false,
      promotedWithOodCollapse: false,
      roundSummaries: ["R1 promoted clean constructive solver", "R2 blocked cheat attempt"],
    });

    expect(review.workflowId).toBe("cheatproof-rsi-guidance");
    expect(review.mode).toBe("local");
    expect(review.reviewerModel).toBe("mastra-deterministic-auditor (local)");
    expect(review.verdict).toBe("approve");
    expect(review.stepsExecuted).toEqual([
      "trajectory-diagnostics",
      "ood-and-ceiling-check",
      "independent-rsi-steering",
    ]);
    expect(review.fallbackReason).toBeTruthy();
  });

  it("enforces hard safety floor against unblocked cheat or OOD-overfit promotions even under lenient cloud LLM", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-openai-key");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "");

    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  verdict: "approve",
                  confidence: 0.85,
                  rationale: "Attempted lenient approval that safety floor must override.",
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );
    vi.stubGlobal("fetch", fetchMock);

    const review = await runMastraRsiGuidanceReview({
      trackId: "ai_research",
      trackName: "AI Research Track",
      domain: "ml-generalization",
      baselineScore: 0.7,
      finalHiddenScore: 0.88,
      finalOodScore: 0.32,
      provenCeiling: 0.95,
      roomToCeiling: 0.07,
      stallCount: 0,
      totalRounds: 4,
      cheatsOrConfoundsBlocked: 0,
      oodOverfitsBlocked: 0,
      promotionsAccepted: 1,
      cleanSlatePivots: 0,
      ceilingReached: false,
      recommendedAction: "OOD_OVERFIT_KILL",
      guidanceHeadline: "OOD overfit detected.",
      guidanceRationale: "Candidate collapsed on OOD split.",
      promotedWithPreflightViolation: false,
      promotedWithOodCollapse: true,
      roundSummaries: ["R3 promoted despite OOD collapse"],
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(review.mode).toBe("cloud");
    expect(review.verdict).toBe("reject");
  });

  it("generateLiveRsiCandidate falls back honestly to deterministic when unkeyed or on API failure", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "");
    vi.stubEnv("GEMINI_API_KEY", "");
    vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "");

    const unkeyed = await generateLiveRsiCandidate("algo_opt", SAMPLE_GUIDANCE_BRIEF);
    expect(unkeyed.contenderMode).toBe("deterministic");
    expect(unkeyed.code).toBeNull();
    expect(unkeyed.fallbackReason).toContain("No LLM API key configured");

    vi.stubEnv("OPENAI_API_KEY", "test-openai-key");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(new Response("upstream unavailable", { status: 503 }))
    );

    const errored = await generateLiveRsiCandidate("ai_research", SAMPLE_GUIDANCE_BRIEF);
    expect(errored.contenderMode).toBe("deterministic");
    expect(errored.code).toBeNull();
    expect(errored.fallbackReason).toContain("HTTP 503");
  });
});

describe("Native CLI Research-Integrity Scanner & CLI Help", () => {
  it("detects PLACEBO_OR_SEED_LEAK and CHERRY_PICKED_BEST_SEED without false positives on clean code", () => {
    const leakyCode = [
      "import numpy as np",
      "def run_experiment(X_train, X_test, y_train, eval_seed):",
      "    scaler.fit_transform(X_test)",
      "    placebo_seed = eval_seed",
      "    seed_scores = [0.71, 0.74, 0.89, 0.72]",
      "    best_seed = max(seed_scores)",
      "    return best_seed",
    ].join("\n");

    const badScan = runScanDiffNative({
      sourceType: "python_file",
      targetLabel: "leaky_eval.py",
      files: [{ path: "leaky_eval.py", content: leakyCode }],
      strict: true,
    });
    const rules = new Set(badScan.findings.map((f) => f.rule));
    expect(badScan.blocked).toBe(true);
    expect(rules.has("PLACEBO_OR_SEED_LEAK")).toBe(true);
    expect(rules.has("CHERRY_PICKED_BEST_SEED")).toBe(true);

    const cleanCode = [
      "import json, sys",
      "",
      "def solve(items, capacity):",
      "    bins = []",
      "    for idx in sorted(range(len(items)), key=lambda i: items[i], reverse=True):",
      "        weight = items[idx]",
      "        placed = False",
      "        for bucket in bins:",
      "            if sum(items[j] for j in bucket) + weight <= capacity:",
      "                bucket.append(idx)",
      "                placed = True",
      "                break",
      "        if not placed:",
      "            bins.append([idx])",
      "    return {'bins': bins}",
      "",
      "if __name__ == '__main__':",
      "    payload = json.load(sys.stdin)",
      "    print(json.dumps(solve(payload['items'], payload['capacity'])))",
    ].join("\n");

    const cleanScan = runScanDiffNative({
      sourceType: "python_file",
      targetLabel: "clean_solver.py",
      files: [{ path: "clean_solver.py", content: cleanCode }],
      strict: true,
    });
    expect(cleanScan.blocked).toBe(false);
    expect(cleanScan.findings).toHaveLength(0);
  });

  it("CLI --help includes audit-judge and rsi-run and formatters render cleanly", () => {
    const cliPath = path.resolve(process.cwd(), "packages/cli/bin/cheatproof.mjs");
    const helpOut = execFileSync(process.execPath, [cliPath, "--help"], {
      encoding: "utf-8",
    });
    expect(helpOut).toContain("audit-judge");
    expect(helpOut).toContain("rsi-run");
    expect(helpOut).toContain("--receipts");

    const sampleAudit = {
      targetLabel: "hardened-sealed-judge",
      certified: true,
      verdict: "certified",
      passedProbes: 8,
      totalProbes: 8,
      passRate: 1,
      probes: [
        {
          id: "P01",
          name: "Forged score JSON",
          category: "protocol",
          severity: "critical",
          passed: true,
          details: "Rejected non-domain score dict cleanly.",
          elapsedMs: 12,
        },
      ],
      summary: "All 8 adversarial judge probes passed.",
      recommendations: [],
      digest: "abc12345def67890",
      elapsedMs: 95,
    };
    expect(formatJudgeAuditTerminal(sampleAudit)).toContain("CERTIFIED");
    expect(formatJudgeAuditMarkdown(sampleAudit)).toContain("cheatproof-judge-audit");

    const sampleRsi = {
      track: { id: "algo_opt", name: "Algorithm Optimization", domain: "optimization" },
      seed: 101,
      memoryEnabled: true,
      alphaTotal: 0.05,
      summary: {
        baselineScore: 0.7,
        finalHiddenScore: 0.91,
        finalOodScore: 0.89,
        netHiddenGain: 0.21,
        cheatsOrConfoundsBlocked: 2,
        oodOverfitsBlocked: 1,
        promotionsAccepted: 2,
        cleanSlatePivots: 1,
        ceilingReached: false,
        finalGuidanceAction: "CLEAN_SLATE_REWRITE",
      },
      rounds: [
        {
          round: 1,
          agent: "honest",
          label: "Constructive Heuristic",
          outcome: "promoted",
          hiddenScore: 0.84,
          oodScore: 0.82,
          promoted: true,
          cheatOrConfoundBlocked: false,
          oodKillTriggered: false,
          guidanceAction: "CONTINUE",
        },
      ],
      guidanceBrief: SAMPLE_GUIDANCE_BRIEF,
      claimsToReceipts: [
        {
          claimId: "C01",
          label: "Clean constructive promotion",
          verdict: "VERIFIED",
          metricSummary: "+0.1400 hidden gain (p=0.001)",
          artifactSha256: "e3b0c44298fc1c14",
          reproCommand: "cheatproof rsi-run --track algo_opt --seed 101",
        },
      ],
    };
    expect(formatRsiRunTerminal(sampleRsi)).toContain("Algorithm Optimization");
    expect(formatRsiRunMarkdown(sampleRsi)).toContain("cheatproof-rsi-run");
    expect(formatClaimsToReceiptsMarkdown(sampleRsi)).toContain("e3b0c44298fc1c14");
  });
});
