"use client";

import { Cloud, Cpu, ShieldCheck, KeyRound, Activity, Brain, Workflow } from "lucide-react";
import type { PartnerStatusItem } from "@/lib/types";

const ICONS = {
  convex: Activity,
  daytona: Cpu,
  supermemory: Brain,
  mastra: Workflow,
  workos: KeyRound,
  sentry: ShieldCheck,
};

export function PartnerStatusBar({ partners }: { partners: PartnerStatusItem[] }) {
  return (
    <section
      aria-label="Partner Stack Execution Modes"
      className="rounded-xl border border-slate-800/80 bg-[#0d1119]/90 p-3.5 backdrop-blur"
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-slate-400">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400" />
          Transparent Execution Mode — Zero Silent Spoofing
        </div>
        <span className="font-mono text-[11px] text-slate-500">
          Cloud SDKs auto-activate when env keys are set; local OS isolation runs authentically right now
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {partners.map((p) => {
          const Icon = ICONS[p.id];
          const isCloud = p.mode === "cloud";
          return (
            <div
              key={p.id}
              title={`${p.detail}\nEnv: ${p.envVars.join(", ")}`}
              className={`group rounded-lg border px-3 py-2 transition ${
                isCloud
                  ? "border-cyan-500/35 bg-cyan-950/20"
                  : "border-slate-800 bg-slate-900/50 hover:border-slate-700"
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1.5">
                  <Icon
                    className={`h-3.5 w-3.5 ${
                      isCloud ? "text-cyan-400" : "text-amber-400"
                    }`}
                  />
                  <span className="text-xs font-semibold text-slate-100">
                    {p.name}
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[10px] font-medium ${
                    isCloud
                      ? "bg-cyan-500/15 text-cyan-300"
                      : "bg-amber-500/15 text-amber-300"
                  }`}
                >
                  {isCloud ? (
                    <>
                      <Cloud className="h-2.5 w-2.5" /> CLOUD
                    </>
                  ) : (
                    "LOCAL"
                  )}
                </span>
              </div>
              <p className="mt-1 truncate font-mono text-[10px] text-slate-400">
                {p.activeLabel}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
