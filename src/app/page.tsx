import { LandingPage } from "@/components/LandingPage";
import { LANDING_FAQ_ITEMS } from "@/lib/landingData";

const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "SoftwareApplication",
      name: "CheatProof",
      url: "https://cheatproof-sand.vercel.app",
      applicationCategory: "DeveloperApplication",
      operatingSystem: "Web, Linux, macOS",
      description:
        "Guided anti-cheat RSI studio, PR/research reward-hacking scanner, and 8-mutant judge calibrator combining <5 ms Supermemory dual-channel recall, static AST Code X-Ray preflight checks, isolated Daytona Cloud Linux VMs, 37 executable exploit vectors, and a REUSE sequential error-budget promotion gate.",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
        availability: "https://schema.org/InStock",
        description: "Free public live anti-cheat workbench with zero login required.",
      },
      featureList: [
        "Guided Anti-Cheat RSI Studio across Algorithm Optimization, AI Research Integrity, and Meta-RSI Improver Duels (E0 vs E1)",
        "8-Probe Hostile Mutant Judge Calibrator verifying custom Python evaluators before autonomous loops",
        "Dual-Channel Supermemory (threat signatures + voted strategy idioms with bounded reopening conditions) & SHA-256 Claims-to-Receipts ledgers",
        "BYO GitHub PR / Repo / Unified Diff & Python Research Script Reward-Hacking Scanner",
        "Live-reproducible SWE-bench Real-World Reward-Hacking Spotlights (100% naive pytest pass -> caught in <1s)",
        "Zero-Config CLI (npx cheatproof verify, scan-pr, audit-judge, rsi-run, gate, init-action) & GitHub Action workflow",
        "Isolated Daytona Cloud Linux VMs with read-only locked judge, canary tripwires, and 37 executable cheat vectors (V01-V37)",
        "REUSE sequential error-budget promotion gate capping false wins at <= 5%",
      ],
      codeRepository: "https://github.com/shrreku/cheatproof",
    },
    {
      "@type": "FAQPage",
      mainEntity: LANDING_FAQ_ITEMS.map((item) => ({
        "@type": "Question",
        name: item.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: item.answer,
        },
      })),
    },
  ],
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
      />
      <LandingPage />
    </>
  );
}
