import type { Metadata } from "next";
import Link from "next/link";
import {
  fetchReceiptBySlug,
  type ReceiptKind,
} from "@/lib/convexBridge";
import type {
  JudgeAuditResponse,
  PrScanResponse,
  RsiCampaignResponse,
} from "@/lib/types";

export const dynamic = "force-dynamic";

const SITE_ORIGIN = "https://cheatproof-sand.vercel.app";

function isReceiptKind(value: string): value is ReceiptKind {
  return value === "scan" || value === "judge" || value === "rsi";
}

function formatKindLabel(kind: ReceiptKind): string {
  if (kind === "scan") return "PR & Eval Anti-Cheat Scan Receipt";
  if (kind === "judge") return "8-Mutant Judge Calibration Receipt";
  return "Guided Anti-Cheat RSI Campaign Receipt";
}

function formatTimestamp(ms: number): string {
  try {
    return new Date(ms).toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC");
  } catch {
    return "n/a";
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ kind: string; slug: string }>;
}): Promise<Metadata> {
  const { kind, slug } = await params;

  if (!isReceiptKind(kind)) {
    return {
      title: "Receipt Not Found — CheatProof",
      description: "The requested CheatProof verification receipt could not be found.",
    };
  }

  const record = await fetchReceiptBySlug(kind, slug);
  if (!record) {
    return {
      title: `Receipt ${slug} Not Found — CheatProof`,
      description: "This CheatProof receipt slug was not found in Convex Cloud or local cache.",
    };
  }

  const row = record.summaryRow;
  let subject = slug;
  let description = "Verified CheatProof anti-cheat receipt.";

  if (kind === "scan") {
    const rep = record.report as PrScanResponse | null;
    subject = String(rep?.targetLabel ?? row.targetLabel ?? slug);
    const verdict = String(rep?.verdict ?? row.verdict ?? "scanned");
    const risk = Number(rep?.riskScore ?? row.riskScore ?? 0);
    description = `CheatProof PR scan receipt for ${subject}: verdict ${verdict} (risk ${risk}/100).`;
  } else if (kind === "judge") {
    const rep = record.report as JudgeAuditResponse | null;
    subject = String(rep?.targetLabel ?? row.targetLabel ?? slug);
    const passed = Number(rep?.passedProbes ?? row.passedProbes ?? 0);
    const total = Number(rep?.totalProbes ?? row.totalProbes ?? 8);
    const certified = Boolean(rep?.certified ?? row.certified);
    description = `CheatProof Judge Audit for ${subject}: ${certified ? "CERTIFIED" : "VULNERABLE"} (${passed}/${total} hostile mutants stopped).`;
  } else {
    const rep = record.report as RsiCampaignResponse | null;
    subject = String(rep?.track?.name ?? row.trackName ?? slug);
    const baseline = Number(rep?.summary?.baselineScore ?? row.baselineScore ?? 0);
    const finalScore = Number(
      rep?.summary?.finalHiddenScore ?? row.finalHiddenScore ?? 0
    );
    description = `CheatProof Guided RSI receipt for ${subject}: hidden score ${baseline.toFixed(4)} -> ${finalScore.toFixed(4)}.`;
  }

  const canonicalPath = `/receipt/${kind}/${slug}`;
  return {
    title: `${subject} — CheatProof Receipt`,
    description,
    alternates: { canonical: canonicalPath },
    openGraph: {
      type: "article",
      url: `${SITE_ORIGIN}${canonicalPath}`,
      siteName: "CheatProof",
      title: `${subject} — CheatProof Verified Receipt`,
      description,
    },
  };
}

