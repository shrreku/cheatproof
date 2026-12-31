import * as Sentry from "@sentry/nextjs";

const dsn = (process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN)?.trim();

if (dsn && !Sentry.getClient()) {
  Sentry.init({
    dsn,
    tracesSampleRate: 0.25,
    environment: process.env.NODE_ENV ?? "development",
    enabled: true,
  });
}
