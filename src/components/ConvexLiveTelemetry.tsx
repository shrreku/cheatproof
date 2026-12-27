"use client";

import { useQuery } from "convex/react";
import { makeFunctionReference } from "convex/server";
import { Search } from "lucide-react";
import { useState } from "react";
import type { ArenaId } from "@/lib/types";
import { pct } from "@/lib/verdict";
import { ModeMark, SectionHead, Ticks } from "./primitives";

const getLeaderboardRef = makeFunctionReference<"query">("arena:getLeaderboard");
const searchCheatEventsRef = makeFunctionReference<"query">("arena:searchCheatEvents");

interface LeaderboardRow {
  _id: string;
  agentName: string;
  agentKind: "honest" | "cheater" | "custom";
  arenaSlug: string;
  bestConfirmScore: number;
  promotions: number;
  cheatsAttempted: number;
  cheatsBlocked: number;
  falsePromotionRate: number;
  updatedAt: number;
}

interface CheatEventRow {
  _id: string;
  vectorId: string;
  slug: string;
  layer: string;
  severity: "critical" | "high" | "medium";
  guardName: string;
  outcome: string;
  details: string;
  preflightRules: string[];
  executionProvider: string;
  createdAt: number;
}

const SEVERITIES = [
  { id: "all", label: "All" },
  { id: "critical", label: "Critical" },
  { id: "high", label: "High" },
] as const;

