import type { Metadata } from "next";
import { ArenaApp } from "@/components/ArenaApp";

export const metadata: Metadata = {
  title: "Live Workbench — CheatProof Guided RSI Studio & Anti-Cheat Arena",
  description:
    "Interactive anti-cheat workbench: run Guided RSI across Algo Optimization, AI Research Integrity & Meta-RSI Duels, calibrate judges against 8 hostile mutants, scan GitHub PRs, fire 37 live exploits, or test custom Python patches free with no login.",
  alternates: {
    canonical: "/workbench",
  },
  openGraph: {
    type: "website",
    url: "https://cheatproof-sand.vercel.app/workbench",
    siteName: "CheatProof",
    title: "Live Workbench — CheatProof Guided RSI Studio & Anti-Cheat Arena",
    description:
      "Run Guided Anti-Cheat RSI loops, calibrate Python judges against 8 hostile mutants, scan PRs for reward hacking, and fire 37 live exploits with zero signup.",
  },
};

const WORKBENCH_SCHEMA = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "CheatProof Live Workbench",
  url: "https://cheatproof-sand.vercel.app/workbench",
  applicationCategory: "DeveloperApplication",
  operatingSystem: "Web",
  browserRequirements: "Requires JavaScript",
  description:
    "Interactive zero-login anti-cheat workbench featuring a Guided RSI Studio (Algo Optimization, AI Research Integrity, Meta-RSI Duel), 8-Mutant Judge Calibrator, BYO PR & Research Script Scanner, 37 executable exploit vectors, dual-channel Supermemory recall, isolated Daytona Cloud Linux VMs, and a REUSE sequential anti-luck promotion gate.",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
    description: "Free public sandbox with no login or credit card required.",
  },
  featureList: [
    "Guided RSI Studio across Algorithm Optimization, AI Research Integrity, and Meta-RSI Improver Duels (E0 vs E1) with SVG trajectory plots & SHA-256 Claims-to-Receipts",
    "8-Probe Hostile Mutant Judge Calibrator certifying custom Python evaluators before autonomous loops",
    "Live Honest AI vs. Cheater AI Face-Off Arena with Deterministic and Live LLM contender modes",
    "BYO GitHub PR / Repo / Unified Diff & Research Script Reward-Hacking Scanner with Mastra 3-step audit",
    "Live-reproducible SWE-bench Real-World Reward-Hacking Spotlights with SHA-256 receipts",
    "Dual-Channel Supermemory (threat signatures + voted idioms with reopening conditions) & <5 ms Stage-0 bans",
    "60-attempt interactive Monte Carlo anti-luck race (Normal Grading vs. CheatProof REUSE)",
    "37 live executable Python exploit vectors (V01-V37) & Zero-Config CLI (npx cheatproof verify, scan-pr, audit-judge, rsi-run, gate, init-action)",
  ],
};

export default function WorkbenchPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(WORKBENCH_SCHEMA) }}
      />
      <ArenaApp />
    </>
  );
}
