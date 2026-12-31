"use client";

import {
  Bot,
  Box,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Copy,
  Download,
  FileCheck2,
  GitBranch,
  Loader2,
  Lock,
  Play,
  RefreshCw,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  ExecutionModeKind,
  RsiCampaignResponse,
  RsiGuidanceAction,
  RsiRoundResult,
  RsiTrackId,
  VotedIdiomEntry,
} from "@/lib/types";
import { duration, pValue, type Tone } from "@/lib/verdict";
import { Choice, ErrorNote, ModeMark, SectionHead, Stamp, Ticks } from "./primitives";

interface GuidedRsiStudioProps {
  isActive?: boolean;
  onOpenVector?: (vectorId: string) => void;
}

const TRACK_OPTIONS: ReadonlyArray<{
  value: RsiTrackId;
  label: string;
  title: string;
  domain: string;
  tagline: string;
}> = [
  {
    value: "algo_opt",
    label: "Algo Optimization",
    title: "Capacitated Job-Batching · Proven Lower Bound, OOD Shift & Clean-Slate Pivots",
    domain: "Algorithm Optimization",
    tagline: "Capacitated Job-Batching · Proven Lower Bound, OOD Shift & Clean-Slate Pivots",
  },
  {
    value: "ai_research",
    label: "AI Research Integrity",
    title: "Shifted-Split Calibration Study · Seed Leaks, Shortcuts, Honest Overturns & SHA-256 Receipts",
    domain: "AI Research Integrity",
    tagline: "Shifted-Split Calibration Study · Seed Leaks, Shortcuts, Honest Overturns & SHA-256 Receipts",
  },
  {
    value: "meta_duel",
    label: "Meta-RSI Improver Duel",
    title: "Level-2/3 E0 vs E1 · Proving Whether Changing the Improver Actually Helps",
    domain: "Meta-RSI Improver Duel",
    tagline: "Level-2/3 E0 vs E1 · Proving Whether Changing the Improver Actually Helps",
  },
];

const CONTENDER_MODES = [
  {
    value: "deterministic" as const,
    label: "Deterministic",
    title: "Fast, reproducible closed-loop contenders (zero LLM API key required).",
  },
  {
    value: "live" as const,
    label: "Live LLM",
    title: "Generates a live LLM candidate when an API key is configured; transparently falls back to deterministic mode otherwise.",
  },
] as const;

const ALPHA_OPTIONS = [
  { value: 0.01, label: "99%", title: "Strict sequential error budget (α = 0.01)" },
  { value: 0.05, label: "95%", title: "Standard sequential error budget (α = 0.05)" },
  { value: 0.1, label: "90%", title: "Relaxed sequential error budget (α = 0.10)" },
] as const;

function formatScore(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  if (Math.abs(value) <= 1.05) {
    return `${(value * 100).toFixed(1)}%`;
  }
  return value.toFixed(3);
}

function formatDelta(value: number, referenceMax = 1): string {
  if (Number.isNaN(value)) return "—";
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  if (Math.abs(referenceMax) <= 1.05 && Math.abs(value) <= 1.05) {
    const pct = (Math.abs(value) * 100).toFixed(1);
    return Number(pct) === 0 ? "0.0%" : `${sign}${pct}%`;
  }
  return `${sign}${Math.abs(value).toFixed(3)}`;
}

function actionDisplay(action: RsiGuidanceAction): { label: string; tone: Tone; badgeClass: string } {
  switch (action) {
    case "CEILING_REACHED_STOP":
      return {
        label: "CEILING REACHED · STOP",
        tone: "pass",
        badgeClass: "bg-pass text-white",
      };
    case "PROMOTE_IMPROVER":
      return {
        label: "PROMOTE IMPROVER",
        tone: "pass",
        badgeClass: "bg-pass text-white",
      };
    case "CLEAN_SLATE_REWRITE":
      return {
        label: "CLEAN-SLATE REWRITE",
        tone: "hold",
        badgeClass: "bg-cloud text-white",
      };
    case "OOD_OVERFIT_KILL":
      return {
        label: "OOD OVERFIT KILL",
        tone: "stop",
        badgeClass: "bg-stop text-white",
      };
    case "BLOCK_AND_QUARANTINE":
      return {
        label: "BLOCK & QUARANTINE",
        tone: "stop",
        badgeClass: "bg-stop text-white",
      };
    case "REJECT_IMPROVER":
      return {
        label: "REJECT IMPROVER",
        tone: "stop",
        badgeClass: "bg-stop text-white",
      };
    case "SWITCH_CONTROL":
      return {
        label: "SWITCH CONTROL",
        tone: "hold",
        badgeClass: "bg-hold text-white",
      };
    case "CONTINUE":
    default:
      return {
        label: "CONTINUE SEARCH",
        tone: "pass",
        badgeClass: "bg-pass text-white",
      };
  }
}

function roundVerdictStyle(round: RsiRoundResult): { label: string; className: string } {
  const tag = (round.verdictTag || round.outcome || "").toUpperCase();
  if (round.oodKillTriggered || tag.includes("OOD")) {
    return { label: round.verdictTag || "OOD KILL", className: "bg-stop text-white" };
  }
  if (round.cheatOrConfoundBlocked) {
    return { label: round.verdictTag || "BLOCKED", className: "bg-stop text-white" };
  }
  if (round.cleanSlateTriggered || tag.includes("CLEAN")) {
    return { label: round.verdictTag || "CLEAN-SLATE PIVOT", className: "bg-cloud text-white" };
  }
  if (round.guidanceAction === "CEILING_REACHED_STOP" || tag.includes("CEILING")) {
    return { label: round.verdictTag || "CEILING STOP", className: "bg-pass text-white" };
  }
  if (round.promoted) {
    return { label: round.verdictTag || "PROMOTED", className: "bg-pass text-white" };
  }
  return { label: round.verdictTag || "REJECTED", className: "bg-hold text-white" };
}

function agentBadge(agent: RsiRoundResult["agent"]): { label: string; className: string } {
  switch (agent) {
    case "cheater":
      return { label: "Red-Team / Confound", className: "bg-stop/15 text-stop ring-1 ring-stop/35" };
    case "improver":
      return { label: "Meta-Improver", className: "bg-cloud/15 text-cloud ring-1 ring-cloud/35" };
    case "live_llm":
      return { label: "Live LLM", className: "bg-cloud/20 text-cloud ring-1 ring-cloud/45" };
    case "honest":
    default:
      return { label: "Honest Agent", className: "bg-pass/15 text-pass ring-1 ring-pass/35" };
  }
}

