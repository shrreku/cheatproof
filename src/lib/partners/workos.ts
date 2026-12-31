import crypto from "node:crypto";
import { WorkOS } from "@workos-inc/node";

export const WORKOS_COOKIE_NAME = "cheatproof_workos_user";

export interface WorkOSSessionPayload {
  id: string;
  firstName?: string | null;
  lastName?: string | null;
  email?: string | null;
}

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

function getWorkOSCookieSecret(): string | null {
  return (
    process.env.WORKOS_COOKIE_SECRET?.trim() ||
    process.env.WORKOS_COOKIE_PASSWORD?.trim() ||
    process.env.WORKOS_API_KEY?.trim() ||
    null
  );
}

/**
 * Sign a WorkOS session cookie payload using HMAC-SHA256.
 * Format: `<base64url(json)>.<hex-hmac-sha256>`.
 */
export function signWorkOSSessionCookie(payload: WorkOSSessionPayload): string {
  const secret = getWorkOSCookieSecret();
  if (!secret) {
    throw new Error(
      "WorkOS session cookie signing secret is not configured (set WORKOS_COOKIE_SECRET, WORKOS_COOKIE_PASSWORD, or WORKOS_API_KEY)."
    );
  }
  const encodedPayload = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const signature = crypto
    .createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("hex");
  return `${encodedPayload}.${signature}`;
}

/**
 * Verify an HMAC-SHA256 signed WorkOS session cookie using constant-time comparison.
 * Unsigned raw JSON cookies, malformed cookies, invalid signatures, or unconfigured
 * secrets always return `null`.
 */
export function verifyWorkOSSessionCookie(raw: string): WorkOSSessionPayload | null {
  const secret = getWorkOSCookieSecret();
  if (!secret) return null;

  let token = raw.trim();
  if (!token) return null;
  if (token.includes("%")) {
    try {
      token = decodeURIComponent(token);
    } catch {
      return null;
    }
  }

  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0 || dotIdx !== token.lastIndexOf(".")) {
    return null;
  }

  const encodedPayload = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!/^[A-Za-z0-9_-]+$/.test(encodedPayload) || !/^[0-9a-f]{64}$/i.test(providedSig)) {
    return null;
  }

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(encodedPayload)
    .digest("hex");

  const providedBuf = Buffer.from(providedSig.toLowerCase(), "hex");
  const expectedBuf = Buffer.from(expectedSig, "hex");
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const decoded = Buffer.from(encodedPayload, "base64url").toString("utf-8");
    const parsed = JSON.parse(decoded) as Record<string, unknown>;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof parsed.id !== "string" ||
      !parsed.id.trim()
    ) {
      return null;
    }
    return {
      id: parsed.id,
      firstName: typeof parsed.firstName === "string" ? parsed.firstName : null,
      lastName: typeof parsed.lastName === "string" ? parsed.lastName : null,
      email: typeof parsed.email === "string" ? parsed.email : null,
    };
  } catch {
    return null;
  }
}

/**
 * Parse and cryptographically verify the optional `cheatproof_workos_user`
 * session cookie from an incoming HTTP Request. Unsigned raw JSON cookies,
 * malformed values, or invalid HMAC signatures always return `null`.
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

  const parsed = verifyWorkOSSessionCookie(rawValue);
  if (!parsed) return null;

  const first = typeof parsed.firstName === "string" ? parsed.firstName.trim() : "";
  const last = typeof parsed.lastName === "string" ? parsed.lastName.trim() : "";
  const fullName = [first, last].filter(Boolean).join(" ").trim();
  if (fullName) return fullName;

  const email = typeof parsed.email === "string" ? parsed.email.trim() : "";
  if (email) return email;

  const id = typeof parsed.id === "string" ? parsed.id.trim() : "";
  return id || null;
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
