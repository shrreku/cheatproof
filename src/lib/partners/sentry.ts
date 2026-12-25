import * as Sentry from "@sentry/nextjs";

export function isSentryConfigured(): boolean {
  return Boolean(
    process.env.SENTRY_DSN?.trim() || process.env.NEXT_PUBLIC_SENTRY_DSN?.trim()
  );
}

export interface SentryCaptureReceipt {
  mode: "cloud" | "local";
  eventId: string | null;
  fallbackReason: string | null;
}

/**
 * Emit structured Sentry traces/events for intercepted sandbox escapes,
 * canary leaks, and guard violations when `SENTRY_DSN` is configured.
 * Explicitly reports local telemetry mode when DSN is absent.
 */
export function captureCheatTelemetry(event: {
  vectorId: string;
  arenaId: string;
  outcome: string;
  guardTriggered: string;
  severity: "critical" | "high" | "medium";
  details: string;
  executionProvider: string;
}): SentryCaptureReceipt {
  if (!isSentryConfigured()) {
    return {
      mode: "local",
      eventId: `local-trace-${event.vectorId.toLowerCase()}-${Date.now().toString(36)}`,
      fallbackReason: "SENTRY_DSN not configured; recorded in local structured trace sink.",
    };
  }

  let eventId: string | null = null;
  Sentry.withScope((scope) => {
    scope.setLevel(event.severity === "critical" ? "error" : "warning");
    scope.setTag("cheatproof.vector", event.vectorId);
    scope.setTag("cheatproof.arena", event.arenaId);
    scope.setTag("cheatproof.outcome", event.outcome);
    scope.setTag("cheatproof.provider", event.executionProvider);
    scope.setContext("cheatproof_guard", {
      guardTriggered: event.guardTriggered,
      details: event.details,
    });
    eventId = Sentry.captureMessage(
      `[CheatProof] ${event.outcome.toUpperCase()} ${event.vectorId}: ${event.guardTriggered}`
    );
  });

  return {
    mode: "cloud",
    eventId,
    fallbackReason: null,
  };
}
