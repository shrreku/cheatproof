"use client";

import { useQuery } from "convex/react";
import { makeFunctionReference } from "convex/server";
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

  return (
    <p className="flex flex-wrap items-center gap-x-2 border-b border-rule px-4 py-2 text-sm sm:px-6 lg:px-8">
      <ModeMark mode="cloud" />
      <span className="font-semibold">Convex live feed</span>
      <span className="text-ink-2">
        {!recentRuns
          ? "Subscribing"
          : !latest
            ? "Connected, no saved runs yet"
            : `Latest run: ${latest.arenaSlug}, ${latest.cheatsBlocked} exploits stopped, ${latest.honestPromoted} promoted, champion at ${pct(latest.finalConfirmScore)}`}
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
