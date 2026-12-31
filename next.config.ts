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
  process.env.SENTRY_DSN?.trim() || process.env.NEXT_PUBLIC_SENTRY_DSN?.trim()
);
const sentryOrg = process.env.SENTRY_ORG?.trim() || undefined;
const sentryProject = process.env.SENTRY_PROJECT?.trim() || undefined;
const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN?.trim() || undefined;
const canUploadSourcemaps = Boolean(sentryAuthToken);

export default sentryEnabled
  ? withSentryConfig(nextConfig, {
      org: sentryOrg,
      project: sentryProject,
      authToken: sentryAuthToken,
      silent: true,
      telemetry: false,
      sourcemaps: {
        upload: canUploadSourcemaps,
        injectDebugIds: canUploadSourcemaps,
      },
    })
  : nextConfig;
