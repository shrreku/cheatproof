import { WorkOS } from "@workos-inc/node";

export interface WorkOSStatus {
  mode: "cloud" | "local";
  configured: boolean;
  authenticated: boolean;
  actor: string;
  loginRequired: false;
  authorizationUrl: string | null;
}

export function isWorkOSConfigured(): boolean {
  return Boolean(
    process.env.WORKOS_API_KEY?.trim() && process.env.WORKOS_CLIENT_ID?.trim()
  );
}

export function getWorkOSClient(): WorkOS | null {
  const apiKey = process.env.WORKOS_API_KEY?.trim();
  const clientId = process.env.WORKOS_CLIENT_ID?.trim();
  if (!apiKey || !clientId) return null;
  return new WorkOS(apiKey, { clientId });
}

export function getWorkOSStatus(sessionActor?: string | null): WorkOSStatus {
  const configured = isWorkOSConfigured();
  const client = getWorkOSClient();
  const clientId = process.env.WORKOS_CLIENT_ID?.trim();
  const redirectUri =
    process.env.WORKOS_REDIRECT_URI?.trim() ||
    "http://localhost:3000/api/auth/workos";

  let authorizationUrl: string | null = null;
  if (client && clientId) {
    authorizationUrl = client.userManagement.getAuthorizationUrl({
      provider: "authkit",
      clientId,
      redirectUri,
    });
  }

  return {
    mode: configured ? "cloud" : "local",
    configured,
    authenticated: Boolean(sessionActor),
    actor: sessionActor || "Public Guest (Zero-Login Arena)",
    loginRequired: false,
    authorizationUrl,
  };
}

export async function authenticateWorkOSCode(code: string) {
  const client = getWorkOSClient();
  const clientId = process.env.WORKOS_CLIENT_ID?.trim();
  if (!client || !clientId) {
    throw new Error(
      "WorkOS AuthKit is not configured (set WORKOS_API_KEY and WORKOS_CLIENT_ID)."
    );
  }
  return await client.userManagement.authenticateWithCode({
    code,
    clientId,
  });
}