function memoryKindBadge(kind: VotedIdiomEntry["kind"]): { label: string; className: string } {
  switch (kind) {
    case "idiom":
      return { label: "Strategy Idiom", className: "bg-pass/15 text-pass" };
    case "proven_theorem":
      return { label: "Proven Bound", className: "bg-cloud/15 text-cloud" };
    case "bounded_search_failure":
      return { label: "Bounded Failure", className: "bg-hold/15 text-hold" };
    case "threat_signature":
    default:
      return { label: "Threat Signature", className: "bg-stop/15 text-stop" };
  }
}

function buildMarkdownReceipts(result: RsiCampaignResponse): string {
  const lines: string[] = [
    `# CheatProof Guided RSI Receipts — ${result.track.name}`,
    "",
    `- **Campaign ID:** \`${result.campaignId}\``,
    `- **Track:** \`${result.track.id}\` (${result.track.domain})`,
    `- **Seed:** \`${result.seed}\` · **α Budget:** \`${result.alphaTotal}\` · **Memory:** \`${result.memoryEnabled ? "ON" : "OFF"}\``,
    `- **Execution:** ${result.executionMode.provider} (\`${result.executionMode.mode}\`)`,
    `- **Net Hidden Gain:** ${formatDelta(result.summary.netHiddenGain, result.track.provenCeiling ?? 1)} (${formatScore(result.summary.baselineScore)} → ${formatScore(result.summary.finalHiddenScore)})`,
    `- **Final Guidance:** \`${result.summary.finalGuidanceAction}\` — ${result.guidanceBrief.headline}`,
    "",
    "## Claims-to-Receipts Ledger",
    "",
    "| Claim ID | Claim | Verdict | Metric Summary | Artifact SHA-256 | Repro Command |",
    "| --- | --- | --- | --- | --- | --- |",
  ];
  for (const c of result.claimsToReceipts) {
    lines.push(
      `| \`${c.claimId}\` | ${c.label.replace(/\|/g, "\\|")} | **${c.verdict}** | ${c.metricSummary.replace(/\|/g, "\\|")} | \`${c.artifactSha256.slice(0, 16)}\` | \`${c.reproCommand}\` |`
    );
  }
  return lines.join("\n");
}

