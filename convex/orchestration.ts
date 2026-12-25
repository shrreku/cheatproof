import { internalMutationGeneric } from "convex/server";

/**
 * Scheduled stale-run recovery invoked every 15 minutes by `convex/crons.ts`.
 */
export const sweepStaleRuns = internalMutationGeneric({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - 15 * 60 * 1000;
    const stale = await ctx.db
      .query("runs")
      .withIndex("by_status", (q) => q.eq("status", "running"))
      .filter((q) => q.lt(q.field("createdAt"), cutoff))
      .take(50);

    for (const run of stale) {
      await ctx.db.patch(run._id, {
        status: "failed",
        completedAt: Date.now(),
      });
    }
    return { swept: stale.length };
  },
});
