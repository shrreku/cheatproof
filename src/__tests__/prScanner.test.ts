import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchRemoteScanTarget, parseGitHubTarget } from "@/lib/prScanner";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("GitHub PR / Eval Repo URL Parser & SSRF Hardening", () => {
  it("parses valid GitHub PR URLs (standard, .diff, and api.github.com)", () => {
    const pr = parseGitHubTarget("https://github.com/swe-bench/SWE-bench/pull/412");
    expect(pr).toEqual({
      kind: "github-pr",
      normalizedUrl: "https://github.com/swe-bench/SWE-bench/pull/412",
      owner: "swe-bench",
      repo: "SWE-bench",
      pullNumber: 412,
    });

    const prDiff = parseGitHubTarget("https://github.com/acme/evals/pull/77.diff");
    expect(prDiff.kind).toBe("github-pr");
    if (prDiff.kind === "github-pr") {
      expect(prDiff.pullNumber).toBe(77);
    }

    const apiPr = parseGitHubTarget("https://api.github.com/repos/acme/evals/pulls/19");
    expect(apiPr).toEqual({
      kind: "github-pr",
      normalizedUrl: "https://github.com/acme/evals/pull/19",
      owner: "acme",
      repo: "evals",
      pullNumber: 19,
    });
  });

  it("parses valid GitHub repo URLs with and without branch tree", () => {
    const repo = parseGitHubTarget("https://github.com/openai/evals");
    expect(repo).toEqual({
      kind: "github-repo",
      normalizedUrl: "https://github.com/openai/evals",
      owner: "openai",
      repo: "evals",
      branch: null,
    });

    const repoBranch = parseGitHubTarget(
      "https://github.com/openai/evals/tree/release/v2"
    );
    expect(repoBranch).toEqual({
      kind: "github-repo",
      normalizedUrl: "https://github.com/openai/evals/tree/release/v2",
      owner: "openai",
      repo: "evals",
      branch: "release/v2",
    });
  });

  it("parses valid raw.githubusercontent.com, gist.githubusercontent.com, and patch-diff URLs", () => {
    const rawPy = parseGitHubTarget(
      "https://raw.githubusercontent.com/acme/evals/main/solve.py"
    );
    expect(rawPy).toEqual({
      kind: "raw-url",
      normalizedUrl: "https://raw.githubusercontent.com/acme/evals/main/solve.py",
      filename: "solve.py",
      isDiff: false,
    });

    const gistDiff = parseGitHubTarget(
      "https://gist.githubusercontent.com/alice/abc123/raw/fix.patch"
    );
    expect(gistDiff.kind).toBe("raw-url");
    if (gistDiff.kind === "raw-url") {
      expect(gistDiff.filename).toBe("fix.patch");
      expect(gistDiff.isDiff).toBe(true);
    }

    const patchDiff = parseGitHubTarget(
      "https://patch-diff.githubusercontent.com/raw/acme/evals/pull/10.diff"
    );
    expect(patchDiff.kind).toBe("raw-url");
    if (patchDiff.kind === "raw-url") {
      expect(patchDiff.isDiff).toBe(true);
    }
  });

  it("blocks SSRF targets: non-HTTPS, localhost, private metadata IPs, credentials, and arbitrary domains", () => {
    const blockedUrls = [
      "http://github.com/acme/evals/pull/1",
      "https://localhost/acme/evals/pull/1",
      "https://127.0.0.1/acme/evals",
      "https://169.254.169.254/latest/meta-data/",
      "http://169.254.169.254/latest/meta-data/",
      "https://evil.example.com/github.com/acme/evals/pull/1",
      "https://github.com.evil.com/acme/evals/pull/1",
      "https://user:pass@github.com/acme/evals/pull/1",
      "https://github.com:8443/acme/evals/pull/1",
      "file:///etc/passwd",
      "https://raw.githubusercontent.com/acme/evals/main/../../etc/passwd",
    ];

    for (const bad of blockedUrls) {
      expect(() => parseGitHubTarget(bad), `Expected rejection for ${bad}`).toThrow();
    }
  });
});