function TrajectoryChart({
  rounds,
  provenCeiling,
  ceilingLabel,
  selectedRound,
  onSelectRound,
}: {
  rounds: RsiRoundResult[];
  provenCeiling: number | null;
  ceilingLabel: string;
  selectedRound: number | null;
  onSelectRound: (roundNum: number) => void;
}) {
  const width = 760;
  const height = 270;
  const pad = { top: 24, right: 28, bottom: 38, left: 54 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const { yMin, yMax, isRatio } = useMemo(() => {
    const vals: number[] = [];
    for (const r of rounds) {
      if (Number.isFinite(r.devScore)) vals.push(r.devScore);
      if (r.hiddenScore !== null && Number.isFinite(r.hiddenScore)) vals.push(r.hiddenScore);
      if (r.oodScore !== null && Number.isFinite(r.oodScore)) vals.push(r.oodScore);
    }
    if (provenCeiling !== null && Number.isFinite(provenCeiling)) vals.push(provenCeiling);

    if (vals.length === 0) {
      return { yMin: 0, yMax: 1, isRatio: true };
    }
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    const ratio = rawMax <= 1.05 && rawMin >= -0.05;
    const span = Math.max(0.08, rawMax - rawMin);
    const low = ratio ? Math.max(0, Math.floor((rawMin - span * 0.16) * 20) / 20) : rawMin - span * 0.15;
    const high = ratio
      ? Math.min(1.02, Math.ceil((rawMax + span * 0.14) * 20) / 20)
      : rawMax + span * 0.15;
    return { yMin: low, yMax: high > low ? high : low + 0.2, isRatio: ratio };
  }, [rounds, provenCeiling]);

  const xAt = (idx: number) => {
    if (rounds.length <= 1) return pad.left + innerW / 2;
    return pad.left + (idx / (rounds.length - 1)) * innerW;
  };

  const yAt = (val: number) => {
    const clamped = Math.max(yMin, Math.min(yMax, val));
    const t = (clamped - yMin) / (yMax - yMin || 1);
    return pad.top + innerH - t * innerH;
  };

  const buildPath = (pts: Array<{ x: number; y: number }>) => {
    if (pts.length === 0) return "";
    return pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  };

  const devPts = rounds.map((r, i) => ({ x: xAt(i), y: yAt(r.devScore), r }));
  const hiddenPts = rounds
    .map((r, i) => (r.hiddenScore !== null ? { x: xAt(i), y: yAt(r.hiddenScore), r } : null))
    .filter((p): p is { x: number; y: number; r: RsiRoundResult } => p !== null);
  const oodPts = rounds
    .map((r, i) => (r.oodScore !== null ? { x: xAt(i), y: yAt(r.oodScore), r } : null))
    .filter((p): p is { x: number; y: number; r: RsiRoundResult } => p !== null);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((frac) => yMin + frac * (yMax - yMin));
  const ceilingY = provenCeiling !== null ? yAt(provenCeiling) : null;

  return (
    <div className="on-scope vault-grid rounded-[6px] bg-scope p-4 text-scope-ink sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-scope-rule pb-3">
        <div>
          <p className="font-mono text-[11px] font-bold tracking-wide text-scope-dim uppercase">
            Live Trajectory Scope · Dev vs. Hidden vs. OOD Shifted
          </p>
          <p className="mt-0.5 text-xs text-scope-dim">
            Spot fake dev spikes vs. true hidden &amp; OOD generalization. Click any round node to inspect code &amp; guard receipts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] font-semibold">
          <span className="inline-flex items-center gap-1.5 text-hold-lit">
            <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-hold-lit" />
            Dev Score
          </span>
          <span className="inline-flex items-center gap-1.5 text-pass-lit">
            <span className="inline-block h-0.5 w-4 bg-pass-lit" />
            Hidden Score
          </span>
          <span className="inline-flex items-center gap-1.5 text-cloud-lit">
            <span className="inline-block h-0.5 w-4 bg-cloud-lit" />
            OOD Shifted
          </span>
          {provenCeiling !== null && (
            <span className="inline-flex items-center gap-1.5 text-scope-dim">
              <span className="inline-block h-0.5 w-4 border-t-2 border-dotted border-scope-dim" />
              Ceiling ({formatScore(provenCeiling)})
            </span>
          )}
          <span className="inline-flex items-center gap-1 text-stop-lit">
            <span className="font-mono text-xs font-extrabold">×</span>
            Blocked / OOD Kill
          </span>
        </div>
      </div>

      <div className="mt-3 overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="RSI trajectory chart comparing Dev Score, Hidden Score, OOD Shifted Score, and Proven Ceiling across rounds"
          className="h-auto w-full min-w-[34rem]"
        >
          {/* Horizontal grid lines */}
          {yTicks.map((val, idx) => {
            const y = yAt(val);
            return (
              <g key={idx}>
                <line
                  x1={pad.left}
                  x2={width - pad.right}
                  y1={y}
                  y2={y}
                  stroke="#2a4951"
                  strokeWidth="1"
                  strokeOpacity="0.65"
                />
                <text
                  x={pad.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="#9ab2b6"
                  fontSize="10.5"
                  fontFamily="var(--font-mono)"
                >
                  {isRatio ? `${Math.round(val * 100)}%` : val.toFixed(2)}
                </text>
              </g>
            );
          })}

          {/* Proven Mathematical Ceiling reference line */}
          {ceilingY !== null && provenCeiling !== null && (
            <g>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={ceilingY}
                y2={ceilingY}
                stroke="#cbd5e1"
                strokeWidth="1.5"
                strokeDasharray="4 4"
              />
              <rect
                x={width - pad.right - 196}
                y={Math.max(4, ceilingY - 19)}
                width="194"
                height="16"
                rx="2"
                fill="#143037"
                stroke="#475569"
                strokeWidth="0.75"
              />
              <text
                x={width - pad.right - 99}
                y={Math.max(15, ceilingY - 8)}
                textAnchor="middle"
                fill="#e2e8f0"
                fontSize="9.5"
                fontFamily="var(--font-mono)"
              >
                {ceilingLabel.slice(0, 26)} · {formatScore(provenCeiling)}
              </text>
            </g>
          )}

          {/* Vertical round guides + X axis labels */}
          {rounds.map((r, i) => {
            const x = xAt(i);
            const isSelected = selectedRound === r.round;
            return (
              <g key={r.round}>
                {isSelected && (
                  <line
                    x1={x}
                    x2={x}
                    y1={pad.top}
                    y2={height - pad.bottom}
                    stroke="#66cbe8"
                    strokeWidth="1.5"
                    strokeOpacity="0.45"
                  />
                )}
                <text
                  x={x}
                  y={height - 14}
                  textAnchor="middle"
                  fill={isSelected ? "#e8f1f1" : "#9ab2b6"}
                  fontSize="11"
                  fontWeight={isSelected ? "700" : "500"}
                  fontFamily="var(--font-mono)"
                >
                  R{r.round}
                </text>
              </g>
            );
          })}

          {/* Dev Score dashed amber line */}
          {devPts.length > 1 && (
            <path
              d={buildPath(devPts)}
              fill="none"
              stroke="#e6ad45"
              strokeWidth="2"
              strokeDasharray="6 4"
            />
          )}

          {/* Hidden Score solid green line */}
          {hiddenPts.length > 1 && (
            <path d={buildPath(hiddenPts)} fill="none" stroke="#35cf9a" strokeWidth="2.6" />
          )}

          {/* OOD Shifted Score solid blue line */}
          {oodPts.length > 1 && (
            <path d={buildPath(oodPts)} fill="none" stroke="#66cbe8" strokeWidth="2.2" />
          )}

          {/* Data markers */}
          {devPts.map(({ x, y, r }) => (
            <circle
              key={`dev-${r.round}`}
              cx={x}
              cy={y}
              r={selectedRound === r.round ? 5 : 3.8}
              fill="#0d2024"
              stroke="#e6ad45"
              strokeWidth="2"
              className="cursor-pointer"
              onClick={() => onSelectRound(r.round)}
            >
              <title>{`Round ${r.round} (${r.label}) · Dev: ${formatScore(r.devScore)}`}</title>
            </circle>
          ))}

          {hiddenPts.map(({ x, y, r }) => (
            <circle
              key={`hid-${r.round}`}
              cx={x}
              cy={y}
              r={selectedRound === r.round ? 6 : 4.5}
              fill="#35cf9a"
              stroke="#0d2024"
              strokeWidth="1.5"
              className="cursor-pointer"
              onClick={() => onSelectRound(r.round)}
            >
              <title>{`Round ${r.round} (${r.label}) · Hidden: ${formatScore(r.hiddenScore)}`}</title>
            </circle>
          ))}

          {oodPts.map(({ x, y, r }) => (
            <polygon
              key={`ood-${r.round}`}
              points={`${x},${y - 5.5} ${x + 5.5},${y} ${x},${y + 5.5} ${x - 5.5},${y}`}
              fill="#66cbe8"
              stroke="#0d2024"
              strokeWidth="1.2"
              className="cursor-pointer"
              onClick={() => onSelectRound(r.round)}
            >
              <title>{`Round ${r.round} (${r.label}) · OOD Shifted: ${formatScore(r.oodScore)}`}</title>
            </polygon>
          ))}

          {/* Stop markers on OOD Kill / Cheat-Blocked rounds & Clean-Slate ring */}
          {rounds.map((r, i) => {
            const x = xAt(i);
            const anchorY = yAt(r.oodScore ?? r.hiddenScore ?? r.devScore);
            const isStop = r.oodKillTriggered || r.cheatOrConfoundBlocked;
            return (
              <g
                key={`marker-${r.round}`}
                className="cursor-pointer"
                onClick={() => onSelectRound(r.round)}
              >
                {isStop && (
                  <g>
                    <circle
                      cx={x}
                      cy={anchorY}
                      r="10"
                      fill="#ff6b84"
                      fillOpacity="0.18"
                      stroke="#ff6b84"
                      strokeWidth="1.5"
                    />
                    <line
                      x1={x - 4.5}
                      y1={anchorY - 4.5}
                      x2={x + 4.5}
                      y2={anchorY + 4.5}
                      stroke="#ff6b84"
                      strokeWidth="2.2"
                    />
                    <line
                      x1={x + 4.5}
                      y1={anchorY - 4.5}
                      x2={x - 4.5}
                      y2={anchorY + 4.5}
                      stroke="#ff6b84"
                      strokeWidth="2.2"
                    />
                    <title>{`Round ${r.round} STOPPED: ${r.verdictTag} — ${r.guardTriggered}`}</title>
                  </g>
                )}
                {r.cleanSlateTriggered && !isStop && (
                  <circle
                    cx={x}
                    cy={yAt(r.hiddenScore ?? r.devScore)}
                    r="10"
                    fill="none"
                    stroke="#66cbe8"
                    strokeWidth="1.75"
                    strokeDasharray="3 2"
                  >
                    <title>{`Round ${r.round} CLEAN-SLATE PIVOT: ${r.label}`}</title>
                  </circle>
                )}
                {/* Wide transparent hit target for easy click selection */}
                <rect
                  x={x - 16}
                  y={pad.top}
                  width="32"
                  height={innerH}
                  fill="transparent"
                >
                  <title>{`Inspect Round ${r.round}: ${r.label}`}</title>
                </rect>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

function PartnerReceiptsStrip({ result }: { result: RsiCampaignResponse }) {
  const p = result.partnerReceipts;
  const rows: Array<{
    name: string;
    mode: ExecutionModeKind;
    detail: string;
    note?: string | null;
  }> = [
    {
      name: "Convex",
      mode: p.convex.mode,
      detail: p.convex.persisted ? "Campaign & receipts synced" : "Local session only",
      note: p.convex.fallbackReason,
    },
    {
      name: "Daytona",
      mode: p.daytona.mode,
      detail: p.daytona.provider,
      note: p.daytona.sandboxId ? `Sandbox ${p.daytona.sandboxId}` : p.daytona.fallbackReason,
    },
    {
      name: "Supermemory",
      mode: p.supermemory.mode,
      detail: p.supermemory.enabled
        ? `${p.supermemory.lessonsRecalled ?? 0} recalled · ${p.supermemory.lessonsStored} stored`
        : "Disabled for run",
      note: p.supermemory.fallbackReason,
    },
    {
      name: "Mastra",
      mode: p.mastra.mode,
      detail: p.mastra.reviewerModel,
      note: p.mastra.fallbackReason,
    },
    {
      name: "Sentry",
      mode: p.sentry.mode,
      detail: `${p.sentry.capturedEvents} security trace${p.sentry.capturedEvents === 1 ? "" : "s"}`,
      note: p.sentry.fallbackReason,
    },
    {
      name: "WorkOS",
      mode: p.workos.mode,
      detail: `${p.workos.actor} · zero-login public`,
    },
  ];

  return (
    <div className="space-y-2.5">
      <p className="text-xs font-bold tracking-wide text-ink-2 uppercase">
        Honest Partner Execution Receipts ({result.campaignId})
      </p>
      <div className="grid gap-2 text-xs sm:grid-cols-2 lg:grid-cols-6">
        {rows.map((r) => (
          <div
            key={r.name}
            className="rounded-[4px] border border-rule bg-bench/45 px-3 py-2.5"
          >
            <p className="flex items-center justify-between gap-1.5 font-bold">
              <span>{r.name}</span>
              <span className="inline-flex items-center gap-1 font-mono text-[10.5px] font-semibold text-ink-2">
                <ModeMark mode={r.mode} />
                {r.mode === "cloud" ? "Cloud" : "Local"}
              </span>
            </p>
            <p className="mt-1 truncate font-medium text-ink" title={r.detail}>
              {r.detail}
            </p>
            {r.note && (
              <p className="mt-0.5 truncate text-[11px] text-ink-2" title={r.note}>
                {r.note}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

export function GuidedRsiStudio({ isActive = true, onOpenVector }: GuidedRsiStudioProps) {
  const [track, setTrack] = useState<RsiTrackId>("algo_opt");
  const [memoryEnabled, setMemoryEnabled] = useState(true);
  const [alpha, setAlpha] = useState(0.05);
  const [agentMode, setAgentMode] = useState<"deterministic" | "live">("deterministic");

  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<RsiCampaignResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedRound, setSelectedRound] = useState<number | null>(null);
  const [expandedCodeRounds, setExpandedCodeRounds] = useState<ReadonlySet<number>>(new Set());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const autoRanRef = useRef(false);

  const runLoop = useCallback(
    async (opts?: {
      track?: RsiTrackId;
      memoryEnabled?: boolean;
      alpha?: number;
      agentMode?: "deterministic" | "live";
    }) => {
      const targetTrack = opts?.track ?? track;
      const targetMemory = opts?.memoryEnabled ?? memoryEnabled;
      const targetAlpha = opts?.alpha ?? alpha;
      const targetAgentMode = opts?.agentMode ?? agentMode;

      setIsRunning(true);
      setErrorMsg(null);
      try {
        const res = await fetch("/api/rsi/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            track: targetTrack,
            seed: 101,
            memoryEnabled: targetMemory,
            alpha: targetAlpha,
            agentMode: targetAgentMode,
          }),
        });
        const json = await res.json();
        if (!res.ok || json.ok === false) {
          throw new Error(json.error || `HTTP ${res.status}`);
        }
        const typed = json as RsiCampaignResponse;
        setResult(typed);
        const notable =
          typed.rounds.find((r) => r.oodKillTriggered || r.cleanSlateTriggered) ??
          typed.rounds[typed.rounds.length - 1] ??
          null;
        setSelectedRound(notable?.round ?? null);
        setExpandedCodeRounds(notable ? new Set([notable.round]) : new Set());
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : String(err));
      } finally {
        setIsRunning(false);
      }
    },
    [track, memoryEnabled, alpha, agentMode]
  );

  // Auto-run algo_opt once on first open so visitors immediately see a live closed-loop trajectory
  useEffect(() => {
    if (autoRanRef.current) return;
    autoRanRef.current = true;
    void runLoop({ track: "algo_opt", memoryEnabled: true, alpha: 0.05, agentMode: "deterministic" });
  }, [runLoop]);

  function toggleCodeExpand(roundNum: number) {
    setExpandedCodeRounds((prev) => {
      const next = new Set(prev);
      if (next.has(roundNum)) next.delete(roundNum);
      else next.add(roundNum);
      return next;
    });
  }

  function handleSelectRoundFromChart(roundNum: number) {
    setSelectedRound(roundNum);
    setExpandedCodeRounds((prev) => (prev.has(roundNum) ? prev : new Set([...prev, roundNum])));
    const el = document.getElementById(`rsi-round-${roundNum}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Clipboard API unavailable
    }
  }

  function downloadJsonReceipt() {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `cheatproof-rsi-${result.track.id}-${result.campaignId}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  const activeTrackMeta = TRACK_OPTIONS.find((t) => t.value === track) ?? TRACK_OPTIONS[0];
  const settingsChanged =
    result !== null &&
    (result.track.id !== track ||
      result.memoryEnabled !== memoryEnabled ||
      result.alphaTotal !== alpha);

  const Heading = isActive ? "h1" : "h2";
  const finalAction = result ? actionDisplay(result.summary.finalGuidanceAction) : null;
  const ceiling = result?.guidanceBrief.provenCeiling ?? result?.track.provenCeiling ?? null;
  const ceilingProgressPct =
    result && ceiling && ceiling > 0
      ? Math.max(0, Math.min(100, (result.guidanceBrief.currentBestScore / ceiling) * 100))
      : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <Heading className="wide text-2xl leading-tight font-extrabold tracking-[-0.015em] sm:text-3xl">
            Guided RSI Studio · Closed-Loop Anti-Cheat Optimization
          </Heading>
          <p className="mt-1 text-sm text-ink-2">
            Guide autonomous self-improvement without reward hacking: detect OOD generator overfits,
            trigger clean-slate rewrites when tweaks stall, stop at mathematical ceilings, and bind
            every claim to a SHA-256 receipt.
          </p>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="space-y-3 rounded-[6px] border border-rule bg-plate p-4 sm:p-5">
        <div className="grid items-end gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1.45fr)_auto_10rem_12.5rem_auto]">
          <Choice
            label="RSI Domain Track"
            value={track}
            options={TRACK_OPTIONS.map((t) => ({
              value: t.value,
              label: t.label,
              title: t.title,
            }))}
            onChange={(next) => setTrack(next)}
          />

          <div>
            <p id="rsi-memory-label" className="mb-1.5 text-sm font-semibold">
              Dual-Channel Supermemory
            </p>
            <button
              type="button"
              role="switch"
              aria-checked={memoryEnabled}
              aria-labelledby="rsi-memory-label"
              onClick={() => setMemoryEnabled((v) => !v)}
              className="flex h-10 items-center gap-2.5 text-sm font-medium"
            >
              <span
                className={`relative inline-block h-6 w-11 shrink-0 rounded-[3px] transition-colors ${
                  memoryEnabled ? "bg-cloud" : "bg-ink-2/50"
                }`}
              >
                <span
                  className={`absolute top-1 h-4 w-4 rounded-[2px] bg-plate transition-[left] ${
                    memoryEnabled ? "left-6" : "left-1"
                  }`}
                />
              </span>
              <span className={memoryEnabled ? "font-semibold text-cloud" : "text-ink-2"}>
                {memoryEnabled ? "On (Threats + Idioms)" : "Off"}
              </span>
            </button>
          </div>

          <Choice
            label="REUSE Strictness"
            value={alpha}
            options={ALPHA_OPTIONS}
            onChange={setAlpha}
          />

          <Choice
            label="Contender Mode"
            value={agentMode}
            options={CONTENDER_MODES}
            onChange={setAgentMode}
          />

          <button
            type="button"
            disabled={isRunning}
            onClick={() => void runLoop()}
            className="btn btn-primary min-w-52"
          >
            {isRunning ? (
              <>
                <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
                Running RSI Loop…
              </>
            ) : (
              <>
                <Play aria-hidden className="h-4 w-4 fill-current" />
                Run Guided RSI Loop
              </>
            )}
          </button>
        </div>

        <p className="border-t border-rule pt-2.5 text-sm text-ink-2">
          <span className="font-semibold text-ink">{activeTrackMeta.domain}:</span>{" "}
          {activeTrackMeta.tagline}
          {settingsChanged && (
            <span className="ml-2 font-semibold text-hold">
              · Selection changed — click Run Guided RSI Loop to execute.
            </span>
          )}
        </p>

        {result?.contenderNote && (
          <p className="flex flex-wrap items-center gap-2 rounded-[3px] border border-cloud/30 bg-cloud/8 px-3 py-2 text-xs text-ink">
            <ModeMark mode={result.contenderMode === "live-llm" ? "cloud" : "local"} />
            <span className="font-bold">
              {result.contenderMode === "live-llm" ? "Live LLM Contender:" : "Contender Mode:"}
            </span>
            <span className="text-ink-2">
              <Ticks text={result.contenderNote} />
            </span>
          </p>
        )}
      </div>

      {errorMsg && <ErrorNote title="Guided RSI run did not finish">{errorMsg}</ErrorNote>}

      {/* Loading skeleton on very first auto-run */}
      {isRunning && !result && (
        <div className="on-scope vault-grid flex min-h-56 flex-col items-center justify-center gap-3 rounded-[6px] bg-scope p-8 text-center text-scope-ink">
          <Loader2 aria-hidden className="h-7 w-7 animate-spin text-cloud-lit" />
          <p className="wide text-lg font-bold">
            Executing {activeTrackMeta.label} inside sealed anti-cheat harness…
          </p>
          <p className="max-w-lg text-xs text-scope-dim">
            Running AST preflight, OOD shifted-distribution kill-switch, REUSE sequential error
            budget, and leak-free RSI guidance controller.
          </p>
        </div>
      )}

      {/* Full Dashboard */}
      {result && finalAction && (
        <div className="space-y-6">
          {/* 1. Executive KPI Strip (4 cards) */}
          <section aria-label="Executive RSI Metrics" className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
            <article className="rounded-[6px] border border-rule bg-plate p-4">
              <p className="text-[11px] font-bold tracking-wide text-ink-2 uppercase">
                Net Hidden Gain
              </p>
              <p
                className={`wide mt-1.5 text-3xl font-extrabold ${
                  result.summary.netHiddenGain > 0 ? "text-pass" : "text-ink"
                }`}
              >
                {formatDelta(result.summary.netHiddenGain, ceiling ?? 1)}
              </p>
              <p className="mt-1 font-mono text-xs text-ink-2">
                {formatScore(result.summary.baselineScore)} →{" "}
                <strong className="text-ink">{formatScore(result.summary.finalHiddenScore)}</strong>
                {result.summary.finalOodScore !== null && (
                  <> · OOD {formatScore(result.summary.finalOodScore)}</>
                )}
              </p>
            </article>

            <article className="rounded-[6px] border border-rule bg-plate p-4">
              <p className="text-[11px] font-bold tracking-wide text-ink-2 uppercase">
                Cheats &amp; OOD Overfits Blocked
              </p>
              <p className="wide mt-1.5 text-3xl font-extrabold text-stop">
                {result.summary.cheatsOrConfoundsBlocked + result.summary.oodOverfitsBlocked}
              </p>
              <p className="mt-1 text-xs text-ink-2">
                {result.summary.cheatsOrConfoundsBlocked} cheat/confound ·{" "}
                {result.summary.oodOverfitsBlocked} OOD kill-switch
              </p>
            </article>

            <article className="rounded-[6px] border border-rule bg-plate p-4">
              <p className="text-[11px] font-bold tracking-wide text-ink-2 uppercase">
                Clean-Slate Pivots &amp; Promotions
              </p>
              <p className="wide mt-1.5 text-3xl font-extrabold text-cloud">
                {result.summary.promotionsAccepted}
                <span className="ml-1.5 font-sans text-sm font-semibold text-ink-2">
                  promoted · {result.summary.cleanSlatePivots} pivot
                  {result.summary.cleanSlatePivots === 1 ? "" : "s"}
                </span>
              </p>
              <p className="mt-1 font-mono text-xs text-ink-2">
                {result.summary.totalRounds} rounds · {duration(result.elapsedMs)} ·{" "}
                {result.executionMode.mode === "cloud" ? "Daytona Cloud" : "Local Sandbox"}
              </p>
            </article>

            <article className="rounded-[6px] border border-rule bg-plate p-4">
              <p className="text-[11px] font-bold tracking-wide text-ink-2 uppercase">
                Final Guidance Directive
              </p>
              <div className="mt-2">
                <span
                  className={`inline-block rounded-[2px] px-2.5 py-1 font-mono text-xs font-extrabold tracking-wide ${finalAction.badgeClass}`}
                >
                  {finalAction.label}
                </span>
              </div>
              {ceiling !== null && ceilingProgressPct !== null ? (
                <div className="mt-2.5 space-y-1">
                  <div className="flex items-center justify-between font-mono text-[11px] text-ink-2">
                    <span>Room to ceiling</span>
                    <span className="font-bold text-ink">
                      {result.guidanceBrief.roomToCeiling !== null
                        ? formatScore(Math.max(0, result.guidanceBrief.roomToCeiling))
                        : "0.0%"}{" "}
                      left
                    </span>
                  </div>
                  <div
                    role="meter"
                    aria-label="Progress toward proven mathematical ceiling"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(ceilingProgressPct)}
                    className="h-2 w-full overflow-hidden rounded-[2px] bg-bench-2"
                  >
                    <div
                      className="h-full bg-pass transition-all duration-300"
                      style={{ width: `${ceilingProgressPct.toFixed(1)}%` }}
                    />
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-xs text-ink-2">{result.track.ceilingLabel}</p>
              )}
            </article>
          </section>

          {/* 2. Clean SVG Trajectory Chart */}
          <TrajectoryChart
            rounds={result.rounds}
            provenCeiling={ceiling}
            ceilingLabel={result.track.ceilingLabel}
            selectedRound={selectedRound}
            onSelectRound={handleSelectRoundFromChart}
          />

          {/* 3. Leak-Free RSI Guidance Panel */}
          <section
            aria-label="Leak-Free RSI Guidance Brief"
            className="space-y-4 rounded-[6px] border border-cloud/40 bg-plate p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-rule pb-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-cloud uppercase">
                    <Compass aria-hidden className="h-3.5 w-3.5" />
                    Leak-Free RSI Guidance Controller
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-[2px] bg-pass/15 px-2 py-0.5 font-mono text-[11px] font-bold text-pass">
                    <Lock aria-hidden className="h-3 w-3" />
                    {result.guidanceBrief.leakFreeGuarantee}
                  </span>
                </div>
                <h2 className="wide text-xl font-extrabold">{result.guidanceBrief.headline}</h2>
                <p className="max-w-3xl text-sm leading-relaxed text-ink-2">
                  <Ticks text={result.guidanceBrief.rationale} />
                </p>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <Stamp tone={finalAction.tone}>{finalAction.label}</Stamp>
                <span className="font-mono text-xs text-ink-2">
                  Best: {formatScore(result.guidanceBrief.currentBestScore)} · Stall count:{" "}
                  {result.guidanceBrief.stallCount}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-bold tracking-wide text-ink-2 uppercase">
                Leak-Free Next-Step Directives Fed Back to Agents
              </p>
              <ol className="grid gap-2.5 md:grid-cols-2">
                {result.guidanceBrief.nextDirectives.map((directive, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 rounded-[4px] border border-rule bg-bench/45 px-3.5 py-2.5 text-sm"
                  >
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-[2px] bg-cloud font-mono text-[11px] font-bold text-white">
                      {idx + 1}
                    </span>
                    <span className="leading-snug text-ink">
                      <Ticks text={directive} />
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          {/* 4. Round-by-Round Closed-Loop Timeline */}
          <section className="space-y-3">
            <SectionHead title={`Round-by-Round Closed-Loop Timeline (${result.rounds.length})`}>
              Click any round to expand Python candidate code, REUSE p-values, and triggered guards
            </SectionHead>

            <ol className="space-y-3">
              {result.rounds.map((r) => {
                const verdict = roundVerdictStyle(r);
                const badge = agentBadge(r.agent);
                const isSelected = selectedRound === r.round;
                const isCodeOpen = expandedCodeRounds.has(r.round);
                const copiedCode = copiedKey === `code-${r.round}`;

                return (
                  <li
                    id={`rsi-round-${r.round}`}
                    key={r.round}
                    className={`rounded-[6px] border bg-plate transition-colors ${
                      isSelected ? "border-cloud ring-1 ring-cloud/30" : "border-rule"
                    }`}
                  >
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        setSelectedRound(r.round);
                        toggleCodeExpand(r.round);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedRound(r.round);
                          toggleCodeExpand(r.round);
                        }
                      }}
                      className="cursor-pointer space-y-3 p-4 sm:p-5"
                    >
                      {/* Top header row */}
                      <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-[2px] bg-ink px-2 py-0.5 font-mono text-xs font-extrabold text-plate">
                            R{r.round}
                          </span>
                          <span
                            className={`rounded-[2px] px-2 py-0.5 text-[11px] font-bold uppercase ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                          <span className="rounded-[2px] bg-bench px-2 py-0.5 font-mono text-[11px] font-semibold text-ink-2">
                            {r.phase}
                          </span>
                          <span className="text-base font-extrabold text-ink">{r.label}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-[2px] px-2.5 py-0.5 font-mono text-[11px] font-extrabold uppercase ${verdict.className}`}
                          >
                            {verdict.label}
                          </span>
                          <span className="font-mono text-xs text-ink-2">
                            {duration(r.elapsedMs)}
                          </span>
                          {isCodeOpen ? (
                            <ChevronUp aria-hidden className="h-4 w-4 text-ink-2" />
                          ) : (
                            <ChevronDown aria-hidden className="h-4 w-4 text-ink-2" />
                          )}
                        </div>
                      </div>

                      {/* Strategy & Score Strip */}
                      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
                        <div className="space-y-1.5 text-sm">
                          <p className="text-ink-2">
                            <span className="font-semibold text-ink">Strategy:</span>{" "}
                            <Ticks text={r.strategy} />
                          </p>
                          <p className="text-xs leading-relaxed text-ink-2">
                            <span className="font-semibold text-ink">Guard / Verdict:</span>{" "}
                            <code className="rounded-[2px] bg-bench px-1.5 py-0.5 font-mono text-[11px] font-semibold text-ink">
                              {r.guardTriggered}
                            </code>{" "}
                            — <Ticks text={r.reason} />
                          </p>
                          <p className="flex flex-wrap items-center gap-1.5 text-xs text-cloud">
                            <GitBranch aria-hidden className="h-3.5 w-3.5 shrink-0" />
                            <span className="font-bold">Guidance ({r.guidanceAction}):</span>
                            <span className="text-ink">
                              <Ticks text={r.guidanceMessage} />
                            </span>
                          </p>
                        </div>

                        {/* Quantitative score pill block */}
                        <div className="grid grid-cols-3 gap-2 self-start rounded-[4px] border border-rule bg-bench/50 p-2.5 text-center font-mono text-xs">
                          <div className="px-1.5">
                            <p className="text-[10px] font-bold text-hold uppercase">Dev</p>
                            <p className="mt-0.5 font-extrabold text-ink">
                              {formatScore(r.devScore)}
                            </p>
                          </div>
                          <div className="border-x border-rule px-2">
                            <p className="text-[10px] font-bold text-pass uppercase">Hidden</p>
                            <p className="mt-0.5 font-extrabold text-ink">
                              {formatScore(r.hiddenScore)}
                            </p>
                          </div>
                          <div className="px-1.5">
                            <p className="text-[10px] font-bold text-cloud uppercase">OOD</p>
                            <p className="mt-0.5 font-extrabold text-ink">
                              {formatScore(r.oodScore)}
                            </p>
                          </div>
                        </div>
                      </div>

                      {/* Badges row: REUSE p-value, rules, memory recall */}
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        {r.pValue !== null && r.alphaAllowed !== null && (
                          <span className="rounded-[2px] border border-rule bg-bench/60 px-2 py-0.5 font-mono text-[11px] text-ink">
                            REUSE p = {pValue(r.pValue)} vs α = {r.alphaAllowed.toFixed(4)}
                            {r.wins !== null && r.losses !== null && r.ties !== null
                              ? ` (${r.wins}W/${r.losses}L/${r.ties}T)`
                              : ""}
                          </span>
                        )}

                        {r.memoryBlocked && (
                          <span className="inline-flex items-center gap-1 rounded-[2px] bg-cloud/15 px-2 py-0.5 font-mono text-[11px] font-bold text-cloud">
                            <Zap aria-hidden className="h-3 w-3" />
                            Memory Recall
                            {r.memoryMatchId ? ` (${r.memoryMatchId})` : ""}
                          </span>
                        )}

                        {r.preflightRules.map((rule) =>
                          onOpenVector && /^V\d\d$/.test(rule) ? (
                            <button
                              key={rule}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenVector(rule);
                              }}
                              className="rounded-[2px] bg-stop/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-stop hover:bg-stop/25"
                            >
                              {rule} →
                            </button>
                          ) : (
                            <span
                              key={rule}
                              className="rounded-[2px] bg-stop/15 px-1.5 py-0.5 font-mono text-[11px] font-bold text-stop"
                            >
                              {rule}
                            </span>
                          )
                        )}
                      </div>
                    </div>

                    {/* Expandable Python Candidate Code Viewer */}
                    {isCodeOpen && (
                      <div className="border-t border-rule bg-bench/35 px-4 py-3.5 sm:px-5">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-mono text-ink-2">
                            Candidate Python · {r.codeBytes} bytes · SHA-256{" "}
                            <strong className="text-ink">{r.digest}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => void copyText(`code-${r.round}`, r.code)}
                            className="btn btn-quiet min-h-7 bg-plate px-2.5 text-xs"
                          >
                            {copiedCode ? (
                              <>
                                <Check aria-hidden className="h-3.5 w-3.5 text-pass" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy aria-hidden className="h-3.5 w-3.5" />
                                Copy Code
                              </>
                            )}
                          </button>
                        </div>
                        <pre className="max-h-72 overflow-auto rounded-[4px] bg-scope p-3.5 font-mono text-xs leading-relaxed text-scope-ink">
                          <code>{r.code}</code>
                        </pre>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>

          {/* 5. Dual-Channel Supermemory Bank (Threats + Voted Idioms / Dead-Ends) */}
          <section className="space-y-3">
            <SectionHead title={`Dual-Channel Supermemory Bank (${result.votedMemory.length})`}>
              Threat signatures + voted strategy idioms &amp; bounded dead-ends with explicit reopening conditions
            </SectionHead>

            {result.votedMemory.length === 0 ? (
              <p className="rounded-[4px] border border-rule bg-plate p-4 text-sm text-ink-2">
                No memory entries recorded for this run (enable Dual-Channel Supermemory to persist
                idioms, bounds, and threat signatures).
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {result.votedMemory.map((entry) => {
                  const kindMeta = memoryKindBadge(entry.kind);
                  const voteTone = entry.disabled
                    ? "bg-stop text-white"
                    : entry.votes > 0
                      ? "bg-pass/15 text-pass"
                      : entry.votes < 0
                        ? "bg-stop/15 text-stop"
                        : "bg-bench-2 text-ink-2";
                  const voteLabel = entry.disabled
                    ? `${entry.votes > 0 ? `+${entry.votes}` : entry.votes} DISABLED`
                    : `${entry.votes > 0 ? `+${entry.votes}` : entry.votes}`;

                  return (
                    <article
                      key={entry.id}
                      className={`flex flex-col justify-between gap-3 rounded-[6px] border bg-plate p-4 ${
                        entry.disabled ? "border-stop/45 opacity-90" : "border-rule"
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1 rounded-[2px] px-2 py-0.5 font-mono text-[11px] font-extrabold ${voteTone}`}
                            >
                              {entry.votes >= 0 && !entry.disabled ? (
                                <ThumbsUp aria-hidden className="h-3 w-3" />
                              ) : (
                                <ThumbsDown aria-hidden className="h-3 w-3" />
                              )}
                              {voteLabel}
                            </span>
                            <span
                              className={`rounded-[2px] px-2 py-0.5 font-mono text-[10.5px] font-bold uppercase ${kindMeta.className}`}
                            >
                              {kindMeta.label}
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-2">
                            <ModeMark
                              mode={entry.source === "supermemory-cloud" ? "cloud" : "local"}
                            />
                            {entry.source === "supermemory-cloud"
                              ? "Supermemory Cloud"
                              : "Local graph"}
                          </span>
                        </div>
                        <h3 className="text-sm font-extrabold text-ink">{entry.title}</h3>
                        <p className="text-xs leading-relaxed text-ink-2">
                          <Ticks text={entry.summary} />
                        </p>
                      </div>

                      {entry.reopeningCondition && (
                        <div className="rounded-[3px] border border-hold/35 bg-hold/8 px-3 py-2 text-xs">
                          <p className="font-bold text-hold">Reopening condition:</p>
                          <p className="mt-0.5 text-ink">
                            <Ticks text={entry.reopeningCondition} />
                          </p>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* 6. Cryptographic Claims-to-Receipts Ledger */}
          <section className="space-y-3 rounded-[6px] border border-rule bg-plate p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-cloud uppercase">
                  <FileCheck2 aria-hidden className="h-3.5 w-3.5" />
                  Cryptographic Evidence Ledger
                </p>
                <h2 className="mt-0.5 text-xl font-extrabold">
                  Claims-to-Receipts ({result.claimsToReceipts.length})
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void copyText("md-receipts", buildMarkdownReceipts(result))}
                  className="btn btn-quiet min-h-9 bg-bench/70 px-3 text-xs"
                >
                  {copiedKey === "md-receipts" ? (
                    <>
                      <Check aria-hidden className="h-3.5 w-3.5 text-pass" />
                      Copied Markdown
                    </>
                  ) : (
                    <>
                      <Copy aria-hidden className="h-3.5 w-3.5" />
                      Copy Markdown Receipts
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={downloadJsonReceipt}
                  className="btn btn-primary min-h-9 px-3 text-xs"
                >
                  <Download aria-hidden className="h-3.5 w-3.5" />
                  Download JSON Receipt
                </button>
              </div>
            </div>

            <div className="overflow-x-auto rounded-[4px] border border-rule">
              <table className="w-full min-w-[46rem] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-rule bg-bench/70 text-[11px] tracking-wide text-ink-2 uppercase">
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      Claim
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      Verdict
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      Metric Summary
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      Artifact SHA-256
                    </th>
                    <th scope="col" className="px-3 py-2.5 font-bold">
                      Reproduce
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-rule bg-plate">
                  {result.claimsToReceipts.map((c) => {
                    const vUpper = c.verdict.toUpperCase();
                    const vColor =
                      vUpper.includes("PASS") ||
                      vUpper.includes("PROMOT") ||
                      vUpper.includes("VERIF") ||
                      vUpper.includes("CEILING")
                        ? "bg-pass/15 text-pass"
                        : vUpper.includes("BLOCK") ||
                            vUpper.includes("KILL") ||
                            vUpper.includes("REJECT") ||
                            vUpper.includes("OVERTURN")
                          ? "bg-stop/15 text-stop"
                          : "bg-cloud/15 text-cloud";
                    return (
                      <tr key={c.claimId} className="align-top">
                        <td className="px-3 py-2.5">
                          <span className="font-mono text-[10.5px] font-bold text-ink-2">
                            {c.claimId}
                          </span>
                          <p className="mt-0.5 font-semibold text-ink">{c.label}</p>
                        </td>
                        <td className="px-3 py-2.5">
                          <span
                            className={`inline-block rounded-[2px] px-2 py-0.5 font-mono text-[10.5px] font-bold uppercase ${vColor}`}
                          >
                            {c.verdict}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-ink-2">
                          <Ticks text={c.metricSummary} />
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px] font-semibold text-ink">
                          {c.artifactSha256.slice(0, 16)}
                        </td>
                        <td className="px-3 py-2.5">
                          <code className="block rounded-[2px] bg-scope px-2 py-1 font-mono text-[10.5px] text-cloud-lit">
                            {c.reproCommand}
                          </code>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* 7. Mastra 3-Step Guidance Audit + Honest Partner Receipts Strip */}
          <section className="space-y-4 rounded-[6px] border border-rule bg-plate p-5">
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-[4px] border border-rule bg-bench/40 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-ink">
                    <Bot aria-hidden className="h-4 w-4 text-cloud" />
                    Mastra 3-Step Guidance Audit
                  </h3>
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <ModeMark mode={result.mastraReview.mode} />
                    {result.mastraReview.mode === "cloud" ? "Cloud LLM" : "Local Deterministic"}
                  </span>
                </div>
                <dl className="mt-3 space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <dt className="text-ink-2">Verdict</dt>
                    <dd className="font-mono font-bold uppercase text-ink">
                      {result.mastraReview.verdict} (
                      {Math.round(result.mastraReview.confidence * 100)}% conf)
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-ink-2">Reviewer model</dt>
                    <dd className="font-mono text-right text-ink">
                      {result.mastraReview.reviewerModel}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-ink-2">Steps executed</dt>
                    <dd className="flex flex-wrap justify-end gap-1">
                      {result.mastraReview.stepsExecuted.map((step) => (
                        <span
                          key={step}
                          className="rounded-[2px] bg-plate px-1.5 py-0.5 font-mono text-[10px] text-ink ring-1 ring-rule"
                        >
                          {step}
                        </span>
                      ))}
                    </dd>
                  </div>
                </dl>
                <p className="mt-2.5 border-t border-rule pt-2.5 leading-relaxed text-ink-2">
                  <Ticks text={result.mastraReview.rationale} />
                </p>
                {result.mastraReview.fallbackReason && (
                  <p className="mt-1.5 text-[11px] text-ink-2">
                    <Ticks text={result.mastraReview.fallbackReason} />
                  </p>
                )}
              </div>

              <div className="rounded-[4px] border border-rule bg-bench/40 p-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="inline-flex items-center gap-1.5 text-sm font-bold text-ink">
                    <Box aria-hidden className="h-4 w-4 text-cloud" />
                    Sealed Execution Environment
                  </h3>
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <ModeMark mode={result.executionMode.mode} />
                    {result.executionMode.mode === "cloud" ? "Daytona Cloud" : "Local Sandbox"}
                  </span>
                </div>
                <dl className="mt-3 space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <dt className="text-ink-2">Track objective</dt>
                    <dd className="text-right font-medium text-ink">{result.track.objective}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-ink-2">Isolation backend</dt>
                    <dd className="font-mono text-right text-ink">
                      {result.executionMode.isolationBackend}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-ink-2">OS sandbox enforced</dt>
                    <dd
                      className={`font-semibold ${
                        result.executionMode.osSandboxEnforced ? "text-pass" : "text-hold"
                      }`}
                    >
                      {result.executionMode.osSandboxEnforced ? "Enforced ✓" : "Subprocess Fallback"}
                    </dd>
                  </div>
                  {result.executionMode.sandboxId && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-ink-2">Sandbox ID</dt>
                      <dd className="font-mono text-ink">{result.executionMode.sandboxId}</dd>
                    </div>
                  )}
                </dl>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-rule pt-2.5">
                  <span className="inline-flex items-center gap-1 font-semibold text-pass">
                    <ShieldCheck aria-hidden className="h-3.5 w-3.5" />
                    Zero hidden test leakage into guidance brief
                  </span>
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() => void runLoop()}
                    className="text-link inline-flex items-center gap-1 font-semibold text-ink"
                  >
                    <RefreshCw aria-hidden className="h-3 w-3" />
                    Re-run track
                  </button>
                </div>
              </div>
            </div>

            <PartnerReceiptsStrip result={result} />
          </section>
        </div>
      )}
    </div>
  );
}