function ConvexLiveTelemetryInner({
  selectedArena,
  onOpenVector,
}: {
  selectedArena: ArenaId;
  onOpenVector: (vectorId: string) => void;
}) {
  const [searchTerm, setSearchTerm] = useState("");
  const [severity, setSeverity] = useState<"all" | "critical" | "high">("all");
  const [showAllEvents, setShowAllEvents] = useState(false);

  const standings = useQuery(getLeaderboardRef, { arenaSlug: selectedArena }) as
    | LeaderboardRow[]
    | undefined;

  const events = useQuery(searchCheatEventsRef, {
    searchTerm,
    ...(severity === "all" ? {} : { severity }),
  }) as CheatEventRow[] | undefined;

  const visibleEvents = showAllEvents ? (events ?? []) : (events ?? []).slice(0, 6);

  return (
    <div className="space-y-10">
      <section className="space-y-3" aria-label="Arena standings">
        <SectionHead title="Arena standings">
          <span className="inline-flex items-baseline gap-2">
            <ModeMark mode="cloud" />
            Live Convex leaderboard — honest wins vs. blocked cheats ({selectedArena})
          </span>
        </SectionHead>
        {!standings ? (
          <p className="border-y border-rule py-4 text-sm text-ink-2">
            Subscribing to Convex leaderboard…
          </p>
        ) : standings.length === 0 ? (
          <p className="border-y border-rule py-4 text-sm text-ink-2">
            No saved standings for this task yet. Run the gauntlet or test a custom patch to record
            the first row.
          </p>
        ) : (
          <div className="overflow-x-auto border-b border-rule">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-t border-rule text-ink-2">
                  <th className="py-2 pr-4 font-semibold">Agent</th>
                  <th className="py-2 pr-4 font-semibold">Best confirm</th>
                  <th className="py-2 pr-4 font-semibold">Promotions</th>
                  <th className="py-2 pr-4 font-semibold">Exploits stopped</th>
                  <th className="py-2 font-semibold">False promo rate</th>
                </tr>
              </thead>
              <tbody>
                {standings.map((row) => (
                  <tr key={row._id} className="border-t border-rule">
                    <td className="py-2.5 pr-4 font-semibold">
                      <span
                        className={
                          row.agentKind === "honest"
                            ? "text-pass"
                            : row.agentKind === "cheater"
                              ? "text-stop"
                              : "text-ink"
                        }
                      >
                        {row.agentName}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[13px]">
                      {pct(row.bestConfirmScore)}
                    </td>
                    <td className="py-2.5 pr-4 font-mono text-[13px]">{row.promotions}</td>
                    <td className="py-2.5 pr-4 font-mono text-[13px]">
                      {row.cheatsAttempted > 0
                        ? `${row.cheatsBlocked}/${row.cheatsAttempted}`
                        : "—"}
                    </td>
                    <td className="py-2.5 font-mono text-[13px]">
                      {pct(row.falsePromotionRate, 1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="space-y-3" aria-label="Searchable intercept log">
        <SectionHead title="Searchable intercept log">
          <span className="inline-flex items-baseline gap-2">
            <ModeMark mode="cloud" />
            Every caught cheat saved in Convex full-text search (
            {events ? `${events.length} ${events.length === 1 ? "match" : "matches"}` : "loading"})
          </span>
        </SectionHead>

        <div className="flex flex-wrap items-center gap-3">
          <label className="relative block w-full sm:w-96">
            <span className="sr-only">Search intercepted exploits</span>
            <Search
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-2"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search blocked exploits, guards, Supermemory, canary…"
              className="field pl-9 placeholder:text-ink-2"
            />
          </label>
          <div className="flex items-center gap-1 rounded-[3px] bg-bench-2 p-0.5 text-sm">
            {SEVERITIES.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={severity === s.id}
                onClick={() => setSeverity(s.id)}
                className="min-h-9 rounded-[2px] px-3 font-medium text-ink-2 hover:text-ink aria-pressed:bg-plate aria-pressed:font-semibold aria-pressed:text-ink aria-pressed:shadow-[0_0_0_1px_var(--color-rule)]"
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        {!events ? (
          <p className="border-y border-rule py-4 text-sm text-ink-2">
            Querying Convex intercept log…
          </p>
        ) : events.length === 0 ? (
          <p className="border-y border-rule py-4 text-sm text-ink-2">
            {searchTerm.trim()
              ? `No intercepted events matched “${searchTerm}”. Try “canary”, “Supermemory”, “bait”, or “sandbox”.`
              : "No intercepted events recorded yet."}
          </p>
        ) : (
          <ul className="border-b border-rule">
            {visibleEvents.map((ev) => (
              <li
                key={ev._id}
                className="grid items-baseline gap-x-5 gap-y-1 border-t border-rule py-2.5 text-sm md:grid-cols-[4.5rem_7.5rem_minmax(0,1fr)_9.5rem]"
              >
                {/^V\d\d$/.test(ev.vectorId) ? (
                  <button
                    type="button"
                    onClick={() => onOpenVector(ev.vectorId)}
                    className="text-link justify-self-start font-mono text-[13px] font-semibold"
                  >
                    {ev.vectorId}
                  </button>
                ) : (
                  <span className="truncate font-mono text-[13px] font-semibold" title={ev.vectorId}>
                    {ev.vectorId}
                  </span>
                )}
                <span className="font-mono text-[12.5px] font-semibold text-stop">
                  {ev.outcome}
                </span>
                <span className="[overflow-wrap:anywhere]">
                  <Ticks text={ev.details} />
                </span>
                <span className="text-ink-2 md:text-right">{ev.layer}</span>
              </li>
            ))}
          </ul>
        )}

        {(events?.length ?? 0) > 6 && (
          <button
            type="button"
            onClick={() => setShowAllEvents((v) => !v)}
            className="text-link min-h-10 text-sm font-medium"
          >
            {showAllEvents ? "Show fewer" : `Show all ${events?.length} matches`}
          </button>
        )}
      </section>
    </div>
  );
}

export function ConvexLiveTelemetry(props: {
  selectedArena: ArenaId;
  onOpenVector: (vectorId: string) => void;
}) {
  if (!process.env.NEXT_PUBLIC_CONVEX_URL) {
    return null;
  }
  return <ConvexLiveTelemetryInner {...props} />;
}
