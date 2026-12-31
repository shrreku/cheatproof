import type { Instrumentation } from "next";
import * as Sentry from "@sentry/nextjs";

function getServerSentryDsn(): string | null {
  return (
    process.env.SENTRY_DSN?.trim() ||
    process.env.NEXT_PUBLIC_SENTRY_DSN?.trim() ||
    null
  );
}

export async function register() {
  if (!getServerSentryDsn()) {
    return;
  }

  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("../sentry.server.config");
  }

  if (process.env.NEXT_RUNTIME === "edge") {
    await import("../sentry.edge.config");
  }
}

export const onRequestError: Instrumentation.onRequestError = (
  error,
  request,
  context
) => {
  if (!getServerSentryDsn()) {
    return;
  }

  Sentry.captureRequestError(error, request, context);
};
