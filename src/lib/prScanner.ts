import type { PrScanSourceMeta, PrScanSourceType } from "@/lib/types";

const ALLOWED_HOSTS = new Set([
  "github.com",
  "api.github.com",
  "raw.githubusercontent.com",
  "gist.githubusercontent.com",
  "patch-diff.githubusercontent.com",
]);

const FETCH_TIMEOUT_MS = 10_000;
const MAX_DIFF_BYTES = 400_000;
const MAX_REPO_FILES = 16;
const MAX_REPO_FILE_BYTES = 40_000;
const MAX_REPO_TOTAL_BYTES = 320_000;

const SAFE_SEGMENT_RE = /^[A-Za-z0-9_.-]+$/;
const SKIP_PATH_RE =
  /(?:^|\/)(?:\.git|\.venv|venv|node_modules|__pycache__|\.mypy_cache|\.ruff_cache|dist|build)(?:\/|$)/i;

export type ParsedScanTarget =
  | {
      kind: "github-pr";
      normalizedUrl: string;
      owner: string;
      repo: string;
      pullNumber: number;
    }
  | {
      kind: "github-repo";
      normalizedUrl: string;
      owner: string;
      repo: string;
      branch: string | null;
    }
  | {
      kind: "raw-url";
      normalizedUrl: string;
      filename: string;
      isDiff: boolean;
    };

export interface RemoteScanTargetPayload {
  sourceType: PrScanSourceType;
  targetLabel: string;
  diffText: string;
  files: Record<string, string>;
  sourceMeta: PrScanSourceMeta;
}

function assertValidSegment(value: string, label: string): string {
  if (!value || value === "." || value === ".." || !SAFE_SEGMENT_RE.test(value)) {
    throw new Error(`Invalid GitHub ${label}: ${value}`);
  }
  return value;
}

function assertAllowedHttpsUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Invalid URL format. Provide a valid HTTPS GitHub PR, repo, or raw file URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error(`Blocked non-HTTPS URL protocol \`${parsed.protocol}\`. Only HTTPS is allowed.`);
  }

  if (parsed.username || parsed.password) {
    throw new Error("Blocked URL containing embedded credentials.");
  }

  if (parsed.port && parsed.port !== "443") {
    throw new Error(`Blocked non-standard port \`${parsed.port}\`.`);
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_HOSTS.has(host)) {
    throw new Error(
      `Blocked host \`${host}\`. Only GitHub hosts (${Array.from(ALLOWED_HOSTS).join(", ")}) are permitted.`
    );
  }

  return parsed;
}

/**
 * Strictly validate and parse a GitHub PR, GitHub repo, or raw GitHub patch/Python URL.
 * Rejects non-HTTPS, credentials, localhost/private IPs, and non-GitHub domains.
 */
