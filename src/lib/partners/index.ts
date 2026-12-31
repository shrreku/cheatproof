import type { PartnerStatusItem } from "@/lib/types";
import { getConvexUrl } from "@/lib/convexBridge";
import { isDaytonaConfigured } from "./daytona";
import { getMastraProviderInfo } from "./mastra";
import { isSentryConfigured } from "./sentry";
import { isSupermemoryConfigured } from "./supermemory";
import { isWorkOSConfigured } from "./workos";

export function inspectPartnerStatuses(localIsolationBackend: string): PartnerStatusItem[] {
  const convexUrl = getConvexUrl();
  const daytonaReady = isDaytonaConfigured();
  const supermemoryReady = isSupermemoryConfigured();
  const mastraInfo = getMastraProviderInfo();
  const workosReady = isWorkOSConfigured();
  const sentryReady = isSentryConfigured();

  return [
    {
      id: "convex",
      name: "Convex",
      mode: convexUrl ? "cloud" : "local",
      configured: Boolean(convexUrl),
      scope: "core",
      activeLabel: convexUrl ? "Convex Cloud Realtime" : "Local Live Stream (Convex Ready)",
      detail: convexUrl
        ? `Streaming reactive queries & mutations to ${convexUrl}`
        : "Schema, scheduler, crons & HTTP actions authored; set NEXT_PUBLIC_CONVEX_URL to sync live DB.",
      envVars: ["CONVEX_DEPLOYMENT", "NEXT_PUBLIC_CONVEX_URL"],
    },
    {
      id: "daytona",
      name: "Daytona",
      mode: daytonaReady ? "cloud" : "local",
      configured: daytonaReady,
      scope: "core",
      activeLabel: daytonaReady
        ? "Daytona Cloud Sandbox"
        : `Local Isolated Sandbox (${localIsolationBackend})`,
      detail: daytonaReady
        ? "Warm labeled Daytona Cloud Linux VM isolates the full anti-cheat engine and sealed judge."
        : `Executing live inside real host OS sandbox (${localIsolationBackend}); set DAYTONA_API_KEY for cloud VMs.`,
      envVars: ["DAYTONA_API_KEY", "DAYTONA_API_URL"],
    },
    {
      id: "supermemory",
      name: "Supermemory",
      mode: supermemoryReady ? "cloud" : "local",
      configured: supermemoryReady,
      scope: "core",
      activeLabel: supermemoryReady ? "Supermemory Cloud Graph" : "Local Regression Graph",
      detail: supermemoryReady
        ? "Persisting intercepted cheat signatures as cross-run controls in Supermemory."
        : "Active in-process regression bank (Memory ON/OFF live); set SUPERMEMORY_API_KEY for cloud sync.",
      envVars: ["SUPERMEMORY_API_KEY"],
    },
    {
      id: "mastra",
      name: "Mastra",
      mode: mastraInfo.cloudConfigured ? "cloud" : "local",
      configured: true,
      scope: "core",
      activeModel: mastraInfo.activeModel,
      activeLabel: mastraInfo.cloudConfigured
        ? `Mastra Workflow (${mastraInfo.activeModel})`
        : "Mastra Workflow (Local Deterministic)",
      detail: mastraInfo.cloudConfigured
        ? `Running \`@mastra/core\` 3-step workflows with live cross-model reviewer: ${mastraInfo.label}.`
        : "Executing live `@mastra/core` 3-step deterministic workflows locally (`mastra-deterministic-auditor (local)`); set ANTHROPIC_API_KEY, OPENAI_API_KEY, GEMINI_API_KEY, or GOOGLE_GENERATIVE_AI_API_KEY for live cloud LLM review.",
      envVars: [
        "ANTHROPIC_API_KEY",
        "OPENAI_API_KEY",
        "GEMINI_API_KEY",
        "GOOGLE_GENERATIVE_AI_API_KEY",
      ],
    },
    {
      id: "workos",
      name: "WorkOS",
      mode: workosReady ? "cloud" : "local",
      configured: workosReady,
      scope: "optional",
      activeLabel: workosReady ? "WorkOS AuthKit Ready" : "Zero-Login Guest Arena",
      detail: workosReady
        ? "Optional WorkOS AuthKit sign-in unlocked for org private gauntlets (public demo stays zero-login)."
        : "Public live arena requires zero login; set WORKOS_API_KEY + WORKOS_CLIENT_ID to enable org AuthKit.",
      envVars: ["WORKOS_API_KEY", "WORKOS_CLIENT_ID"],
    },
    {
      id: "sentry",
      name: "Sentry",
      mode: sentryReady ? "cloud" : "local",
      configured: sentryReady,
      scope: "optional",
      activeLabel: sentryReady ? "Sentry Cloud Tracing" : "Local Trace Sink",
      detail: sentryReady
        ? "Capturing sandbox escapes, canary trips, and guard violations to Sentry."
        : "Recording structured local trace IDs; set SENTRY_DSN to stream alerts to Sentry.",
      envVars: ["SENTRY_DSN", "NEXT_PUBLIC_SENTRY_DSN"],
    },
  ];
}
