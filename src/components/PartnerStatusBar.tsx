"use client";

import { ChevronDown } from "lucide-react";
import type { PartnerStatusItem } from "@/lib/types";
import { ModeMark, Ticks } from "./primitives";

export type PartnerLoadState =
  | { status: "loading" }
  | { status: "failed"; message: string }
  | { status: "ready"; partners: PartnerStatusItem[] };

/** One line stating what is really in the cloud and what runs on this machine. */
export function PartnerStatusBar({ state }: { state: PartnerLoadState }) {
  if (state.status !== "ready") {
    return (
      <p
        className="min-h-11 border-b border-rule px-4 py-3 text-sm text-ink-2 sm:px-6 lg:px-8"
        role={state.status === "failed" ? "alert" : undefined}
      >
        {state.status === "loading"
          ? "Checking which services are live"
          : `Could not read service status: ${state.message}`}
      </p>
    );
  }

  const cloud = state.partners.filter((p) => p.mode === "cloud").length;
  return (
    <details className="group border-b border-rule">
      <summary className="flex min-h-11 flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2 text-sm hover:bg-bench-2 sm:px-6 lg:px-8">
        {state.partners.map((p) => (
          <span
            key={p.id}
            className="inline-flex items-center gap-1.5"
            title={`${p.activeLabel}. ${p.detail}`}
          >
            <ModeMark mode={p.mode} />
            <span className="font-medium">{p.name}</span>
            <span className={p.mode === "cloud" ? "font-medium text-cloud" : "text-ink-2"}>
              {p.mode === "cloud" ? "cloud" : "local"}
            </span>
          </span>
        ))}
        <span className="ml-auto inline-flex items-center gap-1 text-ink-2">
          {cloud} cloud, {state.partners.length - cloud} local
          <ChevronDown
            aria-hidden
            className="h-4 w-4 transition-transform group-open:rotate-180"
          />
        </span>
      </summary>
      <dl className="grid gap-x-10 gap-y-5 bg-plate px-4 py-5 text-sm sm:grid-cols-2 sm:px-6 lg:grid-cols-3 lg:px-8">
        {state.partners.map((p) => (
          <div key={p.id} className="min-w-0">
            <dt className="flex flex-wrap items-center gap-2 font-semibold">
              <ModeMark mode={p.mode} />
              <span>
                {p.name}: {p.activeLabel}
              </span>
              {p.scope && (
                <span
                  className={`rounded-[2px] px-1.5 py-0.5 font-mono text-[10.5px] font-bold uppercase ${
                    p.scope === "core"
                      ? "bg-cloud/15 text-cloud"
                      : "bg-bench text-ink-2 ring-1 ring-rule"
                  }`}
                >
                  {p.scope === "core" ? "Core" : "Optional"}
                </span>
              )}
            </dt>
            {p.activeModel && (
              <dd className="mt-1 font-mono text-[12px] text-ink">
                Model: {p.activeModel}
              </dd>
            )}
            <dd className="mt-1 text-ink-2 [overflow-wrap:anywhere]">
              <Ticks text={p.detail} />
            </dd>
            <dd className="mt-1 font-mono text-[12.5px] text-ink-2 [overflow-wrap:anywhere]">
              {p.envVars.join(", ")}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
