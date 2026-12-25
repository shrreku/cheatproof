"use client";

import { useQuery } from "convex/react";
import { makeFunctionReference } from "convex/server";
import { Radio } from "lucide-react";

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

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cyan-500/30 bg-cyan-950/20 px-3.5 py-2 text-xs">
      <div className="flex items-center gap-2 text-cyan-200">
        <Radio className="h-3.5 w-3.5 animate-pulse text-cyan-400" />
        <span className="font-semibold">Convex Cloud Realtime Feed Connected</span>
        <span className="font-mono text-[11px] text-cyan-300/80">
          ({recentRuns ? `${recentRuns.length} recent synced runs` : "subscribing via useQuery..."})
        </span>
      </div>
      {recentRuns && recentRuns[0] && (
        <span className="font-mono text-[11px] text-slate-300">
          Latest: {recentRuns[0].arenaSlug} · {recentRuns[0].cheatsBlocked} cheats blocked ·{" "}
          {(recentRuns[0].finalConfirmScore * 100).toFixed(1)}% confirm
        </span>
      )}
    </div>
  );
}

export function ConvexLiveBanner() {
  if (!process.env.NEXT_PUBLIC_CONVEX_URL) {
    return null;
  }
  return <ConvexCloudStreamInner />;
}
