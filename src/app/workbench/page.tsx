import type { Metadata } from "next";
import { ArenaApp } from "@/components/ArenaApp";

export const metadata: Metadata = {
  title: "Live Workbench — CheatProof",
  description:
    "Interactive anti-cheat workbench: run Honest AI vs. Cheater AI inside Daytona Cloud VMs, watch the 60-attempt anti-luck race, fire 37 live exploits, or test your own Python patch.",
};

export default function WorkbenchPage() {
  return <ArenaApp />;
}
