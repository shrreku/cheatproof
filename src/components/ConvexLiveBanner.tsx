"use client";

import { useQuery } from "convex/react";
import { makeFunctionReference } from "convex/server";
import { ARENA_STORY_BY_ID } from "@/lib/plainEnglish";
import type { ArenaId } from "@/lib/types";
import { pct } from "@/lib/verdict";
import { ModeMark } from "./primitives";

const listRunsRef = makeFunctionReference<"query">("arena:listRuns");

function ConvexCloudStreamInner() {
  const recentRuns = useQuery(listRunsRef, { limit: 5 }) as
    | Array<{
        _id: string;
        arenaSlug: string;
        cheatsBlocked: number;
        honestPromoted: number;
        executionProvider: string;
        finalConfirmScore: number;
      }>
    | undefined;
  const latest = recentRuns?.[0];
  const arenaTitle =
    latest && latest.arenaSlug in ARENA_STORY_BY_ID
      ? ARENA_STORY_BY_ID[latest.arenaSlug as ArenaId].title
      : latest?.arenaSlug;

  return (
    <p className="flex flex-wrap items-center gap-x-2 border-b border-rule px-4 py-1.5 text-xs sm:px-6 lg:px-8">
      <ModeMark mode="cloud" />
      <span className="font-semibold">Convex realtime DB</span>
      <span className="text-ink-2">
        {!recentRuns
          ? "Connecting…"
          : !latest
            ? "Connected — ready for first live battle"
            : `Last battle saved: ${arenaTitle} · ${latest.cheatsBlocked} cheats blocked · ${latest.honestPromoted} honest upgrades won · Champion at ${pct(latest.finalConfirmScore)}`}
      </span>
    </p>
  );
}

export function ConvexLiveBanner() {
  if (!process.env.NEXT_PUBLIC_CONVEX_URL) {
    return null;
  }
  return <ConvexCloudStreamInner />;
}
