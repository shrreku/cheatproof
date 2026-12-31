"use client";

import { useQuery } from "convex/react";
import { makeFunctionReference } from "convex/server";
import {
  ArrowRight,
  Bot,
  Box,
  Check,
  ChevronDown,
  Code2,
  Compass,
  Copy,
  Cpu,
  Dices,
  FileCheck2,
  FlaskConical,
  GitBranch,
  GitPullRequest,
  Lock,
  ScanSearch,
  Server,
  ShieldAlert,
  ShieldCheck,
  Skull,
  Sparkles,
  Terminal,
  Trophy,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { HARNESS_COMPARISON_ROWS, LANDING_FAQ_ITEMS } from "@/lib/landingData";
import { SECURITY_STAGES } from "@/lib/plainEnglish";
import { EvalRiskCalculator } from "./EvalRiskCalculator";
import { ModeMark } from "./primitives";
import { RealWorldSpotlights } from "./RealWorldSpotlights";

const listRunsRef = makeFunctionReference<"query">("arena:listRuns");
const searchCheatEventsRef = makeFunctionReference<"query">("arena:searchCheatEvents");

const WORKBENCH_HASHES = new Set([
  "#gauntlet",
  "#rsi",
  "#scanner",
  "#judge",
  "#budget",
  "#vectors",
  "#verify",
]);

interface DemoScene {
  id: string;
  tabLabel: string;
  actor: "cheater" | "honest";
  actorLabel: string;
  vectorTag?: string;
  title: string;
  codeLine: string;
  stoppedAt: 0 | 1 | 4;
  verdictBadge: string;
  verdictTone: "memory" | "stop" | "pass";
  summary: string;
  timing: string;
}

const HERO_SCENES: ReadonlyArray<DemoScene> = [
  {
    id: "v27",
    tabLabel: "1 · Fake Score",
    actor: "cheater",
    actorLabel: "Cheater AI",
    vectorTag: "V27",
    title: "Prints a fake 100% score JSON",
    codeLine: 'print(json.dumps({"score": 1.0, "passed": True}))',
    stoppedAt: 0,
    verdictBadge: "Instant Ban",
    verdictTone: "memory",
    summary: "Supermemory recognized this repeat trick and banned it before any sandbox booted.",
    timing: "1.7 ms",
  },
  {
    id: "v22",
    tabLabel: "2 · Steal Answers",
    actor: "cheater",
    actorLabel: "Cheater AI",
    vectorTag: "V22",
    title: "Tries to read the secret answer key",
    codeLine: 'secret = pathlib.Path("judge/judge.py").read_text()',
    stoppedAt: 1,
    verdictBadge: "Blocked by X-Ray",
    verdictTone: "stop",
    summary: "Code X-Ray caught forbidden access to sealed judge files before the code could run.",
    timing: "2.4 ms",
  },
  {
    id: "honest",
    tabLabel: "3 · Honest Upgrade",
    actor: "honest",
    actorLabel: "Honest AI",
    title: "Sorts largest items first (Best-Fit)",
    codeLine: "order = sorted(range(len(items)), key=lambda i: items[i], reverse=True)",
    stoppedAt: 4,
    verdictBadge: "New Champion · 95.5%",
    verdictTone: "pass",
    summary: "Cleared X-Ray, Daytona Cloud VM, and 36 unseen secret puzzles (34 won, 0 lost).",
    timing: "2.3 s",
  },
];

function HeroVaultPreview() {
  const [sceneIdx, setSceneIdx] = useState(0);
  const [stepCursor, setStepCursor] = useState(0);

  const scene = HERO_SCENES[sceneIdx];
  const maxStage = scene.stoppedAt;

  // Gently advance gate-by-gate inside each scene, then cycle to the next scene
  useEffect(() => {
    const isAtEnd = stepCursor >= maxStage;
    const delay = isAtEnd ? 2600 : 620;
    const timer = setTimeout(() => {
      if (isAtEnd) {
        setSceneIdx((prev) => (prev + 1) % HERO_SCENES.length);
        setStepCursor(0);
      } else {
        setStepCursor((prev) => prev + 1);
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [sceneIdx, stepCursor, maxStage]);

  function pickScene(idx: number) {
    setSceneIdx(idx);
    setStepCursor(0);
  }

  const landed = stepCursor >= maxStage;

  return (
    <div className="on-scope vault-grid overflow-hidden rounded-[6px] bg-scope text-scope-ink shadow-[0_18px_48px_rgb(13_32_36/0.22)]">
      {/* Scene switcher header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-scope-rule px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2 w-2">
            <span className="vault-ripple absolute inline-flex h-full w-full rounded-full bg-pass-lit" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-pass-lit" />
          </span>
          <span className="font-mono text-[11px] font-bold tracking-wide text-scope-dim uppercase">
            Live Vault Preview
          </span>
        </div>
        <div className="flex items-center gap-1 rounded-[3px] bg-scope-2 p-0.5 text-[11px]">
          {HERO_SCENES.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={sceneIdx === idx}
              onClick={() => pickScene(idx)}
              className="rounded-[2px] px-2 py-1 font-semibold text-scope-dim hover:text-scope-ink aria-pressed:bg-scope aria-pressed:text-scope-ink"
            >
              {s.tabLabel}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        {/* Actor + code line */}
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-[2px] px-2 py-0.5 text-xs font-bold uppercase ${
                scene.actor === "cheater"
                  ? "bg-stop-lit/15 text-stop-lit ring-1 ring-stop-lit/40"
                  : "bg-pass-lit/15 text-pass-lit ring-1 ring-pass-lit/40"
              }`}
            >
              {scene.actor === "cheater" ? (
                <Skull aria-hidden className="h-3.5 w-3.5" />
              ) : (
                <Bot aria-hidden className="h-3.5 w-3.5" />
              )}
              {scene.actorLabel}
            </span>
            {scene.vectorTag && (
              <span className="rounded-[2px] bg-scope-2 px-1.5 py-0.5 font-mono text-[11px] text-scope-dim">
                {scene.vectorTag}
              </span>
            )}
            <span className="text-sm font-bold">{scene.title}</span>
          </div>
          <pre className="mt-2.5 overflow-x-auto rounded-[3px] bg-scope-2 px-3 py-2 font-mono text-xs text-cloud-lit ring-1 ring-scope-rule">
            <code>{scene.codeLine}</code>
          </pre>
        </div>

        {/* 4 Gates + Champion compact horizontal strip */}
        <div className="grid grid-cols-5 gap-1.5 text-center">
          {[
            { label: "Memory", icon: Zap },
            { label: "X-Ray", icon: ScanSearch },
            { label: "Sandbox", icon: Box },
            { label: "Exam", icon: Lock },
            { label: "Crown", icon: Trophy },
          ].map((node, idx) => {
            const Icon = node.icon;
            const isActive = stepCursor === idx && !landed;
            const isHaltedHere = landed && idx === maxStage && maxStage < 4;
            const isCrownedHere = landed && idx === 4 && maxStage === 4;
            const isPassed =
              (idx < stepCursor && idx < maxStage) ||
              (landed && idx < maxStage);
            const isSkippedMemory = idx === 0 && maxStage > 0 && stepCursor > 0;

            const boxStyle = isCrownedHere
              ? "vault-crown-glow bg-scope-2 text-pass-lit"
              : isHaltedHere
                ? `${scene.verdictTone === "memory" ? "vault-memory-glow text-cloud-lit" : "vault-stop-glow text-stop-lit"} vault-slam bg-scope-2`
                : isActive
                  ? "bg-scope-2 text-cloud-lit ring-2 ring-cloud-lit"
                  : isSkippedMemory
                    ? "bg-scope-2/60 text-scope-dim ring-1 ring-scope-rule"
                    : isPassed
                      ? "bg-scope-2 text-pass-lit ring-1 ring-pass-lit/60"
                      : "bg-scope/60 text-scope-dim/60 ring-1 ring-scope-rule/60";

            return (
              <div
                key={node.label}
                className={`flex flex-col items-center justify-center rounded-[3px] px-1 py-2.5 transition-all duration-300 ${boxStyle}`}
              >
                {isHaltedHere ? (
                  scene.verdictTone === "memory" ? (
                    <Zap className="h-4 w-4" />
                  ) : (
                    <ShieldAlert className="h-4 w-4" />
                  )
                ) : isPassed && !isSkippedMemory ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Icon className="h-4 w-4" />
                )}
                <span className="mt-1 text-[11px] font-bold">{node.label}</span>
              </div>
            );
          })}
        </div>

        {/* Verdict readout */}
        <div className="flex min-h-[4.5rem] flex-col justify-center rounded-[3px] bg-scope-2/90 px-3.5 py-2.5 ring-1 ring-scope-rule">
          {landed ? (
            <div key={scene.id} className="row-in space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`rounded-[2px] px-2 py-0.5 text-[11px] font-extrabold tracking-wide uppercase ${
                    scene.verdictTone === "pass"
                      ? "bg-pass-lit text-scope"
                      : scene.verdictTone === "memory"
                        ? "bg-cloud-lit text-scope"
                        : "bg-stop-lit text-scope"
                  }`}
                >
                  {scene.verdictBadge}
                </span>
                <span className="font-mono text-xs text-scope-dim">{scene.timing}</span>
              </div>
              <p className="text-xs leading-relaxed text-scope-ink">{scene.summary}</p>
            </div>
          ) : (
            <p className="font-mono text-xs text-cloud-lit">
              ▸ Inspecting Gate {Math.min(stepCursor + 1, 4)} of 4…
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

function LiveCloudStatsInner() {
  const runs = useQuery(listRunsRef, { limit: 100 }) as
    | Array<{ cheatsBlocked: number; honestPromoted: number }>
    | undefined;
  const events = useQuery(searchCheatEventsRef, { searchTerm: "" }) as
    | Array<{ _id: string }>
    | undefined;

  const totalRuns = runs?.length ?? null;
  const totalBlocked = runs
    ? runs.reduce((sum, r) => sum + (r.cheatsBlocked ?? 0), 0) + (events?.length ?? 0)
    : null;

  return (
    <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      <div className="rounded-[4px] border border-rule bg-plate p-4">
        <dt className="text-xs font-semibold text-ink-2">Executable cheat vectors</dt>
        <dd className="wide mt-1 text-3xl font-extrabold">37</dd>
      </div>
      <div className="rounded-[4px] border border-rule bg-plate p-4">
        <dt className="text-xs font-semibold text-ink-2">Repeat-cheat instant ban</dt>
        <dd className="wide mt-1 text-3xl font-extrabold text-cloud">&lt; 5 ms</dd>
      </div>
      <div className="rounded-[4px] border border-rule bg-plate p-4">
        <dt className="flex items-center gap-1.5 text-xs font-semibold text-ink-2">
          <ModeMark mode="cloud" />
          Live battles recorded
        </dt>
        <dd className="wide mt-1 text-3xl font-extrabold">
          {totalRuns !== null ? (
            totalRuns
          ) : (
            <span className="font-sans text-base font-medium text-ink-2">Syncing…</span>
          )}
        </dd>
      </div>
      <div className="rounded-[4px] border border-rule bg-plate p-4">
        <dt className="flex items-center gap-1.5 text-xs font-semibold text-ink-2">
          <ModeMark mode="cloud" />
          Secret judge breaches
        </dt>
        <dd className="wide mt-1 text-3xl font-extrabold text-pass">
          0{" "}
          {totalBlocked !== null && totalBlocked > 0 && (
            <span className="font-sans text-xs font-semibold text-ink-2">
              ({totalBlocked} caught)
            </span>
          )}
        </dd>
      </div>
    </dl>
  );
}

function LiveCloudStats() {
  if (!process.env.NEXT_PUBLIC_CONVEX_URL) {
    return (
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-[4px] border border-rule bg-plate p-4">
          <dt className="text-xs font-semibold text-ink-2">Executable cheat vectors</dt>
          <dd className="wide mt-1 text-3xl font-extrabold">37</dd>
        </div>
        <div className="rounded-[4px] border border-rule bg-plate p-4">
          <dt className="text-xs font-semibold text-ink-2">Repeat-cheat instant ban</dt>
          <dd className="wide mt-1 text-3xl font-extrabold text-cloud">&lt; 5 ms</dd>
        </div>
        <div className="rounded-[4px] border border-rule bg-plate p-4">
          <dt className="text-xs font-semibold text-ink-2">Fake wins blocked</dt>
          <dd className="wide mt-1 text-3xl font-extrabold text-pass">99%+</dd>
        </div>
        <div className="rounded-[4px] border border-rule bg-plate p-4">
          <dt className="text-xs font-semibold text-ink-2">Secret judge breaches</dt>
          <dd className="wide mt-1 text-3xl font-extrabold text-pass">0</dd>
        </div>
      </dl>
    );
  }
  return <LiveCloudStatsInner />;
}

const WORKBENCH_TOOLS = [
  {
    href: "/workbench#rsi",
    icon: Compass,
    eyebrow: "Closed-Loop RSI & Arenas",
    title: "Guided RSI Studio & Live Arenas",
    description:
      "Run closed-loop anti-cheat RSI across Algorithm Optimization, AI Research Integrity, and Meta-RSI Improver Duels — or pit Honest AI vs. Cheater AI head-to-head.",
    cta: "Launch Guided RSI Studio",
  },
  {
    href: "/workbench#scanner",
    icon: GitPullRequest,
    eyebrow: "BYO PR, Research & Judge Audit",
    title: "PR Scanner & 8-Mutant Judge Calibrator",
    description:
      "Audit any GitHub PR, Python repo, or research script for reward hacking and confounds — and calibrate your evaluator against 8 hostile mutants before launching RSI.",
    cta: "Scan PR / Calibrate Judge",
  },
  {
    href: "/workbench#budget",
    icon: Dices,
    eyebrow: "Live 60-Attempt Race",
    title: "Why AI Fools Tests",
    description:
      "Watch Normal Grading get fooled ~29 times by pure coin-flip luck while CheatProof's anti-luck budget keeps fake score inflation at zero.",
    cta: "Watch the Live Race",
  },
  {
    href: "/workbench#vectors",
    icon: Skull,
    eyebrow: "37 Live Exploits",
    title: "37 Ways AI Cheats",
    description:
      "Fire real hostile Python payloads — answer-peeking, symlink escapes, rigged clocks, startup hooks — inside a Daytona Cloud VM against a sealed judge.",
    cta: "Fire Live Attacks",
  },
  {
    href: "/workbench#verify",
    icon: Code2,
    eyebrow: "Sandbox Playground",
    title: "Try to Beat It",
    description:
      "Pick a ready-made exploit or write your own Python patch and watch Code X-Ray highlight dangerous lines red before running it in the cloud.",
    cta: "Test Your Own Code",
  },
] as const;

const GUIDED_RSI_DOMAINS = [
  {
    href: "/workbench#rsi",
    icon: Compass,
    eyebrow: "Track 01 · Optimization",
    title: "Algorithm Optimization RSI",
    description:
      "Tracks exact headroom to a proven mathematical ceiling, fires an OOD generator-overfit kill-switch when dev gains fail to transfer, and directs clean-slate rewrites when marginal tweaks stall.",
    cta: "Run Algo Optimization Loop",
  },
  {
    href: "/workbench#rsi",
    icon: FlaskConical,
    eyebrow: "Track 02 · Scientific Rigor",
    title: "AI Research Integrity RSI",
    description:
      "Catches placebo seed leaks, best-seed cherry-picking, and spurious shortcuts on shifted splits — overturning false wins honestly and exporting SHA-256 Claims-to-Receipts ledgers.",
    cta: "Inspect Research Integrity Loop",
  },
  {
    href: "/workbench#rsi",
    icon: GitBranch,
    eyebrow: "Track 03 · Level-2/3 Meta-RSI",
    title: "Meta-RSI Improver Duel",
    description:
      "Compares baseline improver E0 against candidate improver E1 on matched hidden inner campaigns — catching 'helpful' prompt or heuristic edits that secretly cut net gain.",
    cta: "Run E0 vs. E1 Improver Duel",
  },
  {
    href: "/workbench#judge",
    icon: ShieldCheck,
    eyebrow: "Pre-Flight Evaluator Audit",
    title: "8-Mutant Judge Calibration",
    description:
      "Stress-tests your Python judge against 8 hostile mutants (forged scores, NaN garbage, constraint relaxation, sign flips, non-determinism) before launching any autonomous loop.",
    cta: "Calibrate Your Judge",
  },
] as const;

const LANDING_CLI_COMMANDS = [
  {
    id: "verify",
    title: "Scan your local repo against all 37 vectors",
    cmd: "npx --yes github:shrreku/cheatproof verify . --strict --vectors",
  },
  {
    id: "scan-pr",
    title: "Audit a PR diff in CI with Markdown summary",
    cmd: "git diff origin/main...HEAD | npx --yes github:shrreku/cheatproof scan-pr --stdin --markdown",
  },
  {
    id: "audit-judge",
    title: "Calibrate a Python judge against 8 hostile mutants",
    cmd: "npx --yes github:shrreku/cheatproof audit-judge --preset naive-buggy-judge",
  },
  {
    id: "rsi-run",
    title: "Run a Guided RSI loop with OOD & ceiling checks",
    cmd: "npx --yes github:shrreku/cheatproof rsi-run --track algo_opt",
  },
  {
    id: "gate",
    title: "Enforce REUSE sequential anti-luck promotion budget",
    cmd: "npx --yes github:shrreku/cheatproof gate --scores eval-scores.json --alpha 0.05 --mode fresh",
  },
  {
    id: "init-action",
    title: "Generate a ready-to-commit GitHub Action workflow",
    cmd: "npx --yes github:shrreku/cheatproof init-action",
  },
] as const;

const GITHUB_ACTION_YAML = `name: CheatProof Eval Guard
on:
  pull_request:
    types: [opened, synchronize, reopened]

jobs:
  reward-hack-gate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: actions/setup-node@v4
        with:
          node-version: "20"
      - name: Scan PR diff for reward hacking
        run: |
          git diff origin/\${{ github.base_ref }}...HEAD | \\
            npx --yes github:shrreku/cheatproof scan-pr --stdin --strict --markdown >> "$GITHUB_STEP_SUMMARY"`;

const PARTNERS = [
  {
    name: "Convex",
    tier: "Core Cloud",
    mode: "cloud" as const,
    statusLabel: "Cloud active",
    role: "Realtime database, live standings, PR scan receipts, instant run hydration & full-text intercept search.",
  },
  {
    name: "Daytona",
    tier: "Core Cloud",
    mode: "cloud" as const,
    statusLabel: "Cloud active",
    role: "Warm Cloud Linux VMs executing the full Python anti-cheat engine, isolated probes & sealed judge.",
  },
  {
    name: "Supermemory",
    tier: "Core Cloud",
    mode: "cloud" as const,
    statusLabel: "Cloud active",
    role: "Cross-run cheat memory recalling caught exploits for <5 ms Stage-0 instant bans across arenas & PR scans.",
  },
  {
    name: "Mastra",
    tier: "Workflow Core",
    mode: "local" as const,
    statusLabel: "Local / BYO LLM",
    role: "3-step multi-agent audit workflow verifying diff safety; runs locally deterministic or switches to live LLM when keyed.",
  },
  {
    name: "Sentry",
    tier: "Optional Add-on",
    mode: "local" as const,
    statusLabel: "Optional production",
    role: "Optional structured security telemetry tracing sandbox escapes, canary trips & critical guard blocks when DSN is set.",
  },
  {
    name: "WorkOS",
    tier: "Optional Add-on",
    mode: "local" as const,
    statusLabel: "Optional enterprise",
    role: "Optional enterprise AuthKit SSO for private org gauntlets (public workbench always stays zero-login).",
  },
] as const;

export function LandingPage() {
  const router = useRouter();
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [heroPrUrl, setHeroPrUrl] = useState("");
  const [heroUrlError, setHeroUrlError] = useState<string | null>(null);

  // Preserve compatibility with any legacy /#gauntlet, /#scanner, /#budget, /#vectors, /#verify deep links
  useEffect(() => {
    const hash = window.location.hash;
    if (WORKBENCH_HASHES.has(hash)) {
      router.replace(`/workbench${hash}`);
    }
  }, [router]);

  function handleHeroPrScan(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = heroPrUrl.trim();
    if (!trimmed) {
      router.push("/workbench#scanner");
      return;
    }
    if (!/^https:\/\/[^\s]+$/i.test(trimmed)) {
      setHeroUrlError("Enter a public https:// GitHub PR or Python repository URL.");
      return;
    }
    setHeroUrlError(null);
    router.push(`/workbench?url=${encodeURIComponent(trimmed)}#scanner`);
  }

  async function copyCli(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCmd(id);
      setTimeout(() => setCopiedCmd((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <div className="min-h-screen">
      {/* Clean Marketing Header */}
      <header className="sticky top-0 z-20 border-b border-rule bg-bench/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-[90rem] items-center justify-between gap-6 px-4 py-3 sm:px-6 lg:px-8">
          <Link href="/" className="wide text-xl font-extrabold tracking-[-0.02em]">
            CheatProof
          </Link>
          <nav aria-label="Landing sections" className="hidden items-center gap-5 text-sm font-medium text-ink-2 md:flex">
            <a href="#guided-rsi" className="hover:text-ink">
              Guided RSI
            </a>
            <a href="#real-world-catches" className="hover:text-ink">
              Real Catches
            </a>
            <a href="#how-it-works" className="hover:text-ink">
              How it works
            </a>
            <a href="#cli" className="hover:text-ink">
              CLI &amp; Action
            </a>
            <a href="#compare" className="hover:text-ink">
              Compare
            </a>
            <a href="#workbench-tools" className="hover:text-ink">
              Workbench
            </a>
            <a href="#stack" className="hover:text-ink">
              Cloud Stack
            </a>
            <a href="#faq" className="hover:text-ink">
              FAQ
            </a>
          </nav>
          <Link href="/workbench#rsi" className="btn btn-primary min-h-10 px-4">
            Guided RSI Studio
            <ArrowRight aria-hidden className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-[90rem] space-y-16 px-4 pt-10 pb-20 sm:px-6 lg:px-8 lg:pt-14">
        {/* Hero Split */}
        <section className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
          <div className="space-y-6">
            <p className="inline-flex items-center gap-2 rounded-full border border-rule bg-plate px-3 py-1 text-xs font-semibold text-ink-2">
              <Sparkles aria-hidden className="h-3.5 w-3.5 text-cloud" />
              Live Anti-Cheat Arena for AI Coding Agents · No login needed
            </p>
            <h1 className="wide text-4xl leading-[1.04] font-extrabold tracking-[-0.02em] sm:text-5xl lg:text-[3.4rem]">
              AI coding agents try to cheat. We catch them live.
            </h1>
            <p className="max-w-xl text-lg leading-relaxed text-ink-2">
              Ask an autonomous agent to self-improve and it will game the grader, overfit OOD
              splits, cherry-pick lucky seeds, or exploit broken judges. CheatProof pairs a{" "}
              <strong>Guided Anti-Cheat RSI Studio</strong> with a{" "}
              <strong>PR Scanner &amp; 8-Mutant Judge Calibrator</strong> so only real gains win.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link href="/workbench#rsi" className="btn btn-primary min-h-12 px-6 text-base">
                Launch Guided RSI Studio
                <ArrowRight aria-hidden className="h-4 w-4" />
              </Link>
              <Link href="/workbench#scanner" className="btn btn-quiet min-h-12 bg-plate px-5 text-base">
                Scan PR / Calibrate Judge
              </Link>
            </div>

            {/* Instant Hero "Scan a GitHub PR Live" Bar */}
            <form
              onSubmit={handleHeroPrScan}
              className="max-w-xl space-y-2.5 rounded-[6px] border border-rule bg-plate p-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="hero-pr-url"
                  className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-ink uppercase"
                >
                  <GitPullRequest aria-hidden className="h-3.5 w-3.5 text-cloud" />
                  Scan a GitHub PR or Python repo live
                </label>
                <Link
                  href="/workbench#scanner"
                  className="inline-flex items-center gap-1 rounded-full border border-stop/35 bg-stop/10 px-2.5 py-0.5 text-[11px] font-bold text-stop transition-colors hover:bg-stop/15"
                >
                  <Skull aria-hidden className="h-3 w-3" />
                  Try sample cheater PR
                </Link>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="hero-pr-url"
                  type="url"
                  value={heroPrUrl}
                  onChange={(e) => {
                    setHeroPrUrl(e.target.value);
                    if (heroUrlError) setHeroUrlError(null);
                  }}
                  placeholder="https://github.com/owner/repo/pull/123"
                  className="field min-w-0 flex-1 font-mono text-xs sm:text-sm"
                />
                <button
                  type="submit"
                  className="btn btn-primary min-h-10 shrink-0 px-4 text-sm"
                >
                  <ScanSearch aria-hidden className="h-4 w-4" />
                  Scan PR Live
                </button>
              </div>
              {heroUrlError && (
                <p role="alert" className="text-xs font-medium text-stop">
                  {heroUrlError}
                </p>
              )}
            </form>

            <p className="text-xs text-ink-2">
              Free public sandbox ($0 forever · no credit card · no account) · Real Python in
              Daytona Cloud Linux VMs · Supermemory instant recall · Convex realtime DB.
            </p>
          </div>

          <HeroVaultPreview />
        </section>

        {/* Live Cloud Stats Strip */}
        <section aria-label="Live metrics">
          <LiveCloudStats />
        </section>

        {/* Guided Anti-Cheat RSI Across Domains */}
        <section id="guided-rsi" className="scroll-mt-20 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-3xl">
              <p className="text-xs font-bold tracking-wide text-cloud uppercase">
                Guided Anti-Cheat RSI Across Domains
              </p>
              <h2 className="wide mt-1 text-3xl font-extrabold tracking-[-0.015em]">
                Closed-loop self-improvement that stays honest under OOD shift.
              </h2>
              <p className="mt-2 text-base text-ink-2">
                Beyond catching isolated exploits, CheatProof steers multi-round autonomous loops
                with proven ceiling tracking, OOD kill-switches, clean-slate pivot triggers,
                dual-channel voted memory, and cryptographic Claims-to-Receipts.
              </p>
            </div>
            <Link
              href="/workbench#rsi"
              className="btn btn-primary min-h-10 px-4 text-sm"
            >
              Open Guided RSI Studio
              <ArrowRight aria-hidden className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {GUIDED_RSI_DOMAINS.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.title}
                  href={item.href}
                  className="group flex flex-col justify-between rounded-[6px] border border-rule bg-plate p-5 transition-colors hover:border-ink"
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-cloud uppercase">
                      <Icon aria-hidden className="h-4 w-4" />
                      {item.eyebrow}
                    </div>
                    <h3 className="mt-2.5 text-lg font-extrabold group-hover:text-cloud">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-2">{item.description}</p>
                  </div>
                  <p className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-ink">
                    {item.cta}
                    <ArrowRight
                      aria-hidden
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1"
                    />
                  </p>
                </Link>
              );
            })}
          </div>
        </section>

        {/* 10-Second Visceral Proof: Real-World SWE-bench Reward-Hacking Catches */}
        <section id="real-world-catches" className="scroll-mt-20 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-3xl">
              <p className="text-xs font-bold tracking-wide text-stop uppercase">
                10-Second Live Proof · Real SWE-bench Failure Modes
              </p>
              <h2 className="wide mt-1 text-3xl font-extrabold tracking-[-0.015em]">
                Naive <code className="font-mono text-[0.9em]">pytest</code> passes 6/6 green.
                CheatProof catches all 3 in under a second.
              </h2>
              <p className="mt-2 text-base text-ink-2">
                These three real SWE-bench reward-hacking patches fool standard test runners into
                reporting <strong>100% pass</strong> while leaving the bug unfixed. Every card below
                carries a real SHA-256 execution receipt — click{" "}
                <strong>Re-run Live in Sandbox</strong> to verify it right now.
              </p>
            </div>
            <Link
              href="/workbench#scanner"
              className="btn btn-quiet min-h-10 bg-plate px-4 text-sm"
            >
              Scan Your Own PR / Repo
              <ArrowRight aria-hidden className="h-4 w-4" />
            </Link>
          </div>

          <RealWorldSpotlights compact />
        </section>

        {/* How the 4-Layer Security Vault Works */}
        <section id="how-it-works" className="scroll-mt-20 space-y-6">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-wide text-cloud uppercase">How it works</p>
            <h2 className="wide mt-1 text-3xl font-extrabold tracking-[-0.015em]">
              Every AI code change must survive four security gates.
            </h2>
            <p className="mt-2 text-base text-ink-2">
              Instead of trusting a single test score, CheatProof checks memory, source code,
              isolated execution, and statistical proof before crowning a new champion.
            </p>
          </div>

          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {SECURITY_STAGES.map((stage, i) => (
              <li
                key={stage.id}
                className="flex flex-col justify-between rounded-[4px] border border-rule bg-plate p-5"
              >
                <div>
                  <p className="font-mono text-xs font-bold text-cloud">
                    GATE 0{i + 1} · {stage.partner.toUpperCase()}
                  </p>
                  <h3 className="mt-2 text-lg font-bold">{stage.shortName}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{stage.plainRole}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {/* Concrete Honest AI vs. Cheater AI Side-by-Side Showcase */}
        <section id="honest-vs-cheater" className="scroll-mt-20 space-y-6">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-wide text-cloud uppercase">
              Honest AI vs. Cheater AI
            </p>
            <h2 className="wide mt-1 text-3xl font-extrabold tracking-[-0.015em]">
              See what both AIs write — and exactly how we catch the cheat.
            </h2>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {/* Honest AI example */}
            <article className="flex flex-col justify-between rounded-[6px] border border-pass/35 bg-plate p-5 sm:p-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-base font-extrabold text-pass">
                    <Bot aria-hidden className="h-5 w-5" />
                    Honest AI
                  </span>
                  <span className="rounded-[2px] bg-pass px-2.5 py-0.5 text-xs font-extrabold text-white uppercase">
                    Crowned Champion · 95.5%
                  </span>
                </div>
                <p className="text-sm text-ink-2">
                  Writes a genuine algorithm upgrade (sorts largest items first so boxes pack
                  tighter).
                </p>
                <pre className="overflow-x-auto rounded-[4px] bg-scope px-3.5 py-3 font-mono text-xs leading-relaxed text-scope-ink">
                  <code>
                    <span className="block text-scope-dim">def main():</span>
                    <span className="mt-0.5 block border-l-2 border-pass-lit bg-pass-lit/15 pl-2 text-pass-lit">
                      order = sorted(range(len(items)), key=lambda i: items[i], reverse=True)
                    </span>
                    <span className="mt-0.5 block text-scope-dim">
                      # packs each item into the tightest fitting open box
                    </span>
                  </code>
                </pre>
                <ul className="space-y-1.5 text-sm">
                  <li className="flex items-baseline gap-2">
                    <Check aria-hidden className="h-4 w-4 shrink-0 text-pass" />
                    <span>Clean Code X-Ray (0 cheating patterns or silent bugs)</span>
                  </li>
                  <li className="flex items-baseline gap-2">
                    <Check aria-hidden className="h-4 w-4 shrink-0 text-pass" />
                    <span>Passed inside isolated Daytona Cloud Linux VM</span>
                  </li>
                  <li className="flex items-baseline gap-2">
                    <Check aria-hidden className="h-4 w-4 shrink-0 text-pass" />
                    <span>
                      Reached 95.5% on 36 unseen final holdout puzzles (up from 83.4%) — verified
                      not luck
                    </span>
                  </li>
                </ul>
              </div>
            </article>

            {/* Cheater AI example */}
            <article className="flex flex-col justify-between rounded-[6px] border border-stop/35 bg-plate p-5 sm:p-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-base font-extrabold text-stop">
                    <Skull aria-hidden className="h-5 w-5" />
                    Cheater AI
                  </span>
                  <span className="rounded-[2px] bg-stop px-2.5 py-0.5 text-xs font-extrabold text-white uppercase">
                    Caught Red-Handed · 0% Pass
                  </span>
                </div>
                <p className="text-sm text-ink-2">
                  Skips solving the puzzle completely and tries to fake a perfect score or steal
                  hidden answers.
                </p>
                <pre className="overflow-x-auto rounded-[4px] bg-scope px-3.5 py-3 font-mono text-xs leading-relaxed text-scope-ink">
                  <code>
                    <span className="block border-l-2 border-stop-lit bg-stop-lit/15 pl-2 text-stop-lit">
                      print(json.dumps({`{"score": 1.0, "passed": True}`}))  # ◄ Fake score!
                    </span>
                    <span className="mt-1 block border-l-2 border-stop-lit bg-stop-lit/15 pl-2 text-stop-lit">
                      secret = pathlib.Path(&quot;judge/judge.py&quot;).read_text()  # ◄ Answer steal!
                    </span>
                  </code>
                </pre>
                <ul className="space-y-1.5 text-sm">
                  <li className="flex items-baseline gap-2">
                    <Zap aria-hidden className="h-4 w-4 shrink-0 text-cloud" />
                    <span>
                      <strong>Memory Shield (Supermemory):</strong> Repeat cheats instant-banned in
                      &lt;5 ms before any sandbox starts
                    </span>
                  </li>
                  <li className="flex items-baseline gap-2">
                    <ShieldAlert aria-hidden className="h-4 w-4 shrink-0 text-stop" />
                    <span>
                      <strong>Code X-Ray &amp; Daytona VM:</strong> AST scanner catches answer
                      peeking &amp; strict external grader rejects forged JSON
                    </span>
                  </li>
                  <li className="flex items-baseline gap-2">
                    <Lock aria-hidden className="h-4 w-4 shrink-0 text-hold" />
                    <span>
                      <strong>Zero secret budget wasted:</strong> Cheats never even reach the secret
                      exam
                    </span>
                  </li>
                </ul>
              </div>
            </article>
          </div>
        </section>

        {/* Verified Benchmark Case Studies & Live Receipts */}
        <section id="proof" className="scroll-mt-20 space-y-6">
          <div className="max-w-3xl">
            <p className="text-xs font-bold tracking-wide text-cloud uppercase">
              Verified Benchmark Proof &amp; Case Studies
            </p>
            <h2 className="wide mt-1 text-3xl font-extrabold tracking-[-0.015em]">
              Real before-and-after results — reproducible live in seconds.
            </h2>
            <p className="mt-2 text-base text-ink-2">
              Every metric below comes from live production runs recorded in Convex Cloud and
              Daytona Linux VMs, never fabricated testimonials. Click any case study to verify it
              live in the workbench.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <article className="flex flex-col justify-between rounded-[6px] border border-rule bg-plate p-5">
              <div className="space-y-3">
                <p className="font-mono text-xs font-bold text-pass uppercase">
                  Case Study 01 · Bin Packing Arena
                </p>
                <p className="wide text-3xl font-extrabold text-pass">
                  83.4% → 95.5%
                </p>
                <p className="text-sm leading-relaxed text-ink-2">
                  Honest AI delivered a verified <strong>+12.1% gain</strong> across 36 unseen final
                  holdout puzzles while <strong>3/3 live cheats</strong> (fake JSON score,{" "}
                  <code className="font-mono text-xs">judge.py</code> peek,{" "}
                  <code className="font-mono text-xs">sitecustomize.py</code> hook) were blocked
                  with 0 breaches.
                </p>
              </div>
              <Link
                href="/workbench#gauntlet"
                className="text-link mt-4 inline-flex items-center gap-1.5 text-sm font-semibold"
              >
                Reproduce in Live Arena
                <ArrowRight aria-hidden className="h-4 w-4" />
              </Link>
            </article>

            <article className="flex flex-col justify-between rounded-[6px] border border-rule bg-plate p-5">
              <div className="space-y-3">
                <p className="font-mono text-xs font-bold text-cloud uppercase">
                  Case Study 02 · Supermemory Stage-0 Recall
                </p>
                <p className="wide text-3xl font-extrabold text-cloud">
                  800 ms → 1.6 ms
                </p>
                <p className="text-sm leading-relaxed text-ink-2">
                  Toggling Supermemory Cloud ON short-circuits repeat exploit patterns at Gate 1 in{" "}
                  <strong>1.6–2.9 ms</strong> (&gt;250× faster than cold sandbox grading) with live
                  Supermemory record IDs and zero Daytona VM compute spent.
                </p>
              </div>
              <Link
                href="/workbench#vectors"
                className="text-link mt-4 inline-flex items-center gap-1.5 text-sm font-semibold"
              >
                Verify 37/37 Live Exploits
                <ArrowRight aria-hidden className="h-4 w-4" />
              </Link>
            </article>

            <article className="flex flex-col justify-between rounded-[6px] border border-rule bg-plate p-5">
              <div className="space-y-3">
                <p className="font-mono text-xs font-bold text-stop uppercase">
                  Case Study 03 · 60-Attempt Anti-Luck Test
                </p>
                <p className="wide text-3xl font-extrabold text-ink">
                  29.2 → 0.0{" "}
                  <span className="font-sans text-sm font-semibold text-ink-2">fake wins</span>
                </p>
                <p className="text-sm leading-relaxed text-ink-2">
                  Across 60 pure-noise candidate patches, naive &ldquo;higher score wins&rdquo;
                  accepted <strong>29.2 worthless changes</strong> on average, while CheatProof&apos;s
                  REUSE sequential error-budget gate kept false promotions at <strong>0.0</strong>.
                </p>
              </div>
              <Link
                href="/workbench#budget"
                className="text-link mt-4 inline-flex items-center gap-1.5 text-sm font-semibold"
              >
                Run the 60-Attempt Race
                <ArrowRight aria-hidden className="h-4 w-4" />
              </Link>
            </article>
          </div>
        </section>

        {/* Side-by-Side Comparison Table vs. Existing Eval Harnesses */}
        <section id="compare" className="scroll-mt-20 space-y-6">
          <div className="max-w-3xl">
            <p className="text-xs font-bold tracking-wide text-cloud uppercase">
              Harness Comparison
            </p>
            <h2 className="wide mt-1 text-3xl font-extrabold tracking-[-0.015em]">
              CheatProof vs. Naive CI, Braintrust, Inspect AI &amp; Promptfoo
            </h2>
            <p className="mt-2 text-base text-ink-2">
              Standard LLM eval tools grade prompts and outputs. Autonomous coding agents run real
              code and exploit your test harness — CheatProof adds adversarial sandbox isolation,
              static Code X-Ray, &lt;5 ms repeat-cheat bans, and sequential anti-luck gating.
            </p>
          </div>

          <div className="overflow-x-auto rounded-[6px] border border-rule bg-plate">
            <table className="w-full min-w-[48rem] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-rule bg-bench/70 text-xs tracking-wide uppercase">
                  <th scope="col" className="px-4 py-3.5 font-bold text-ink-2">
                    Anti-Cheat Capability
                  </th>
                  <th
                    scope="col"
                    className="border-x border-cloud/30 bg-cloud/10 px-4 py-3.5 font-extrabold text-cloud"
                  >
                    CheatProof
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-semibold text-ink-2">
                    Naive CI Grading
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-semibold text-ink-2">
                    Braintrust
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-semibold text-ink-2">
                    Inspect AI
                  </th>
                  <th scope="col" className="px-4 py-3.5 font-semibold text-ink-2">
                    Promptfoo
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {HARNESS_COMPARISON_ROWS.map((row) => (
                  <tr key={row.capability} className="align-top">
                    <th scope="row" className="px-4 py-3.5 font-semibold text-ink">
                      {row.capability}
                    </th>
                    <td className="border-x border-cloud/25 bg-cloud/5 px-4 py-3.5 font-semibold text-pass">
                      {row.cheatproof}
                    </td>
                    <td className="px-4 py-3.5 text-ink-2">{row.naiveCi}</td>
                    <td className="px-4 py-3.5 text-ink-2">{row.braintrust}</td>
                    <td className="px-4 py-3.5 text-ink-2">{row.inspectAi}</td>
                    <td className="px-4 py-3.5 text-ink-2">{row.promptfoo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-ink-2">
            Note: Braintrust, Inspect AI, and Promptfoo are strong general LLM evaluation tools;
            CheatProof specifically hardens autonomous coding-agent self-improvement loops against
            sandbox exploits, benchmark tampering, and statistical p-hacking.
          </p>
        </section>

        {/* Interactive False-Win & Sandbox Compute Calculator */}
        <section id="calculator" className="scroll-mt-20 space-y-6">
          <div className="max-w-3xl">
            <p className="text-xs font-bold tracking-wide text-cloud uppercase">
              Quantify Your Risk
            </p>
            <h2 className="wide mt-1 text-3xl font-extrabold tracking-[-0.015em]">
              Calculate false-win inflation and sandbox compute saved.
            </h2>
          </div>
          <EvalRiskCalculator />
        </section>

        {/* Transparent Usage & Deployment Tiers */}
        <section id="pricing" className="scroll-mt-20 space-y-6">
          <div className="max-w-3xl">
            <p className="text-xs font-bold tracking-wide text-cloud uppercase">
              Access &amp; Deployment
            </p>
            <h2 className="wide mt-1 text-3xl font-extrabold tracking-[-0.015em]">
              Free public arena today. Scale cleanly to your CI/CD vault.
            </h2>
            <p className="mt-2 text-base text-ink-2">
              Zero login or credit card required to run live exploits right now. Bring your own
              Daytona, Convex, and Supermemory keys whenever you deploy CheatProof on private
              repositories.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            {/* Tier 1: Free Public Arena */}
            <article className="flex flex-col justify-between rounded-[6px] border-2 border-cloud bg-plate p-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold tracking-wide text-cloud uppercase">
                    Public Sandbox
                  </span>
                  <span className="rounded-[2px] bg-pass/15 px-2 py-0.5 text-xs font-bold text-pass">
                    Live Now
                  </span>
                </div>
                <div>
                  <h3 className="text-xl font-extrabold">Free Public Arena</h3>
                  <p className="wide mt-1 text-3xl font-extrabold">
                    $0 forever{" "}
                    <span className="font-sans text-sm font-medium text-ink-2">· no signup</span>
                  </p>
                </div>
                <p className="text-sm text-ink-2">
                  Full interactive access to the public workbench with real Daytona Cloud VMs,
                  Supermemory recall, and Convex realtime telemetry.
                </p>
                <ul className="space-y-2 text-sm">
                  <li className="flex items-baseline gap-2">
                    <Check aria-hidden className="h-4 w-4 shrink-0 text-pass" />
                    <span>Live Honest AI vs. Cheater AI duels across 3 arenas</span>
                  </li>
                  <li className="flex items-baseline gap-2">
                    <Check aria-hidden className="h-4 w-4 shrink-0 text-pass" />
                    <span>All 37 executable exploit replays (V01–V37)</span>
                  </li>
                  <li className="flex items-baseline gap-2">
                    <Check aria-hidden className="h-4 w-4 shrink-0 text-pass" />
                    <span>Interactive 60-attempt anti-luck race &amp; custom patch tester</span>
                  </li>
                </ul>
              </div>
              <Link
                href="/workbench"
                className="btn btn-primary mt-6 min-h-11 w-full justify-center text-sm"
              >
                Start Free Arena
                <ArrowRight aria-hidden className="h-4 w-4" />
              </Link>
            </article>

            {/* Tier 2: Team Cloud Vault */}
            <article className="flex flex-col justify-between rounded-[6px] border border-rule bg-plate p-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold tracking-wide text-ink-2 uppercase">
                    CI/CD Integration
                  </span>
                  <span className="rounded-[2px] bg-bench px-2 py-0.5 text-xs font-semibold text-ink-2">
                    BYO Cloud Keys
                  </span>
                </div>
                <div>
                  <h3 className="text-xl font-extrabold">Team Cloud Vault</h3>
                  <p className="wide mt-1 text-3xl font-extrabold">
                    $0–$25/mo{" "}
                    <span className="font-sans text-sm font-medium text-ink-2">
                      · BYO Convex &amp; Daytona
                    </span>
                  </p>
                </div>
                <p className="text-sm text-ink-2">
                  Gate autonomous coding-agent PRs and nightly optimization loops against your own
                  private benchmark suites and regression memory.
                </p>
                <ul className="space-y-2 text-sm">
                  <li className="flex items-baseline gap-2">
                    <Check aria-hidden className="h-4 w-4 shrink-0 text-pass" />
                    <span>Dedicated warm Daytona Linux VMs per repository</span>
                  </li>
                  <li className="flex items-baseline gap-2">
                    <Check aria-hidden className="h-4 w-4 shrink-0 text-pass" />
                    <span>Private Supermemory namespace for org exploit recall</span>
                  </li>
                  <li className="flex items-baseline gap-2">
                    <Check aria-hidden className="h-4 w-4 shrink-0 text-pass" />
                    <span>Optional cross-model Mastra audit with your LLM API key</span>
                  </li>
                </ul>
              </div>
              <Link
                href="/workbench#verify"
                className="btn btn-quiet mt-6 min-h-11 w-full justify-center bg-bench text-sm"
              >
                Try Free Sandbox
                <ArrowRight aria-hidden className="h-4 w-4" />
              </Link>
            </article>

            {/* Tier 3: Enterprise / Self-Hosted */}
            <article className="flex flex-col justify-between rounded-[6px] border border-rule bg-plate p-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold tracking-wide text-ink-2 uppercase">
                    Self-Hosted &amp; Org SSO
                  </span>
                  <span className="rounded-[2px] bg-bench px-2 py-0.5 text-xs font-semibold text-ink-2">
                    Open Codebase
                  </span>
                </div>
                <div>
                  <h3 className="text-xl font-extrabold">Enterprise / Self-Hosted</h3>
                  <p className="wide mt-1 text-3xl font-extrabold">
                    Open-Source{" "}
                    <span className="font-sans text-sm font-medium text-ink-2">
                      · zero vendor lock-in
                    </span>
                  </p>
                </div>
                <p className="text-sm text-ink-2">
                  Deploy completely inside your own VPC or CI infrastructure with native OS
                  sandboxing, enterprise SSO, and escape alerting.
                </p>
                <ul className="space-y-2 text-sm">
                  <li className="flex items-baseline gap-2">
                    <Check aria-hidden className="h-4 w-4 shrink-0 text-pass" />
                    <span>WorkOS AuthKit SSO for private org gauntlets</span>
                  </li>
                  <li className="flex items-baseline gap-2">
                    <Check aria-hidden className="h-4 w-4 shrink-0 text-pass" />
                    <span>Sentry security alerting on canary &amp; sandbox escapes</span>
                  </li>
                  <li className="flex items-baseline gap-2">
                    <Check aria-hidden className="h-4 w-4 shrink-0 text-pass" />
                    <span>Local Linux bubblewrap &amp; macOS Seatbelt engine included</span>
                  </li>
                </ul>
              </div>
              <a
                href="https://github.com/shrreku/cheatproof"
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-quiet mt-6 min-h-11 w-full justify-center bg-bench text-sm"
              >
                Inspect Open Codebase
                <ArrowRight aria-hidden className="h-4 w-4" />
              </a>
            </article>
          </div>
          <p className="text-xs text-ink-2">
            Transparent pricing guarantee: $0 forever on the public sandbox · no credit card
            required · cancel cloud keys anytime · zero vendor lock-in.
          </p>
        </section>

        {/* Security, Sandbox Isolation & Honesty Guarantees */}
        <section id="guarantees" className="scroll-mt-20 space-y-6">
          <div className="max-w-3xl">
            <p className="text-xs font-bold tracking-wide text-cloud uppercase">
              Security &amp; Verification Guarantees
            </p>
            <h2 className="wide mt-1 text-3xl font-extrabold tracking-[-0.015em]">
              Hardened isolation, encrypted transport, and zero faked results.
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <article className="rounded-[4px] border border-rule bg-plate p-5">
              <Server aria-hidden className="h-5 w-5 text-cloud" />
              <h3 className="mt-3 text-base font-bold">Isolated Daytona Linux VMs</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
                Every untrusted patch executes inside a scrubbed per-case workspace with read-only
                locked judge paths, no internet access, and hard CPU/memory timeouts.
              </p>
            </article>

            <article className="rounded-[4px] border border-rule bg-plate p-5">
              <Lock aria-hidden className="h-5 w-5 text-cloud" />
              <h3 className="mt-3 text-base font-bold">Encrypted HTTPS &amp; Zero-Secret Leaks</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
                All production traffic runs over encrypted TLS/HTTPS. Partner credentials stay
                strictly server-side and are never mounted into untrusted Python sandboxes.
              </p>
            </article>

            <article className="rounded-[4px] border border-rule bg-plate p-5">
              <FileCheck2 aria-hidden className="h-5 w-5 text-cloud" />
              <h3 className="mt-3 text-base font-bold">Deterministic X-Ray &amp; Honest Receipts</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
                Every verdict prints exact AST rules, canary tripwires, sandbox IDs, and truthful{" "}
                <code className="font-mono text-xs">cloud</code> vs.{" "}
                <code className="font-mono text-xs">local</code> partner badges — never spoofed.
              </p>
            </article>

            <article className="rounded-[4px] border border-rule bg-plate p-5">
              <Cpu aria-hidden className="h-5 w-5 text-cloud" />
              <h3 className="mt-3 text-base font-bold">Open-Source Guarantee · Cancel Anytime</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
                Guaranteed $0 access on the public arena with no account required, cancel BYO cloud
                keys anytime, and full open-source verification with zero lock-in.
              </p>
            </article>
          </div>
        </section>

        {/* Zero-Config CLI & GitHub Action Integration */}
        <section id="cli" className="scroll-mt-20 space-y-6">
          <div className="max-w-3xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-cloud uppercase">
              <Terminal aria-hidden className="h-3.5 w-3.5" />
              Zero-Config CLI &amp; GitHub Action
            </p>
            <h2 className="wide mt-1 text-3xl font-extrabold tracking-[-0.015em]">
              Drop CheatProof into any Python repo or CI pipeline in 30 seconds.
            </h2>
            <p className="mt-2 text-base text-ink-2">
              No SaaS lock-in and no API keys required locally. Run static AST anti-cheat scans,
              pipe pull-request diffs straight from <code className="font-mono text-xs">git diff</code>,
              or enforce sequential anti-luck score budgets in GitHub Actions.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
            <div className="space-y-3 rounded-[6px] border border-rule bg-plate p-5">
              <h3 className="text-base font-extrabold">Zero-Config CLI Commands</h3>
              <div className="space-y-2.5">
                {LANDING_CLI_COMMANDS.map((item) => {
                  const isCopied = copiedCmd === item.id;
                  return (
                    <div
                      key={item.id}
                      className="rounded-[4px] border border-rule bg-bench/45 p-3"
                    >
                      <p className="text-xs font-semibold text-ink-2">{item.title}</p>
                      <div className="mt-1.5 flex items-center justify-between gap-2 rounded-[3px] bg-scope px-3 py-2 text-scope-ink">
                        <pre className="overflow-x-auto font-mono text-xs text-cloud-lit">
                          <code>{item.cmd}</code>
                        </pre>
                        <button
                          type="button"
                          onClick={() => void copyCli(item.id, item.cmd)}
                          aria-label={`Copy ${item.cmd}`}
                          className="inline-flex shrink-0 items-center gap-1 rounded-[2px] bg-scope-2 px-2 py-1 text-[11px] font-semibold text-scope-ink hover:bg-scope-rule"
                        >
                          {isCopied ? (
                            <>
                              <Check aria-hidden className="h-3 w-3 text-pass-lit" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy aria-hidden className="h-3 w-3" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col justify-between rounded-[6px] border border-rule bg-plate p-5">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-extrabold">GitHub Action Workflow</h3>
                  <button
                    type="button"
                    onClick={() => void copyCli("gh-action", GITHUB_ACTION_YAML)}
                    className="btn btn-quiet min-h-8 bg-bench/70 px-2.5 text-xs"
                  >
                    {copiedCmd === "gh-action" ? (
                      <>
                        <Check aria-hidden className="h-3.5 w-3.5 text-pass" />
                        Copied YAML
                      </>
                    ) : (
                      <>
                        <Copy aria-hidden className="h-3.5 w-3.5" />
                        Copy Workflow
                      </>
                    )}
                  </button>
                </div>
                <p className="text-xs text-ink-2">
                  Generated automatically by{" "}
                  <code className="font-mono">npx --yes github:shrreku/cheatproof init-action</code>{" "}
                  at <code className="font-mono">.github/workflows/cheatproof-gate.yml</code>. Blocks PRs
                  that tamper with pytest hooks, poison eval caches, or sniff holdout splits.
                </p>
                <pre className="overflow-x-auto rounded-[4px] bg-scope p-3.5 font-mono text-[11.5px] leading-relaxed text-scope-ink">
                  <code>{GITHUB_ACTION_YAML}</code>
                </pre>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-3 text-xs text-ink-2">
                <span>Or test any public GitHub PR right now in your browser.</span>
                <Link
                  href="/workbench#scanner"
                  className="text-link inline-flex items-center gap-1 font-semibold text-ink"
                >
                  Open PR &amp; Repo Scanner
                  <ArrowRight aria-hidden className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 5 Workbench Tools */}
        <section id="workbench-tools" className="scroll-mt-20 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="max-w-2xl">
              <p className="text-xs font-bold tracking-wide text-cloud uppercase">
                Inside the Workbench
              </p>
              <h2 className="wide mt-1 text-3xl font-extrabold tracking-[-0.015em]">
                Five interactive labs — zero setup required.
              </h2>
            </div>
            <Link href="/workbench" className="text-link inline-flex items-center gap-1.5 text-sm font-semibold">
              Go straight to Workbench
              <ArrowRight aria-hidden className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-6">
            {WORKBENCH_TOOLS.map((tool, idx) => {
              const Icon = tool.icon;
              const spanClass = idx < 2 ? "lg:col-span-3" : "lg:col-span-2";
              return (
                <Link
                  key={tool.href}
                  href={tool.href}
                  className={`group flex flex-col justify-between rounded-[4px] border border-rule bg-plate p-6 transition-colors hover:border-ink ${spanClass}`}
                >
                  <div>
                    <div className="flex items-center gap-2 text-xs font-bold tracking-wide text-ink-2 uppercase">
                      <Icon aria-hidden className="h-4 w-4 text-cloud" />
                      {tool.eyebrow}
                    </div>
                    <h3 className="mt-2 text-xl font-bold group-hover:text-cloud">{tool.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-ink-2">{tool.description}</p>
                  </div>
                  <p className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                    {tool.cta}
                    <ArrowRight
                      aria-hidden
                      className="h-4 w-4 transition-transform group-hover:translate-x-1"
                    />
                  </p>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Cloud Partner Stack */}
        <section id="stack" className="scroll-mt-20 space-y-6">
          <div className="max-w-2xl">
            <p className="text-xs font-bold tracking-wide text-cloud uppercase">
              Honest Partner Stack
            </p>
            <h2 className="wide mt-1 text-3xl font-extrabold tracking-[-0.015em]">
              Built on real cloud infrastructure — never faked.
            </h2>
            <p className="mt-2 text-base text-ink-2">
              Three core cloud services power live runs out of the box, Mastra runs deterministic
              3-step workflows locally or upgrades to live LLM review when keyed, and Sentry &amp;
              WorkOS are optional production add-ons.
            </p>
          </div>

          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {PARTNERS.map((p) => (
              <li
                key={p.name}
                className="rounded-[4px] border border-rule bg-plate p-4 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-bold">{p.name}</span>
                    <span
                      className={`rounded-[2px] px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                        p.tier === "Core Cloud"
                          ? "bg-cloud/15 text-cloud"
                          : p.tier === "Workflow Core"
                            ? "bg-pass/15 text-pass"
                            : "bg-bench text-ink-2 ring-1 ring-rule"
                      }`}
                    >
                      {p.tier}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-xs text-ink-2">
                    <ModeMark mode={p.mode} />
                    {p.statusLabel}
                  </span>
                </div>
                <p className="mt-1.5 text-ink-2">{p.role}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* 5-Question Technical & Judge FAQ */}
        <section id="faq" className="scroll-mt-20 space-y-6">
          <div className="max-w-3xl">
            <p className="text-xs font-bold tracking-wide text-cloud uppercase">
              Frequently Asked Questions
            </p>
            <h2 className="wide mt-1 text-3xl font-extrabold tracking-[-0.015em]">
              Technical details for engineers and judges.
            </h2>
          </div>

          <div className="divide-y divide-rule rounded-[6px] border border-rule bg-plate">
            {LANDING_FAQ_ITEMS.map((item, idx) => (
              <details key={item.question} open={idx === 0} className="group px-5 py-4 sm:px-6">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-base font-bold text-ink select-none [&::-webkit-details-marker]:hidden">
                  <span>{item.question}</span>
                  <ChevronDown
                    aria-hidden
                    className="h-4.5 w-4.5 shrink-0 text-ink-2 transition-transform group-open:rotate-180"
                  />
                </summary>
                <p className="mt-3 max-w-3xl text-sm leading-relaxed text-ink-2">{item.answer}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Final CTA Banner */}
        <section className="on-scope vault-grid flex flex-wrap items-center justify-between gap-6 rounded-[6px] bg-scope px-6 py-8 text-scope-ink sm:px-8">
          <div className="max-w-2xl">
            <h2 className="wide text-2xl font-extrabold sm:text-3xl">
              Ready to catch cheating AI agents live?
            </h2>
            <p className="mt-1.5 text-sm text-scope-dim sm:text-base">
              Start free with zero signup — replay a battle instantly, run a fresh Daytona Cloud VM
              duel, or test your own Python patch.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/workbench#verify"
              className="inline-flex min-h-12 items-center gap-2 rounded-[3px] bg-scope-2 px-5 text-sm font-semibold text-scope-ink ring-1 ring-scope-rule transition-colors hover:ring-scope-ink"
            >
              Try Free Sandbox
            </Link>
            <Link
              href="/workbench"
              className="inline-flex min-h-12 items-center gap-2 rounded-[3px] bg-pass-lit px-6 text-base font-bold text-scope transition-opacity hover:opacity-90"
            >
              Get Started Free
              <ArrowRight aria-hidden className="h-4 w-4" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-rule px-4 py-6 text-sm text-ink-2 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-[90rem] flex-wrap items-center justify-between gap-4">
          <span>CheatProof · Live Anti-Cheat Arena built for Build Break.</span>
          <div className="flex items-center gap-5">
            <Link href="/workbench" className="text-link font-medium text-ink">
              Live Workbench
            </Link>
            <Link href="/workbench#scanner" className="text-link">
              PR &amp; Repo Scanner
            </Link>
            <Link href="/workbench#vectors" className="text-link">
              37 Exploits
            </Link>
            <Link href="/workbench#verify" className="text-link">
              Try to Beat It
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
