import { NextResponse } from "next/server";

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
}

export interface RateLimitResult {
  ok: boolean;
  remaining: number;
  retryAfterSec: number;
}

const buckets = new Map<string, number[]>();
const MAX_TRACKED_KEYS = 4_096;

/**
 * Extract the client IP address from standard proxy headers, falling back to `"local"`.
 */
export function extractClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const firstHop = forwarded.split(",")[0]?.trim();
    if (firstHop) return firstHop;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local";
}

function pruneStaleKeys(now: number, maxWindowMs: number): void {
  if (buckets.size <= MAX_TRACKED_KEYS) return;
  const cutoff = now - maxWindowMs;
  for (const [key, timestamps] of buckets) {
    if (timestamps.length === 0 || timestamps[timestamps.length - 1] <= cutoff) {
      buckets.delete(key);
    }
  }
}

/**
 * Lightweight zero-dependency per-IP sliding-window rate limiter.
 */
export function checkRateLimit(
  req: Request,
  bucket: string,
  opts: RateLimitOptions
): RateLimitResult {
  const now = Date.now();
  const limit = Math.max(1, Math.floor(opts.limit));
  const windowMs = Math.max(1_000, Math.floor(opts.windowMs));
  const cutoff = now - windowMs;

  pruneStaleKeys(now, windowMs);

  const ip = extractClientIp(req);
  const key = `${bucket}:${ip}`;
  const existing = buckets.get(key) ?? [];
  const active = existing.filter((ts) => ts > cutoff);

  if (active.length >= limit) {
    buckets.set(key, active);
    const oldest = active[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return {
      ok: false,
      remaining: 0,
      retryAfterSec,
    };
  }

  active.push(now);
  buckets.set(key, active);
  return {
    ok: true,
    remaining: Math.max(0, limit - active.length),
    retryAfterSec: 0,
  };
}

/**
 * Standard HTTP 429 JSON response with `Retry-After` header.
 */
export function rateLimitResponse(retryAfterSec: number): NextResponse {
  const retry = Math.max(1, Math.ceil(retryAfterSec));
  return NextResponse.json(
    { ok: false, error: "Rate limit exceeded. Please retry shortly." },
    {
      status: 429,
      headers: { "Retry-After": String(retry) },
    }
  );
}

/**
 * Clear all in-memory rate-limit buckets (for isolated Vitest runs).
 */
export function resetRateLimitsForTest(): void {
  buckets.clear();
}
