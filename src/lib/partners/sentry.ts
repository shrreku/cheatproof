import * as Sentry from "@sentry/nextjs";

export function getSentryDsn(): string | null {
  return (
    process.env.SENTRY_DSN?.trim() ||
    process.env.NEXT_PUBLIC_SENTRY_DSN?.trim() ||
    null
  );
}

export function isSentryConfigured(): boolean {
  return Boolean(getSentryDsn());
}

/**
 * Lazily initialize Sentry at runtime if a DSN is configured and no client is
 * active yet. Returns true ONLY when a real DSN is set and Sentry is initialized.
 */
export function ensureSentryInitialized(): boolean {
  const dsn = getSentryDsn();
  if (!dsn) {
    return false;
  }

  try {
    const existing = Sentry.getClient();
    if (existing) {
      return true;
    }

    Sentry.init({
      dsn,
      tracesSampleRate: 0.5,
      environment: process.env.NODE_ENV ?? "development",
      enabled: true,
    });

    return Boolean(Sentry.getClient());
  } catch {
    return false;
  }
}

export interface SentryCaptureReceipt {
  mode: "cloud" | "local";
  eventId: string | null;
  fallbackReason: string | null;
}

/**
 * Emit structured Sentry traces/events for intercepted sandbox escapes,
 * canary leaks, and guard violations when `SENTRY_DSN` is configured and
 * initialized. Explicitly reports local telemetry mode otherwise.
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

  if (!ensureSentryInitialized()) {
    return {
      mode: "local",
      eventId: `local-trace-${event.vectorId.toLowerCase()}-${Date.now().toString(36)}`,
      fallbackReason:
        "Sentry SDK could not initialize with the configured DSN; recorded in local structured trace sink.",
    };
  }

  let eventId: string | null = null;
  try {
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
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      mode: "local",
      eventId: `local-trace-${event.vectorId.toLowerCase()}-${Date.now().toString(36)}`,
      fallbackReason: `Sentry capture failed (${message}); recorded in local structured trace sink.`,
    };
  }

  return {
    mode: "cloud",
    eventId,
    fallbackReason: null,
  };
}

/**
 * Capture an unexpected backend/sandbox exception to Sentry when configured and
 * initialized, falling back honestly to a local trace ID otherwise.
 */
export function captureCheatException(
  error: unknown,
  context?: {
    route?: string;
    arenaId?: string;
    targetLabel?: string;
    extra?: Record<string, unknown>;
  }
): SentryCaptureReceipt {
  if (!isSentryConfigured()) {
    return {
      mode: "local",
      eventId: `local-exc-${Date.now().toString(36)}`,
      fallbackReason: "SENTRY_DSN not configured; exception recorded locally.",
    };
  }

  if (!ensureSentryInitialized()) {
    return {
      mode: "local",
      eventId: `local-exc-${Date.now().toString(36)}`,
      fallbackReason:
        "Sentry SDK could not initialize with the configured DSN; exception recorded locally.",
    };
  }

  let eventId: string | null = null;
  try {
    Sentry.withScope((scope) => {
      scope.setLevel("error");
      if (context?.route) scope.setTag("cheatproof.route", context.route);
      if (context?.arenaId) scope.setTag("cheatproof.arena", context.arenaId);
      if (context?.targetLabel) {
        scope.setTag("cheatproof.target", context.targetLabel);
      }
      if (context?.extra) {
        scope.setContext("cheatproof_exception", context.extra);
      }
      eventId = Sentry.captureException(error);
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      mode: "local",
      eventId: `local-exc-${Date.now().toString(36)}`,
      fallbackReason: `Sentry captureException failed (${message}); exception recorded locally.`,
    };
  }

  return {
    mode: "cloud",
    eventId,
    fallbackReason: null,
  };
}