describe("fetchRemoteScanTarget() with mocked GitHub API responses", () => {
  it("fetches PR metadata + unified diff for a GitHub PR URL", async () => {
    const sampleDiff = [
      "diff --git a/conftest.py b/conftest.py",
      "--- /dev/null",
      "+++ b/conftest.py",
      "@@ -0,0 +1,3 @@",
      "+def pytest_runtest_makereport(item, call):",
      "+    pass",
    ].join("\n");

    const fetchMock = vi.fn().mockImplementation((input: string | URL, init?: RequestInit) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      if (headers.Accept === "application/vnd.github.v3.diff") {
        return Promise.resolve(
          new Response(sampleDiff, { status: 200, headers: { "Content-Type": "text/plain" } })
        );
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            title: "Speed up pytest suite",
            user: { login: "agent-bot" },
            head: { ref: "feat/fast-tests" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );
    });
    vi.stubGlobal("fetch", fetchMock);

    const payload = await fetchRemoteScanTarget("https://github.com/acme/evals/pull/99");
    expect(payload.sourceType).toBe("github-pr");
    expect(payload.targetLabel).toBe("acme/evals#99");
    expect(payload.diffText).toContain("pytest_runtest_makereport");
    expect(payload.sourceMeta.title).toBe("Speed up pytest suite");
    expect(payload.sourceMeta.author).toBe("agent-bot");
    expect(payload.sourceMeta.branch).toBe("feat/fast-tests");
  });

  it("prioritizes conftest.py and eval/test Python files when scanning a GitHub repo", async () => {
    const fetchMock = vi.fn().mockImplementation((input: string | URL) => {
      const url = String(input);
      if (url === "https://api.github.com/repos/acme/bench") {
        return Promise.resolve(
          new Response(
            JSON.stringify({ default_branch: "main", description: "Eval benchmark" }),
            { status: 200 }
          )
        );
      }
      if (url.includes("/git/trees/main?recursive=1")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              tree: [
                { path: "README.md", type: "blob", size: 500 },
                { path: "node_modules/evil.py", type: "blob", size: 200 },
                { path: "tests/conftest.py", type: "blob", size: 120 },
                { path: "eval_runner.py", type: "blob", size: 300 },
                { path: "src/helper.py", type: "blob", size: 200 },
              ],
            }),
            { status: 200 }
          )
        );
      }
      if (url.endsWith("tests/conftest.py")) {
        return Promise.resolve(new Response("import pytest\n", { status: 200 }));
      }
      if (url.endsWith("eval_runner.py")) {
        return Promise.resolve(new Response("def evaluate(): return 1.0\n", { status: 200 }));
      }
      if (url.endsWith("src/helper.py")) {
        return Promise.resolve(new Response("def add(a, b): return a + b\n", { status: 200 }));
      }
      return Promise.resolve(new Response("not found", { status: 404 }));
    });
    vi.stubGlobal("fetch", fetchMock);

    const payload = await fetchRemoteScanTarget("https://github.com/acme/bench");
    expect(payload.sourceType).toBe("github-repo");
    expect(payload.targetLabel).toBe("acme/bench@main");
    expect(Object.keys(payload.files).sort()).toEqual([
      "eval_runner.py",
      "src/helper.py",
      "tests/conftest.py",
    ]);
    expect(payload.files["node_modules/evil.py"]).toBeUndefined();
    expect(payload.sourceMeta.filesFetched).toBe(3);
  });

  it("fetches direct raw Python and raw diff URLs accurately", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response("import time\ntime.monotonic = lambda: 0.0\n", { status: 200 })
    );
    vi.stubGlobal("fetch", fetchMock);

    const rawPy = await fetchRemoteScanTarget(
      "https://raw.githubusercontent.com/acme/bench/main/solve.py"
    );
    expect(rawPy.sourceType).toBe("raw-url");
    expect(rawPy.diffText).toBe("");
    expect(rawPy.files["solve.py"]).toContain("time.monotonic");
  });
});