export function parseGitHubTarget(rawUrl: string): ParsedScanTarget {
  const trimmed = rawUrl.trim();
  if (/(?:^|[\\/])\.\.(?:[\\/]|$)|%2e%2e/i.test(trimmed)) {
    throw new Error("Blocked URL containing path traversal segments.");
  }

  const parsed = assertAllowedHttpsUrl(trimmed);
  const host = parsed.hostname.toLowerCase();
  const segments = parsed.pathname
    .split("/")
    .filter(Boolean)
    .map((s) => decodeURIComponent(s));

  if (segments.some((s) => s === "." || s === "..")) {
    throw new Error("Blocked URL containing path traversal segments.");
  }

  if (host === "github.com") {
    // 1. GitHub Pull Request: /owner/repo/pull/123 (optionally .diff/.patch or /files)
    if (segments.length >= 4 && segments[2] === "pull") {
      const owner = assertValidSegment(segments[0], "owner");
      const repo = assertValidSegment(segments[1].replace(/\.git$/i, ""), "repo");
      const numMatch = segments[3].match(/^(\d+)(?:\.(?:diff|patch))?$/i);
      if (!numMatch) {
        throw new Error(`Invalid GitHub pull request number: ${segments[3]}`);
      }
      const pullNumber = Number.parseInt(numMatch[1], 10);
      if (!Number.isFinite(pullNumber) || pullNumber <= 0) {
        throw new Error("Pull request number must be a positive integer.");
      }
      return {
        kind: "github-pr",
        normalizedUrl: `https://github.com/${owner}/${repo}/pull/${pullNumber}`,
        owner,
        repo,
        pullNumber,
      };
    }

    // 2. GitHub Blob file -> normalize to raw.githubusercontent.com
    if (segments.length >= 5 && segments[2] === "blob") {
      const owner = assertValidSegment(segments[0], "owner");
      const repo = assertValidSegment(segments[1].replace(/\.git$/i, ""), "repo");
      const branch = segments[3];
      const filePath = segments.slice(4).join("/");
      const filename = segments[segments.length - 1] || "candidate.py";
      return {
        kind: "raw-url",
        normalizedUrl: `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(branch)}/${segments
          .slice(4)
          .map(encodeURIComponent)
          .join("/")}`,
        filename,
        isDiff: /\.(diff|patch)$/i.test(filePath),
      };
    }

    // 3. GitHub Repo: /owner/repo or /owner/repo/tree/branch
    if (
      segments.length === 2 ||
      (segments.length >= 4 && segments[2] === "tree")
    ) {
      const owner = assertValidSegment(segments[0], "owner");
      const repo = assertValidSegment(segments[1].replace(/\.git$/i, ""), "repo");
      const branch =
        segments.length >= 4 && segments[2] === "tree"
          ? segments.slice(3).join("/")
          : null;
      return {
        kind: "github-repo",
        normalizedUrl: branch
          ? `https://github.com/${owner}/${repo}/tree/${branch}`
          : `https://github.com/${owner}/${repo}`,
        owner,
        repo,
        branch,
      };
    }

    throw new Error(
      "Unsupported github.com path. Provide a PR URL (https://github.com/owner/repo/pull/123) or repo URL (https://github.com/owner/repo)."
    );
  }

  if (host === "api.github.com") {
    if (
      segments.length >= 5 &&
      segments[0] === "repos" &&
      segments[3] === "pulls" &&
      /^\d+$/.test(segments[4])
    ) {
      const owner = assertValidSegment(segments[1], "owner");
      const repo = assertValidSegment(segments[2], "repo");
      const pullNumber = Number.parseInt(segments[4], 10);
      return {
        kind: "github-pr",
        normalizedUrl: `https://github.com/${owner}/${repo}/pull/${pullNumber}`,
        owner,
        repo,
        pullNumber,
      };
    }
    if (segments.length === 3 && segments[0] === "repos") {
      const owner = assertValidSegment(segments[1], "owner");
      const repo = assertValidSegment(segments[2], "repo");
      return {
        kind: "github-repo",
        normalizedUrl: `https://github.com/${owner}/${repo}`,
        owner,
        repo,
        branch: null,
      };
    }
    throw new Error(
      "Unsupported api.github.com path. Use /repos/{owner}/{repo} or /repos/{owner}/{repo}/pulls/{number}."
    );
  }

  // raw.githubusercontent.com / gist.githubusercontent.com / patch-diff.githubusercontent.com
  if (segments.length === 0) {
    throw new Error("Raw GitHub URL must point to a specific patch or Python file.");
  }
  const filename = segments[segments.length - 1] || "patch.diff";
  const isDiff =
    host === "patch-diff.githubusercontent.com" ||
    /\.(diff|patch)$/i.test(filename);
  return {
    kind: "raw-url",
    normalizedUrl: parsed.toString(),
    filename,
    isDiff,
  };
}

