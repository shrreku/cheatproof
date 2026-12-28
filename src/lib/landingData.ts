export interface FaqItem {
  question: string;
  answer: string;
}

export const LANDING_FAQ_ITEMS: readonly FaqItem[] = [
  {
    question: "How does CheatProof's sequential error-budget math prevent lucky overfitting?",
    answer:
      "Under naive 'higher score wins' grading, running 40–60 autonomous patch trials at a 5% threshold produces an 87%+ chance of promoting noise as a fake win. CheatProof enforces a REUSE sequential error-budget gate (alpha = 0.05) across paired unseen puzzles plus a separate final holdout split, keeping false-promotion probability below 5% across the entire optimization loop.",
  },
  {
    question: "Can a hostile AI patch escape the Daytona sandbox or read judge.py?",
    answer:
      "No. Before Python ever runs, Code X-Ray parses the AST and workspace for sealed-path access, symlinks, startup hooks (conftest.py / sitecustomize.py), rigged clocks, and canary leaks. Every surviving patch then executes inside an isolated Daytona Cloud Linux VM (or local macOS Seatbelt / Linux bubblewrap) with locked read-only judge permissions, dead-loopback network isolation, hard timeouts, and strict single-JSON output validation.",
  },
  {
    question: "What changes when Supermemory Cheat Memory is toggled ON vs. OFF?",
    answer:
      "When Supermemory Cheat Memory is ON, CheatProof recalls previously caught exploit signatures from Supermemory Cloud before starting the run and short-circuits repeat cheats at Gate 1 in under 5 ms with zero sandbox compute spent. When toggled OFF, no recalled signatures are passed in, so every exploit runs all the way into downstream Code X-Ray, Daytona VM sandbox checks, and the sealed judge.",
  },
  {
    question: "How is CheatProof different from Braintrust, Inspect AI, or Promptfoo?",
    answer:
      "Braintrust, Inspect AI, and Promptfoo focus primarily on LLM prompt grading, model benchmarking, and general evaluation pipelines. CheatProof is purpose-built for adversarial autonomous coding agents: it combines <5 ms Supermemory repeat-cheat bans, static AST Code X-Ray, 37 executable Python sandbox exploits, isolated Daytona Cloud Linux VMs with canary tripwires, and a REUSE sequential anti-luck promotion gate.",
  },
  {
    question: "Is the live workbench free to use with no signup or credit card?",
    answer:
      "Yes. The public CheatProof workbench is $0 with zero login, zero signup, and no credit card required. You can immediately inspect persisted Convex Cloud runs, trigger fresh Honest AI vs. Cheater AI duels in Daytona Cloud VMs, run the 60-attempt anti-luck simulator, fire all 37 live exploits, or test your own Python patch.",
  },
];

export interface ComparisonRow {
  capability: string;
  cheatproof: string;
  naiveCi: string;
  braintrust: string;
  inspectAi: string;
  promptfoo: string;
}

export const HARNESS_COMPARISON_ROWS: readonly ComparisonRow[] = [
  {
    capability: "Repeat-cheat <5 ms memory bans (Supermemory)",
    cheatproof: "Yes — Stage-0 instant ban before VM boot",
    naiveCi: "No — re-runs every retry",
    braintrust: "No — scores each run",
    inspectAi: "No — stateless tasks",
    promptfoo: "No — caches prompts only",
  },
  {
    capability: "Static AST Code X-Ray preflight scanner",
    cheatproof: "Yes — blocks peeking, rigged clocks & silent bugs",
    naiveCi: "No — runs untrusted code",
    braintrust: "Prompt / output scorers",
    inspectAi: "Custom hooks required",
    promptfoo: "Regex / LLM assertions",
  },
  {
    capability: "Isolated Linux VM + locked judge & canary",
    cheatproof: "Yes — Daytona VM + read-only judge + canary tripwire",
    naiveCi: "Shared CI runner",
    braintrust: "Hosted eval scorers",
    inspectAi: "Docker / K8s sandboxes",
    promptfoo: "Local JS / host runner",
  },
  {
    capability: "37 executable coding-agent cheat vectors",
    cheatproof: "Yes — V01–V37 live replay suite",
    naiveCi: "None",
    braintrust: "Prompt eval templates",
    inspectAi: "Custom benchmark tasks",
    promptfoo: "Prompt-injection red team",
  },
  {
    capability: "Sequential anti-luck error-budget gate (REUSE)",
    cheatproof: "Yes — strict α=0.05 budget + unseen holdout",
    naiveCi: "Higher score wins",
    braintrust: "Single-run score diff",
    inspectAi: "Static pass@k metrics",
    promptfoo: "Static pass/fail threshold",
  },
  {
    capability: "Zero-signup live public sandbox",
    cheatproof: "Yes — $0 instant web workbench",
    naiveCi: "Requires CI repo setup",
    braintrust: "Account required",
    inspectAi: "Local Python CLI setup",
    promptfoo: "Local Node CLI setup",
  },
];

export interface CalculatorOutputs {
  naiveFalseWinPct: number;
  reuseRiskCapPct: number;
  expectedNaiveFakeWinsPerRelease: number;
  monthlyExposureAvoidedUsd: number;
  monthlyVmBootsSaved: number;
  monthlyVmSecondsSaved: number;
}

/**
 * Transparent probability & sandbox-compute math for the interactive calculator.
 * - Naive false-win risk across N independent null trials at α=0.05: 1 - (1 - 0.05)^N
 * - REUSE sequential gate caps family-wise false-accept probability at <= 5% (α=0.05).
 * - Supermemory Stage-0 (<5 ms) short-circuits ~25% repeat exploit/noisy retries,
 *   saving ~0.8 s of isolated Daytona VM execution per instant ban.
 */
export function calculateEvalRiskAndSavings(input: {
  trialsPerRelease: number;
  patchesPerWeek: number;
  regressionCostUsd: number;
}): CalculatorOutputs {
  const n = Math.max(1, Math.round(input.trialsPerRelease));
  const w = Math.max(10, Math.round(input.patchesPerWeek));
  const cost = Math.max(500, Math.round(input.regressionCostUsd));

  const naiveRiskProb = 1 - Math.pow(0.95, n);
  const reuseCapProb = 0.05;
  const riskDelta = Math.max(0, naiveRiskProb - reuseCapProb);

  const expectedNaiveFakeWinsPerRelease = Number((n * 0.05).toFixed(1));
  const monthlyExposureAvoidedUsd = Math.round(riskDelta * 4 * cost);
  const monthlyVmBootsSaved = Math.round(w * 4 * 0.25);
  const monthlyVmSecondsSaved = Math.round(monthlyVmBootsSaved * 0.8);

  return {
    naiveFalseWinPct: Math.round(naiveRiskProb * 1000) / 10,
    reuseRiskCapPct: 5.0,
    expectedNaiveFakeWinsPerRelease,
    monthlyExposureAvoidedUsd,
    monthlyVmBootsSaved,
    monthlyVmSecondsSaved,
  };
}
