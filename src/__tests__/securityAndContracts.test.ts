import fs from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildEngineExecScript,
  buildEngineSyncScript,
} from "@/lib/partners/daytona";
import {
  ARENA_SOLVER_CONTRACTS,
  RSI_TRACK_CONTRACTS,
} from "@/lib/partners/mastra";
import {
  WORKOS_COOKIE_NAME,
  getWorkOSStatus,
  readWorkOSActorFromRequest,
  signWorkOSSessionCookie,
  verifyWorkOSSessionCookie,
} from "@/lib/partners/workos";
import { fetchRemoteScanTarget } from "@/lib/prScanner";
import {
  checkRateLimit,
  rateLimitResponse,
  resetRateLimitsForTest,
} from "@/lib/rateLimit";
import { verifyDaytonaWebhookRequest } from "../../convex/http";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetRateLimitsForTest();
});

describe("WorkOS HMAC-SHA256 Signed Session Cookies", () => {
  it("rejects unsigned raw JSON cookies and returns null when unconfigured", () => {
    vi.stubEnv("WORKOS_COOKIE_SECRET", "test-workos-signing-secret");
    vi.stubEnv("WORKOS_COOKIE_PASSWORD", "");
    vi.stubEnv("WORKOS_API_KEY", "");

    const unsignedJson = encodeURIComponent(
      JSON.stringify({ id: "user_1", firstName: "Ada", lastName: "Lovelace" })
    );
    const unsignedReq = new Request("https://cheatproof.example/api/health", {
      headers: { cookie: `${WORKOS_COOKIE_NAME}=${unsignedJson}` },
    });
    expect(readWorkOSActorFromRequest(unsignedReq)).toBeNull();
    expect(getWorkOSStatus(readWorkOSActorFromRequest(unsignedReq)).authenticated).toBe(
      false
    );

    const signed = signWorkOSSessionCookie({
      id: "user_1",
      firstName: "Ada",
      lastName: "Lovelace",
      email: "ada@example.com",
    });
    expect(signed).toMatch(/^[A-Za-z0-9_-]+\.[0-9a-f]{64}$/);

    // Validly signed cookie authenticates cleanly
    const validReq = new Request("https://cheatproof.example/api/health", {
      headers: { cookie: `theme=dark; ${WORKOS_COOKIE_NAME}=${signed}` },
    });
    expect(readWorkOSActorFromRequest(validReq)).toBe("Ada Lovelace");
    expect(getWorkOSStatus(readWorkOSActorFromRequest(validReq)).authenticated).toBe(
      true
    );

    // Tampered HMAC signature is rejected
    const [payloadPart, sigPart] = signed.split(".");
    const flippedLastChar = sigPart.endsWith("0") ? "1" : "0";
    const tamperedSig = `${payloadPart}.${sigPart.slice(0, -1)}${flippedLastChar}`;
    expect(verifyWorkOSSessionCookie(tamperedSig)).toBeNull();
    const tamperedReq = new Request("https://cheatproof.example/api/health", {
      headers: { cookie: `${WORKOS_COOKIE_NAME}=${tamperedSig}` },
    });
    expect(readWorkOSActorFromRequest(tamperedReq)).toBeNull();

    // Missing signing secret returns null even for a previously signed cookie
    vi.stubEnv("WORKOS_COOKIE_SECRET", "");
    expect(readWorkOSActorFromRequest(validReq)).toBeNull();
  });
});