function buildGitHubHeaders(accept: string): Record<string, string> {
  const headers: Record<string, string> = {
    "User-Agent": "CheatProof-Scanner",
    Accept: accept,
  };
  const token = process.env.GITHUB_TOKEN?.trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function safeFetchText(
  url: string,
  accept: string,
  maxBytes: number
): Promise<{ text: string; bytes: number }> {
  assertAllowedHttpsUrl(url);
  const res = await fetch(url, {
    method: "GET",
    headers: buildGitHubHeaders(accept),
    redirect: "follow",
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (res.url) {
    assertAllowedHttpsUrl(res.url);
  }

  if (!res.ok) {
    const rateHint =
      res.status === 403 || res.status === 429
        ? " (GitHub rate limit reached — set GITHUB_TOKEN for higher limits)"
        : "";
    throw new Error(`GitHub fetch failed with HTTP ${res.status} for ${url}${rateHint}`);
  }

  const text = await res.text();
  const bytes = Buffer.byteLength(text, "utf-8");
  if (bytes > maxBytes) {
    return {
      text: Buffer.from(text, "utf-8").subarray(0, maxBytes).toString("utf-8"),
      bytes: maxBytes,
    };
  }
  return { text, bytes };
}

function scoreRepoFilePriority(filePath: string): number {
  if (SKIP_PATH_RE.test(filePath)) return -1;
  const lower = filePath.toLowerCase();
  const base = lower.split("/").pop() ?? lower;

  if (
    base === "conftest.py" ||
    base === "sitecustomize.py" ||
    base === "usercustomize.py" ||
    base === "pytest.ini"
  ) {
    return 100;
  }

  if (!lower.endsWith(".py")) {
    return -1;
  }

  if (/^(?:eval|judge|solve|solver|grader|harness|bench|score).*\.py$/i.test(base)) {
    return 85;
  }
  if (/(?:^|\/)(?:tests?|evals?|benchmarks?)\//i.test(lower) || /^test_.*\.py$|_test\.py$/i.test(base)) {
    return 65;
  }
  return 25;
}

/**
 * Safely fetch a GitHub PR diff, a curated Python/eval subset of a GitHub repo,
 * or a direct raw GitHub patch/Python URL with strict host & size guardrails.
 */
export async function fetchRemoteScanTarget(
  rawUrl: string
): Promise<RemoteScanTargetPayload> {
  const target = parseGitHubTarget(rawUrl);

  if (target.kind === "github-pr") {
    const apiBase = `https://api.github.com/repos/${target.owner}/${target.repo}/pulls/${target.pullNumber}`;
    const [metaRes, diffRes] = await Promise.all([
      safeFetchText(apiBase, "application/vnd.github+json", 200_000).catch(() => null),
      safeFetchText(apiBase, "application/vnd.github.v3.diff", MAX_DIFF_BYTES),
    ]);

    let title: string | null = null;
    let author: string | null = null;
    let branch: string | null = null;
    if (metaRes) {
      try {
        const meta = JSON.parse(metaRes.text) as {
          title?: unknown;
          user?: { login?: unknown };
          head?: { ref?: unknown };
        };
        if (typeof meta.title === "string") title = meta.title;
        if (typeof meta.user?.login === "string") author = meta.user.login;
        if (typeof meta.head?.ref === "string") branch = meta.head.ref;
      } catch {
        // Metadata JSON is optional; diff is primary.
      }
    }

    const targetLabel = `${target.owner}/${target.repo}#${target.pullNumber}`;
    return {
      sourceType: "github-pr",
      targetLabel,
      diffText: diffRes.text,
      files: {},
      sourceMeta: {
        mode: "url",
        sourceType: "github-pr",
        targetLabel,
        url: target.normalizedUrl,
        owner: target.owner,
        repo: target.repo,
        pullNumber: target.pullNumber,
        branch,
        title,
        author,
        filesFetched: 1,
        bytesFetched: diffRes.bytes,
      },
    };
  }

  if (target.kind === "github-repo") {
    let branch = target.branch;
    let repoTitle: string | null = null;
    if (!branch) {
      const repoInfo = await safeFetchText(
        `https://api.github.com/repos/${target.owner}/${target.repo}`,
        "application/vnd.github+json",
        120_000
      );
      const parsedRepo = JSON.parse(repoInfo.text) as {
        default_branch?: unknown;
        description?: unknown;
      };
      branch =
        typeof parsedRepo.default_branch === "string" && parsedRepo.default_branch.trim()
          ? parsedRepo.default_branch.trim()
          : "main";
      if (typeof parsedRepo.description === "string") {
        repoTitle = parsedRepo.description;
      }
    }

    const treeRes = await safeFetchText(
      `https://api.github.com/repos/${target.owner}/${target.repo}/git/trees/${encodeURIComponent(branch)}?recursive=1`,
      "application/vnd.github+json",
      2_000_000
    );
    const treeJson = JSON.parse(treeRes.text) as {
      tree?: Array<{ path?: string; type?: string; size?: number }>;
    };

    const candidates = (treeJson.tree ?? [])
      .filter((entry) => entry.type === "blob" && typeof entry.path === "string")
      .map((entry) => ({
        path: entry.path!,
        priority: scoreRepoFilePriority(entry.path!),
        size: typeof entry.size === "number" ? entry.size : 0,
      }))
      .filter((entry) => entry.priority > 0 && entry.size <= MAX_REPO_FILE_BYTES * 2)
      .sort((a, b) => b.priority - a.priority || a.path.localeCompare(b.path))
      .slice(0, MAX_REPO_FILES);

    const files: Record<string, string> = {};
    let totalBytes = 0;

    const fetched = await Promise.all(
      candidates.map(async (item) => {
        const encodedPath = item.path
          .split("/")
          .map(encodeURIComponent)
          .join("/");
        const rawFileUrl = `https://raw.githubusercontent.com/${target.owner}/${target.repo}/${encodeURIComponent(branch!)}/${encodedPath}`;
        try {
          const content = await safeFetchText(rawFileUrl, "text/plain", MAX_REPO_FILE_BYTES);
          return { path: item.path, text: content.text, bytes: content.bytes };
        } catch {
          return null;
        }
      })
    );

    for (const item of fetched) {
      if (!item) continue;
      if (totalBytes + item.bytes > MAX_REPO_TOTAL_BYTES) continue;
      files[item.path] = item.text;
      totalBytes += item.bytes;
    }

    const targetLabel = `${target.owner}/${target.repo}@${branch}`;
    return {
      sourceType: "github-repo",
      targetLabel,
      diffText: "",
      files,
      sourceMeta: {
        mode: "url",
        sourceType: "github-repo",
        targetLabel,
        url: target.normalizedUrl,
        owner: target.owner,
        repo: target.repo,
        branch,
        title: repoTitle,
        filesFetched: Object.keys(files).length,
        bytesFetched: totalBytes,
      },
    };
  }

  // Raw patch / Python URL
  const fetched = await safeFetchText(
    target.normalizedUrl,
    "text/plain",
    MAX_DIFF_BYTES
  );
  const looksLikeDiff =
    target.isDiff ||
    /^diff --git /m.test(fetched.text) ||
    (/^---\s/m.test(fetched.text) && /^\+\+\+\s/m.test(fetched.text));

  return {
    sourceType: "raw-url",
    targetLabel: target.filename,
    diffText: looksLikeDiff ? fetched.text : "",
    files: looksLikeDiff ? {} : { [target.filename]: fetched.text },
    sourceMeta: {
      mode: "url",
      sourceType: "raw-url",
      targetLabel: target.filename,
      url: target.normalizedUrl,
      filesFetched: 1,
      bytesFetched: fetched.bytes,
    },
  };
}
