import type { Metadata } from "next";
import { ArenaApp } from "@/components/ArenaApp";

export const metadata: Metadata = {
  title: "Live Workbench — CheatProof Anti-Cheat Sandbox Arena",
  description:
    "Interactive anti-cheat workbench: run Honest AI vs. Cheater AI inside Daytona Cloud Linux VMs, toggle <5 ms Supermemory bans, run the 60-attempt anti-luck race, fire 37 live exploits, or test your own Python patch free with no login.",
  alternates: {
    canonical: "/workbench",
  },
  openGraph: {
    type: "website",
    url: "https://cheatproof-sand.vercel.app/workbench",
    siteName: "CheatProof",
    title: "Live Workbench — CheatProof Anti-Cheat Sandbox Arena",
    description:
      "Pit Honest AI vs. Cheater AI in Daytona Cloud Linux VMs, fire 37 live coding-agent exploits, and test your own Python patches with zero signup.",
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
    "Interactive zero-login anti-cheat workbench for evaluating autonomous coding agents across 3 benchmark arenas, 37 executable Python exploit vectors, <5 ms Supermemory Stage-0 bans, isolated Daytona Cloud Linux VMs, and a REUSE sequential anti-luck promotion gate.",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
    description: "Free public sandbox with no login or credit card required.",
  },
  featureList: [
    "Live Honest AI vs. Cheater AI Face-Off Arena with smoking-gun code spotlights",
    "Supermemory Cloud ON/OFF toggle demonstrating <5 ms repeat-cheat Stage-0 bans",
    "60-attempt interactive Monte Carlo anti-luck race (Normal Grading vs. CheatProof REUSE)",
    "37 live executable Python exploit vectors (V01-V37) with 5-vector live sweep",
    "Custom Python patch & exploit verifier inside isolated Daytona Cloud Linux VMs",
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
