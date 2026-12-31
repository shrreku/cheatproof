import { WorkOS } from "@workos-inc/node";

export const WORKOS_COOKIE_NAME = "cheatproof_workos_user";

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

/**
 * Parse the optional `cheatproof_workos_user` session cookie from an incoming
 * HTTP Request. Returns a clean human-readable actor label or `null` when
 * unauthenticated / malformed.
 */
export function readWorkOSActorFromRequest(req?: Request): string | null {
  const cookieHeader = req?.headers.get("cookie");
  if (!cookieHeader) return null;

  const pairs = cookieHeader.split(";");
  let rawValue: string | null = null;
  for (const part of pairs) {
    const eqIdx = part.indexOf("=");
    if (eqIdx < 0) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === WORKOS_COOKIE_NAME) {
      rawValue = part.slice(eqIdx + 1).trim();
      break;
    }
  }
  if (!rawValue) return null;

  try {
    const decoded = decodeURIComponent(rawValue);
    const parsed = JSON.parse(decoded) as {
      id?: unknown;
      firstName?: unknown;
      lastName?: unknown;
      email?: unknown;
    };
    const first = typeof parsed.firstName === "string" ? parsed.firstName.trim() : "";
    const last = typeof parsed.lastName === "string" ? parsed.lastName.trim() : "";
    const fullName = [first, last].filter(Boolean).join(" ").trim();
    if (fullName) return fullName;

    const email = typeof parsed.email === "string" ? parsed.email.trim() : "";
    if (email) return email;

    const id = typeof parsed.id === "string" ? parsed.id.trim() : "";
    return id || null;
  } catch {
    return null;
  }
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
