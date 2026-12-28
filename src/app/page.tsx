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
        "Live anti-cheat sandbox arena for autonomous coding agents combining <5 ms Supermemory repeat-cheat bans, static AST Code X-Ray preflight checks, isolated Daytona Cloud Linux VMs, 37 executable exploit vectors, and a REUSE sequential error-budget promotion gate.",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
        availability: "https://schema.org/InStock",
        description: "Free public live anti-cheat workbench with zero login required.",
      },
      featureList: [
        "Supermemory Stage-0 repeat-cheat instant bans in under 5 ms",
        "Static AST Code X-Ray preflight scanner for sealed-path peeking, rigged clocks, and silent bugs",
        "Isolated Daytona Cloud Linux VMs with read-only locked judge and canary tripwires",
        "37 executable coding-agent cheat vectors (V01-V37) with live sandbox replay",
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