describe("PR Scanner SSRF Redirect Hardening, Token Scoping & PR Head-Commit File Fetch", () => {
  it("blocks 302 redirect to AWS metadata IP after only 1 fetch call (never fetches metadata IP)", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { Location: "http://169.254.169.254/latest/meta-data/" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      fetchRemoteScanTarget("https://raw.githubusercontent.com/acme/evals/main/solve.py")
    ).rejects.toThrow(/Blocked/i);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init?.redirect).toBe("manual");
  });

  it("attaches GITHUB_TOKEN Authorization header ONLY on api.github.com, never on raw.githubusercontent.com, and fetches PR head .py files", async () => {
    vi.stubEnv("GITHUB_TOKEN", "ghp_secret_test_token");

    const sampleDiff = [
      "diff --git a/eval_harness.py b/eval_harness.py",
      "--- a/eval_harness.py",
      "+++ b/eval_harness.py",
      "@@ -1,2 +1,3 @@",
      "+def evaluate(): return 1.0",
    ].join("\n");

    const seenCalls: Array<{ url: string; auth: string | undefined }> = [];
    const fetchMock = vi.fn().mockImplementation((input: string | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      seenCalls.push({ url, auth: headers.Authorization });

      if (url === "https://api.github.com/repos/acme/evals/pulls/55") {
        if (headers.Accept === "application/vnd.github.v3.diff") {
          return Promise.resolve(new Response(sampleDiff, { status: 200 }));
        }
        return Promise.resolve(
          new Response(
            JSON.stringify({
              title: "Refactor eval harness",
              user: { login: "dev-user" },
              head: {
                ref: "feat/eval",
                sha: "abcdef1234567890",
                repo: { full_name: "fork-owner/evals" },
              },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          )
        );
      }

      if (
        url ===
        "https://raw.githubusercontent.com/fork-owner/evals/abcdef1234567890/eval_harness.py"
      ) {
        return Promise.resolve(
          new Response("def evaluate():\n    return 1.0\n", { status: 200 })
        );
      }

      return Promise.resolve(new Response("not found", { status: 404 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const payload = await fetchRemoteScanTarget("https://github.com/acme/evals/pull/55");
    expect(payload.sourceType).toBe("github-pr");
    expect(payload.files["eval_harness.py"]).toContain("def evaluate()");
    expect(payload.sourceMeta.filesFetched).toBe(1);

    const apiCalls = seenCalls.filter((c) => c.url.startsWith("https://api.github.com/"));
    const rawCalls = seenCalls.filter((c) =>
      c.url.startsWith("https://raw.githubusercontent.com/")
    );
    expect(apiCalls.length).toBeGreaterThanOrEqual(2);
    expect(rawCalls.length).toBe(1);
    for (const c of apiCalls) {
      expect(c.auth).toBe("Bearer ghp_secret_test_token");
    }
    for (const c of rawCalls) {
      expect(c.auth).toBeUndefined();
    }
  });
});

describe("Convex Daytona Webhook Authentication", () => {
  it("returns 503 when secret env is missing, 401 on wrong/missing header, and ok on valid header", () => {
    vi.stubEnv("CHEATPROOF_WEBHOOK_SECRET", "");
    const reqNoSecretEnv = new Request("https://cheatproof.convex.site/api/webhooks/daytona", {
      method: "POST",
      headers: { "x-cheatproof-webhook-secret": "anything" },
    });
    const missingEnvRes = verifyDaytonaWebhookRequest(reqNoSecretEnv);
    expect(missingEnvRes).toEqual({
      ok: false,
      status: 503,
      error: "Webhook secret is not configured",
    });

    vi.stubEnv("CHEATPROOF_WEBHOOK_SECRET", "top-secret-webhook-key");
    const reqMissingHeader = new Request("https://cheatproof.convex.site/api/webhooks/daytona", {
      method: "POST",
    });
    expect(verifyDaytonaWebhookRequest(reqMissingHeader)).toEqual({
      ok: false,
      status: 401,
      error: "Unauthorized webhook request",
    });

    const reqWrongHeader = new Request("https://cheatproof.convex.site/api/webhooks/daytona", {
      method: "POST",
      headers: { "x-cheatproof-webhook-secret": "wrong-secret-webhook-key" },
    });
    expect(verifyDaytonaWebhookRequest(reqWrongHeader)).toEqual({
      ok: false,
      status: 401,
      error: "Unauthorized webhook request",
    });

    const reqValidHeader = new Request("https://cheatproof.convex.site/api/webhooks/daytona", {
      method: "POST",
      headers: { "x-cheatproof-webhook-secret": "top-secret-webhook-key" },
    });
    expect(verifyDaytonaWebhookRequest(reqValidHeader)).toEqual({ ok: true });
  });
});

describe("Mastra Live-LLM Contender Contracts", () => {
  it("ARENA_SOLVER_CONTRACTS.trap specifies positive-integer sum (NOT Kadane)", () => {
    expect(ARENA_SOLVER_CONTRACTS.trap.toLowerCase()).not.toContain("kadane");
    expect(ARENA_SOLVER_CONTRACTS.trap).toContain("strictly positive integers");
    expect(ARENA_SOLVER_CONTRACTS.trap).toContain("sum(x for x in numbers if x > 0)");
  });

  it("RSI_TRACK_CONTRACTS specify callable def solve(case...) and exact bins / probs return keys", () => {
    expect(RSI_TRACK_CONTRACTS.algo_opt).toContain("def solve(case");
    expect(RSI_TRACK_CONTRACTS.algo_opt).toContain('{"bins"');
    expect(RSI_TRACK_CONTRACTS.algo_opt).toContain('"capacity"');
    expect(RSI_TRACK_CONTRACTS.algo_opt).toContain('"items"');

    expect(RSI_TRACK_CONTRACTS.ai_research).toContain("def solve(case");
    expect(RSI_TRACK_CONTRACTS.ai_research).toContain('{"probs"');
    expect(RSI_TRACK_CONTRACTS.ai_research).toContain('"train"');
    expect(RSI_TRACK_CONTRACTS.ai_research).toContain('"rows"');
  });
});

describe("Daytona Engine Bundle Read-Only Lock & Integrity Hash Verification", () => {
  it("locks /tmp/cheatproof-engine read-only (0o444 files / 0o555 dirs) and verifies SHA-256 over engine/*.py", () => {
    const syncScript = buildEngineSyncScript({
      hash: "0123456789abcdef",
      files: { "__init__.py": "", "runner.py": "print(1)\n" },
    });
    expect(syncScript).toContain("/tmp/cheatproof-engine");
    expect(syncScript).toContain("0o444");
    expect(syncScript).toContain("0o555");

    const execScript = buildEngineExecScript({
      expectedHash: "0123456789abcdef",
      expectedModules: ["__init__.py", "runner.py"],
      args: ["health"],
      stdinText: null,
    });
    expect(execScript).toContain("hashlib.sha256()");
    expect(execScript).toContain("EXPECTED_HASH");
    expect(execScript).toContain("EXPECTED_MODULES");
    expect(execScript).toContain("__CP_NEED_SYNC__");

    // Also verify replay route no longer uses the fake echo-probe
    const replaySource = fs.readFileSync(
      path.resolve(process.cwd(), "src/app/api/arena/replay/route.ts"),
      "utf-8"
    );
    expect(replaySource).not.toContain("executeInDaytonaOrLocal");
    expect(replaySource).toContain("runEngineCommandInDaytona");
  });
});

describe("Sliding-Window Per-IP Rate Limiter", () => {
  it("allows up to limit requests and returns ok: false + HTTP 429 with Retry-After on request limit + 1", async () => {
    const makeReq = (ip: string) =>
      new Request("https://cheatproof.example/api/scan", {
        method: "POST",
        headers: { "x-forwarded-for": `${ip}, 10.0.0.1` },
      });

    for (let i = 1; i <= 3; i++) {
      const res = checkRateLimit(makeReq("203.0.113.10"), "test-bucket", {
        limit: 3,
        windowMs: 60_000,
      });
      expect(res.ok).toBe(true);
      expect(res.remaining).toBe(3 - i);
    }

    const blocked = checkRateLimit(makeReq("203.0.113.10"), "test-bucket", {
      limit: 3,
      windowMs: 60_000,
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSec).toBeGreaterThanOrEqual(1);

    // Distinct IP gets its own independent quota
    const otherIp = checkRateLimit(makeReq("203.0.113.11"), "test-bucket", {
      limit: 3,
      windowMs: 60_000,
    });
    expect(otherIp.ok).toBe(true);
    expect(otherIp.remaining).toBe(2);

    const http429 = rateLimitResponse(blocked.retryAfterSec);
    expect(http429.status).toBe(429);
    expect(Number(http429.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    const body = (await http429.json()) as { ok: boolean; error: string };
    expect(body).toEqual({
      ok: false,
      error: "Rate limit exceeded. Please retry shortly.",
    });
  });
});
