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

function constantTimeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const aBytes = encoder.encode(a);
  const bBytes = encoder.encode(b);
  if (aBytes.length !== bBytes.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < aBytes.length; i++) {
    diff |= aBytes[i] ^ bBytes[i];
  }
  return diff === 0;
}

export function verifyDaytonaWebhookRequest(
  request: Request,
  expectedSecret?: string
): { ok: true } | { ok: false; status: 401 | 503; error: string } {
  const expected = (expectedSecret ?? process.env.CHEATPROOF_WEBHOOK_SECRET)?.trim();
  if (!expected) {
    return {
      ok: false,
      status: 503,
      error: "Webhook secret is not configured",
    };
  }
  const provided = request.headers.get("x-cheatproof-webhook-secret")?.trim() || "";
  if (!provided || !constantTimeEqual(provided, expected)) {
    return {
      ok: false,
      status: 401,
      error: "Unauthorized webhook request",
    };
  }
  return { ok: true };
}

http.route({
  path: "/api/webhooks/daytona",
  method: "POST",
  handler: httpActionGeneric(async (ctx, request) => {
    const auth = verifyDaytonaWebhookRequest(request);
    if (!auth.ok) {
      return new Response(JSON.stringify({ ok: false, error: auth.error }), {
        status: auth.status,
        headers: { "Content-Type": "application/json" },
      });
    }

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
