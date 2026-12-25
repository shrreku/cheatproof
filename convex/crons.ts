import { cronJobs, makeFunctionReference } from "convex/server";

const crons = cronJobs();

const sweepStaleRunsRef = makeFunctionReference<"mutation">(
  "orchestration:sweepStaleRuns"
);

crons.interval(
  "sweep stale sandbox runs",
  { minutes: 15 },
  sweepStaleRunsRef,
  {}
);

export default crons;