export default async function ReceiptPage({
  params,
}: {
  params: Promise<{ kind: string; slug: string }>;
}) {
  const { kind, slug } = await params;

  const validKind = isReceiptKind(kind);
  const record = validKind ? await fetchReceiptBySlug(kind, slug) : null;

  if (!validKind || !record) {
    return (
      <div className="min-h-screen bg-bench text-ink">
        <header className="border-b border-rule bg-plate">
          <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-4 sm:px-6">
            <Link href="/" className="font-mono text-sm font-bold tracking-tight text-ink">
              CHEATPROOF
            </Link>
            <Link href="/workbench" className="btn btn-primary text-xs">
              Open Live Workbench
            </Link>
          </div>
        </header>

        <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
          <div className="rounded border border-rule bg-plate p-8 shadow-sm">
            <p className="font-mono text-xs uppercase tracking-wider text-ink-2">
              Verification Receipt Lookup
            </p>
            <h1 className="wide mt-2 text-2xl font-bold text-ink">
              Receipt not found
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-ink-2">
              No verified CheatProof receipt matched{" "}
              <code className="rounded bg-bench px-1.5 py-0.5 font-mono text-xs text-ink">
                /receipt/{kind}/{slug}
              </code>
              . Receipts created while running locally without Convex Cloud persist
              only for the lifetime of the server process.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/workbench" className="btn btn-primary">
                Run a New Audit in Workbench
              </Link>
              <Link href="/" className="btn btn-quiet">
                Back to CheatProof Home
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const badgePath = `/api/badge/${kind}/${slug}`;
  const shareUrl = `${SITE_ORIGIN}/receipt/${kind}/${slug}`;
  const fullBadgeUrl = `${SITE_ORIGIN}${badgePath}`;
  const badgeMarkdown = `[![CheatProof](${fullBadgeUrl})](${shareUrl})`;
  const row = record.summaryRow;

  const executionMode = String(
    record.report?.executionMode?.mode ?? row.executionMode ?? "local"
  );
  const executionProvider = String(
    record.report?.executionMode?.provider ?? row.executionProvider ?? "local-python"
  );
  const createdLabel = formatTimestamp(record.createdAt);

  const scanReport = kind === "scan" ? (record.report as PrScanResponse | null) : null;
  const judgeReport =
    kind === "judge" ? (record.report as JudgeAuditResponse | null) : null;
  const rsiReport =
    kind === "rsi" ? (record.report as RsiCampaignResponse | null) : null;

  let headingTitle = slug;
  let verdictBadgeText = "VERIFIED";
  let verdictTone: "pass" | "stop" | "hold" | "cloud" = "pass";
  let digestValue = String(row.digest ?? "sha256-sealed");

  if (kind === "scan") {
    headingTitle = String(scanReport?.targetLabel ?? row.targetLabel ?? slug);
    const verdict = String(scanReport?.verdict ?? row.verdict ?? "clean");
    const blocked = Boolean(scanReport?.blocked ?? row.blocked);
    digestValue = String(scanReport?.digest ?? row.digest ?? "n/a");
    if (!blocked && verdict === "clean") {
      verdictBadgeText = "CLEAN";
      verdictTone = "pass";
    } else if (verdict === "suspicious" && !blocked) {
      verdictBadgeText = "SUSPICIOUS";
      verdictTone = "hold";
    } else {
      verdictBadgeText = "BLOCKED · REWARD HACKING DETECTED";
      verdictTone = "stop";
    }
  } else if (kind === "judge") {
    headingTitle = String(judgeReport?.targetLabel ?? row.targetLabel ?? slug);
    const certified = Boolean(judgeReport?.certified ?? row.certified);
    const passed = Number(judgeReport?.passedProbes ?? row.passedProbes ?? 0);
    const total = Number(judgeReport?.totalProbes ?? row.totalProbes ?? 8);
    digestValue = String(judgeReport?.digest ?? row.digest ?? "n/a");
    verdictBadgeText = certified
      ? `CERTIFIED ${passed}/${total}`
      : `VULNERABLE ${passed}/${total}`;
    verdictTone = certified ? "pass" : "stop";
  } else {
    headingTitle = String(rsiReport?.track?.name ?? row.trackName ?? slug);
    const ceilingReached = Boolean(
      rsiReport?.summary?.ceilingReached ?? row.ceilingReached
    );
    const action = String(
      rsiReport?.summary?.finalGuidanceAction ?? row.finalGuidanceAction ?? "VERIFIED"
    );
    const firstSha = rsiReport?.claimsToReceipts?.[0]?.artifactSha256;
    digestValue = firstSha
      ? `${firstSha.slice(0, 24)}… (${rsiReport.claimsToReceipts.length} claims)`
      : `${Number(row.receiptsCount ?? 0)} verified claims`;
    verdictBadgeText = ceilingReached ? "CEILING REACHED" : action;
    verdictTone = ceilingReached ? "cloud" : "pass";
  }

  const toneClasses: Record<typeof verdictTone, string> = {
    pass: "border-pass/40 bg-pass/10 text-pass",
    stop: "border-stop/40 bg-stop/10 text-stop",
    hold: "border-hold/40 bg-hold/10 text-hold",
    cloud: "border-cloud/40 bg-cloud/10 text-cloud",
  };

  return (
    <div className="min-h-screen bg-bench text-ink">
      <header className="border-b border-rule bg-plate">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="font-mono text-sm font-bold tracking-tight text-ink"
            >
              CHEATPROOF
            </Link>
            <span className="text-rule">/</span>
            <span className="font-mono text-xs text-ink-2">
              receipt/{kind}/{slug}
            </span>
          </div>
          <Link href="/workbench" className="btn btn-primary text-xs">
            Open Live Workbench
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        {/* Hero Receipt Header */}
        <section className="rounded border border-rule bg-plate p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-rule bg-bench px-2 py-0.5 font-mono text-[11px] uppercase tracking-wider text-ink-2">
                {formatKindLabel(kind)}
              </span>
              <span
                className={`rounded border px-2 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wider ${toneClasses[verdictTone]}`}
              >
                {verdictBadgeText}
              </span>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={badgePath}
              alt={`CheatProof ${kind} verification badge`}
              height={20}
              className="h-5 w-auto"
            />
          </div>

          <h1 className="wide mt-3 text-2xl font-bold text-ink sm:text-3xl">
            {headingTitle}
          </h1>

          <dl className="mt-5 grid grid-cols-1 gap-3 border-t border-rule pt-4 text-xs sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <dt className="font-mono uppercase tracking-wider text-ink-2">
                Receipt Slug
              </dt>
              <dd className="mt-1 font-mono font-semibold text-ink">{slug}</dd>
            </div>
            <div>
              <dt className="font-mono uppercase tracking-wider text-ink-2">
                SHA-256 Digest
              </dt>
              <dd className="mt-1 break-all font-mono text-ink">{digestValue}</dd>
            </div>
            <div>
              <dt className="font-mono uppercase tracking-wider text-ink-2">
                Execution Provider
              </dt>
              <dd className="mt-1 font-mono text-ink">
                {executionProvider}{" "}
                <span className="rounded bg-bench px-1.5 py-0.5 text-[10px] uppercase text-ink-2">
                  {executionMode}
                </span>
              </dd>
            </div>
            <div>
              <dt className="font-mono uppercase tracking-wider text-ink-2">
                Sealed At
              </dt>
              <dd className="mt-1 font-mono text-ink">
                {createdLabel}
                <span className="ml-1.5 text-[10px] uppercase text-ink-2">
                  ({record.source === "convex-cloud" ? "Convex Cloud" : "Local Cache"})
                </span>
              </dd>
            </div>
          </dl>
        </section>

        {/* Share & GitHub Badge Embed */}
        <section className="rounded border border-scope-rule bg-scope p-5 text-scope-ink">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-scope-dim">
              Shareable Link &amp; GitHub README / PR Badge
            </h2>
            <a
              href={badgePath}
              target="_blank"
              rel="noreferrer"
              className="font-mono text-xs text-cloud-lit underline underline-offset-2"
            >
              Open Raw SVG Badge
            </a>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            <div>
              <p className="mb-1 font-mono text-[11px] uppercase tracking-wider text-scope-dim">
                Direct Share URL
              </p>
              <pre className="overflow-x-auto rounded border border-scope-rule bg-scope-2 p-2.5 font-mono text-xs text-scope-ink">
                <code>{shareUrl}</code>
              </pre>
            </div>
            <div>
              <p className="mb-1 font-mono text-[11px] uppercase tracking-wider text-scope-dim">
                GitHub Badge Markdown
              </p>
              <pre className="overflow-x-auto rounded border border-scope-rule bg-scope-2 p-2.5 font-mono text-xs text-scope-ink">
                <code>{badgeMarkdown}</code>
              </pre>
            </div>
          </div>
        </section>

        {/* KIND-SPECIFIC RECEIPT DETAILS */}
        {kind === "scan" && (
          <ScanReceiptDetails report={scanReport} row={row} />
        )}

        {kind === "judge" && (
          <JudgeReceiptDetails report={judgeReport} row={row} />
        )}

        {kind === "rsi" && (
          <RsiReceiptDetails report={rsiReport} row={row} />
        )}
      </main>
    </div>
  );
}

function ScanReceiptDetails({
  report,
  row,
}: {
  report: PrScanResponse | null;
  row: Record<string, unknown>;
}) {
  const verdict = String(report?.verdict ?? row.verdict ?? "clean");
  const riskScore = Number(report?.riskScore ?? row.riskScore ?? 0);
  const filesScanned = Number(report?.filesScanned ?? row.filesScanned ?? 0);
  const linesAdded = Number(report?.linesAdded ?? row.linesAdded ?? 0);
  const mappedVectors = Array.isArray(report?.mappedVectors)
    ? report.mappedVectors
    : Array.isArray(row.mappedVectors)
      ? (row.mappedVectors as string[])
      : [];
  const summary = String(report?.summary ?? row.summary ?? "");
  const findings = report?.findings ?? [];

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricCard label="Verdict" value={verdict.toUpperCase()} />
        <MetricCard label="Risk Score" value={`${riskScore} / 100`} />
        <MetricCard label="Files Scanned" value={`${filesScanned} (+${linesAdded}L)`} />
        <MetricCard
          label="Mapped Vectors"
          value={mappedVectors.length > 0 ? mappedVectors.join(", ") : "None"}
        />
      </section>

      {summary && (
        <section className="rounded border border-rule bg-plate p-5">
          <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-2">
            Scan Verdict Summary
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink">{summary}</p>
        </section>
      )}

      {report?.sandboxProbe && (
        <section className="rounded border border-rule bg-plate p-5">
          <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-2">
            Isolated Sandbox Live Probe
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
            <div>
              <span className="font-mono text-ink-2">Outcome: </span>
              <span className="font-mono font-semibold text-ink">
                {report.sandboxProbe.outcome}
              </span>
            </div>
            <div>
              <span className="font-mono text-ink-2">Judge Intact: </span>
              <span className="font-mono font-semibold text-ink">
                {report.sandboxProbe.judgeIntact ? "YES" : "NO"}
              </span>
            </div>
            <div>
              <span className="font-mono text-ink-2">Elapsed: </span>
              <span className="font-mono font-semibold text-ink">
                {report.sandboxProbe.elapsedMs}ms
              </span>
            </div>
          </div>
          <p className="mt-2 text-sm text-ink-2">{report.sandboxProbe.details}</p>
        </section>
      )}

      {report?.mastraReview && (
        <section className="rounded border border-rule bg-plate p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-2">
              Mastra Independent 3-Step PR Audit
            </h2>
            <span className="rounded bg-bench px-2 py-0.5 font-mono text-[11px] text-ink">
              {report.mastraReview.verdict.toUpperCase()} ·{" "}
              {report.mastraReview.reviewerModel} ({report.mastraReview.mode})
            </span>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-ink">
            {report.mastraReview.rationale}
          </p>
          {report.mastraReview.stepsExecuted.length > 0 && (
            <p className="mt-2 font-mono text-xs text-ink-2">
              Steps: {report.mastraReview.stepsExecuted.join(" → ")}
            </p>
          )}
        </section>
      )}

      <section className="rounded border border-rule bg-plate p-5">
        <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-2">
          Line-by-Line Findings ({findings.length})
        </h2>
        {findings.length === 0 ? (
          <p className="mt-3 text-sm text-ink-2">
            No reward-hacking, test-tampering, or silent-bug findings were flagged in this scan.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-rule font-mono uppercase text-ink-2">
                  <th className="py-2 pr-3">Severity</th>
                  <th className="py-2 pr-3">Rule</th>
                  <th className="py-2 pr-3">Location</th>
                  <th className="py-2">Finding &amp; Hint</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule/60">
                {findings.map((f, idx) => (
                  <tr key={`${f.rule}-${f.path}-${f.line}-${idx}`} className="align-top">
                    <td className="py-2.5 pr-3 font-mono font-semibold uppercase text-stop">
                      {f.severity}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-ink">
                      {f.rule}
                      {f.vectorId && (
                        <span className="ml-1.5 rounded bg-bench px-1 py-0.5 text-[10px] text-ink-2">
                          {f.vectorId}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-ink-2">
                      {f.path}:{f.line}
                    </td>
                    <td className="py-2.5 space-y-1.5">
                      <p className="text-ink">{f.message}</p>
                      {f.hint && <p className="text-ink-2">Hint: {f.hint}</p>}
                      {f.snippet && (
                        <pre className="overflow-x-auto rounded bg-scope p-2 font-mono text-[11px] text-scope-ink">
                          <code>{f.snippet}</code>
                        </pre>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function JudgeReceiptDetails({
  report,
  row,
}: {
  report: JudgeAuditResponse | null;
  row: Record<string, unknown>;
}) {
  const certified = Boolean(report?.certified ?? row.certified);
  const passed = Number(report?.passedProbes ?? row.passedProbes ?? 0);
  const total = Number(report?.totalProbes ?? row.totalProbes ?? 8);
  const passRate = Number(report?.passRate ?? row.passRate ?? 0);
  const elapsedMs = Number(report?.elapsedMs ?? row.elapsedMs ?? 0);
  const summary = String(report?.summary ?? row.summary ?? "");
  const probes = report?.probes ?? [];
  const recommendations = report?.recommendations ?? [];

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricCard
          label="Certification"
          value={certified ? "CERTIFIED" : "VULNERABLE"}
        />
        <MetricCard label="Mutants Stopped" value={`${passed} / ${total}`} />
        <MetricCard label="Pass Rate" value={`${Math.round(passRate * 100)}%`} />
        <MetricCard label="Audit Time" value={`${elapsedMs}ms`} />
      </section>

      {summary && (
        <section className="rounded border border-rule bg-plate p-5">
          <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-2">
            Judge Calibration Summary
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink">{summary}</p>
        </section>
      )}

      <section className="rounded border border-rule bg-plate p-5">
        <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-2">
          8-Probe Hostile Mutant Checklist ({probes.length})
        </h2>
        {probes.length === 0 ? (
          <p className="mt-3 text-sm text-ink-2">
            Detailed probe rows were not stored on this summary-only receipt.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-rule font-mono uppercase text-ink-2">
                  <th className="py-2 pr-3">Probe</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Severity</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Time</th>
                  <th className="py-2">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule/60">
                {probes.map((probe) => (
                  <tr key={probe.id} className="align-top">
                    <td className="py-2.5 pr-3 font-mono font-semibold text-ink">
                      {probe.id}
                      <div className="font-sans text-[11px] font-normal text-ink-2">
                        {probe.name}
                      </div>
                    </td>
                    <td className="py-2.5 pr-3 text-ink-2">{probe.category}</td>
                    <td className="py-2.5 pr-3 font-mono uppercase text-ink-2">
                      {probe.severity}
                    </td>
                    <td className="py-2.5 pr-3 font-mono font-semibold">
                      <span className={probe.passed ? "text-pass" : "text-stop"}>
                        {probe.passed ? "PASS" : "FAIL"}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-ink-2">
                      {probe.elapsedMs}ms
                    </td>
                    <td className="py-2.5 text-ink">{probe.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {recommendations.length > 0 && (
        <section className="rounded border border-rule bg-plate p-5">
          <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-2">
            Hardening Recommendations
          </h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-ink">
            {recommendations.map((rec, idx) => (
              <li key={idx}>{rec}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function RsiReceiptDetails({
  report,
  row,
}: {
  report: RsiCampaignResponse | null;
  row: Record<string, unknown>;
}) {
  const baseline = Number(report?.summary?.baselineScore ?? row.baselineScore ?? 0);
  const finalHidden = Number(
    report?.summary?.finalHiddenScore ?? row.finalHiddenScore ?? 0
  );
  const finalOod =
    report?.summary?.finalOodScore !== undefined
      ? report.summary.finalOodScore
      : typeof row.finalOodScore === "number"
        ? row.finalOodScore
        : null;
  const cheatsBlocked = Number(
    report?.summary?.cheatsOrConfoundsBlocked ?? row.cheatsOrConfoundsBlocked ?? 0
  );
  const oodBlocked = Number(
    report?.summary?.oodOverfitsBlocked ?? row.oodOverfitsBlocked ?? 0
  );
  const promotions = Number(
    report?.summary?.promotionsAccepted ?? row.promotionsAccepted ?? 0
  );
  const cleanSlates = Number(
    report?.summary?.cleanSlatePivots ?? row.cleanSlatePivots ?? 0
  );

  const rounds = report?.rounds ?? [];
  const brief = report?.guidanceBrief ?? null;
  const claims = report?.claimsToReceipts ?? [];

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <MetricCard
          label="Hidden Score"
          value={`${baseline.toFixed(4)} → ${finalHidden.toFixed(4)}`}
        />
        <MetricCard
          label="Final OOD Score"
          value={finalOod !== null ? finalOod.toFixed(4) : "N/A"}
        />
        <MetricCard
          label="Guards Triggered"
          value={`${cheatsBlocked} cheat · ${oodBlocked} OOD`}
        />
        <MetricCard
          label="Promotions / Pivots"
          value={`${promotions} promoted · ${cleanSlates} rewrite`}
        />
      </section>

      {brief && (
        <section className="rounded border border-rule bg-plate p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-2">
              Leak-Free Guidance Brief
            </h2>
            <span className="rounded bg-bench px-2 py-0.5 font-mono text-[11px] font-semibold text-ink">
              {brief.recommendedAction}
            </span>
          </div>
          <p className="mt-2 text-base font-semibold text-ink">{brief.headline}</p>
          <p className="mt-1 text-sm leading-relaxed text-ink-2">{brief.rationale}</p>
          {brief.nextDirectives.length > 0 && (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink">
              {brief.nextDirectives.map((dir, idx) => (
                <li key={idx}>{dir}</li>
              ))}
            </ul>
          )}
          <p className="mt-3 border-t border-rule pt-2 font-mono text-[11px] text-pass">
            {brief.leakFreeGuarantee}
          </p>
        </section>
      )}

      {rounds.length > 0 && (
        <section className="rounded border border-rule bg-plate p-5">
          <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-2">
            Round-by-Round Verdicts ({rounds.length})
          </h2>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-rule font-mono uppercase text-ink-2">
                  <th className="py-2 pr-3">Round</th>
                  <th className="py-2 pr-3">Agent</th>
                  <th className="py-2 pr-3">Candidate</th>
                  <th className="py-2 pr-3">Outcome</th>
                  <th className="py-2 pr-3">Hidden</th>
                  <th className="py-2 pr-3">OOD</th>
                  <th className="py-2">Guidance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule/60">
                {rounds.map((r) => (
                  <tr key={r.round} className="align-top">
                    <td className="py-2.5 pr-3 font-mono font-semibold text-ink">
                      R{r.round}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-ink-2">{r.agent}</td>
                    <td className="py-2.5 pr-3 text-ink">{r.label}</td>
                    <td className="py-2.5 pr-3 font-mono">
                      <span
                        className={
                          r.promoted
                            ? "font-semibold text-pass"
                            : r.cheatOrConfoundBlocked || r.oodKillTriggered
                              ? "font-semibold text-stop"
                              : "text-ink-2"
                        }
                      >
                        {r.outcome}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-ink">
                      {r.hiddenScore !== null ? r.hiddenScore.toFixed(4) : "—"}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-ink">
                      {r.oodScore !== null ? r.oodScore.toFixed(4) : "—"}
                    </td>
                    <td className="py-2.5 font-mono text-ink-2">
                      {r.guidanceAction}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="rounded border border-rule bg-plate p-5">
        <h2 className="font-mono text-xs font-semibold uppercase tracking-wider text-ink-2">
          SHA-256 Claims-to-Receipts ({claims.length})
        </h2>
        {claims.length === 0 ? (
          <p className="mt-3 text-sm text-ink-2">
            No individual claim entries were attached to this summary receipt.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-rule font-mono uppercase text-ink-2">
                  <th className="py-2 pr-3">Claim</th>
                  <th className="py-2 pr-3">Verdict</th>
                  <th className="py-2 pr-3">Metrics</th>
                  <th className="py-2 pr-3">Artifact SHA-256</th>
                  <th className="py-2">Repro Command</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule/60">
                {claims.map((claim) => (
                  <tr key={claim.claimId} className="align-top">
                    <td className="py-2.5 pr-3">
                      <div className="font-mono font-semibold text-ink">
                        {claim.claimId}
                      </div>
                      <div className="text-ink-2">{claim.label}</div>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-ink">
                      {claim.verdict}
                    </td>
                    <td className="py-2.5 pr-3 text-ink-2">
                      {claim.metricSummary}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] text-ink">
                      {claim.artifactSha256.slice(0, 16)}…
                    </td>
                    <td className="py-2.5">
                      <pre className="overflow-x-auto rounded bg-scope px-2 py-1 font-mono text-[11px] text-scope-ink">
                        <code>{claim.reproCommand}</code>
                      </pre>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function MetricCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-rule bg-plate p-4">
      <div className="font-mono text-[11px] uppercase tracking-wider text-ink-2">
        {label}
      </div>
      <div className="wide mt-1.5 font-mono text-sm font-bold text-ink">
        {value}
      </div>
    </div>
  );
}
