import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

const nextConfig: NextConfig = {
  serverExternalPackages: [
    "@daytonaio/sdk",
    "@mastra/core",
    "@workos-inc/node",
    "supermemory",
  ],
  outputFileTracingIncludes: {
    "/api/**": ["./engine/**/*.py"],
  },
};

const sentryEnabled = Boolean(
  process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN
);

export default sentryEnabled
  ? withSentryConfig(nextConfig, {
      silent: true,
      telemetry: false,
    })
  : nextConfig;
