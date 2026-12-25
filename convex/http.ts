import { httpActionGeneric, httpRouter, makeFunctionReference } from "convex/server";

const http = httpRouter();

const recordReplayEventRef = makeFunctionReference<"mutation">(
  "arena:recordReplayEvent"
);

http.route({
  path: "/api/health",
  method: "GET",
  handler: httpActionGeneric(async () => {
    return new Response(
      JSON.stringify({
        ok: true,
        service: "cheatproof-convex",
        timestamp: new Date().toISOString(),
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }),
});

http.route({
  path: "/api/webhooks/daytona",
  method: "POST",
  handler: httpActionGeneric(async (ctx, request) => {
    let payload: Record<string, unknown>;
    try {
      payload = (await request.json()) as Record<string, unknown>;
    } catch {
      return new Response(JSON.stringify({ ok: false, error: "Invalid JSON payload" }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const vectorId = String(payload.vectorId ?? "DAYTONA-EVENT");
    const outcome = String(payload.outcome ?? "blocked_sandbox");
    const details = String(payload.details ?? "Daytona sandbox lifecycle telemetry");
    await ctx.runMutation(recordReplayEventRef, {
      vectorId,
      slug: String(payload.slug ?? vectorId.toLowerCase()),
      layer: String(payload.layer ?? "OS Isolation"),
      severity: "high",
      guardName: String(payload.guardName ?? "Daytona Cloud Sandbox"),
      outcome,
      details,
      preflightRules: Array.isArray(payload.preflightRules)
        ? payload.preflightRules.map(String)
        : [],
      executionProvider: "Daytona Cloud Sandbox",
    });

    return new Response(JSON.stringify({ ok: true, recorded: vectorId }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

export default http;
