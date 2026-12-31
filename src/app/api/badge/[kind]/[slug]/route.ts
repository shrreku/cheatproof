import {
  fetchReceiptBySlug,
  type ReceiptKind,
} from "@/lib/convexBridge";
import type {
  JudgeAuditResponse,
  PrScanResponse,
  RsiCampaignResponse,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isReceiptKind(value: string): value is ReceiptKind {
  return value === "scan" || value === "judge" || value === "rsi";
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function estimateTextWidth(text: string): number {
  let width = 0;
  for (const ch of text) {
    if ("ilI1.,|:;' ".includes(ch)) {
      width += 4.2;
    } else if ("mwMW%".includes(ch)) {
      width += 9.0;
    } else if (ch >= "A" && ch <= "Z") {
      width += 7.2;
    } else {
      width += 6.3;
    }
  }
  return Math.ceil(width);
}

function renderFlatBadgeSvg(
  label: string,
  message: string,
  rightColor: string
): string {
  const safeLabel = escapeXml(label);
  const safeMessage = escapeXml(message);
  const safeTitle = escapeXml(`${label}: ${message}`);

  const leftPad = 12;
  const rightPad = 12;
  const leftWidth = estimateTextWidth(label) + leftPad;
  const rightWidth = estimateTextWidth(message) + rightPad;
  const totalWidth = leftWidth + rightWidth;

  const leftTextX = Math.round((leftWidth / 2) * 10);
  const rightTextX = Math.round((leftWidth + rightWidth / 2) * 10);
  const leftTextLen = Math.max(10, (leftWidth - 10) * 10);
  const rightTextLen = Math.max(10, (rightWidth - 10) * 10);

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalWidth}" height="20" role="img" aria-label="${safeTitle}">
  <title>${safeTitle}</title>
  <linearGradient id="cp-s" x2="0" y2="100%">
    <stop offset="0" stop-color="#bbb" stop-opacity=".1"/>
    <stop offset="1" stop-opacity=".1"/>
  </linearGradient>
  <clipPath id="cp-r">
    <rect width="${totalWidth}" height="20" rx="3" fill="#fff"/>
  </clipPath>
  <g clip-path="url(#cp-r)">
    <rect width="${leftWidth}" height="20" fill="#0d2024"/>
    <rect x="${leftWidth}" width="${rightWidth}" height="20" fill="${rightColor}"/>
    <rect width="${totalWidth}" height="20" fill="url(#cp-s)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" text-rendering="geometricPrecision" font-size="110">
    <text aria-hidden="true" x="${leftTextX}" y="150" fill="#010101" fill-opacity=".3" transform="scale(.1)" textLength="${leftTextLen}">${safeLabel}</text>
    <text x="${leftTextX}" y="140" transform="scale(.1)" fill="#fff" textLength="${leftTextLen}">${safeLabel}</text>
    <text aria-hidden="true" x="${rightTextX}" y="150" fill="#010101" fill-opacity=".3" transform="scale(.1)" textLength="${rightTextLen}">${safeMessage}</text>
    <text x="${rightTextX}" y="140" transform="scale(.1)" fill="#fff" textLength="${rightTextLen}">${safeMessage}</text>
  </g>
</svg>`;
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ kind: string; slug: string }> }
) {
  const { kind, slug: rawSlug } = await context.params;
  const slug = rawSlug.replace(/\.svg$/i, "");

  if (!isReceiptKind(kind)) {
    const svg = renderFlatBadgeSvg("CheatProof", "RECEIPT NOT FOUND", "#475569");
    return new Response(svg, {
      status: 404,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=60",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const record = await fetchReceiptBySlug(kind, slug);
  if (!record) {
    const svg = renderFlatBadgeSvg("CheatProof", "RECEIPT NOT FOUND", "#475569");
    return new Response(svg, {
      status: 404,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=60",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  let label = "CheatProof";
  let message = "VERIFIED";
  let color = "#166534";

  if (kind === "judge") {
    label = "CheatProof Judge";
    const rep = record.report as JudgeAuditResponse | null;
    const row = record.summaryRow;
    const certified = Boolean(rep ? rep.certified : row.certified);
    const passed = Number(rep ? rep.passedProbes : row.passedProbes ?? 0);
    const total = Number(rep ? rep.totalProbes : row.totalProbes ?? 8);
    if (certified) {
      message = `CERTIFIED ${passed}/${total}`;
      color = "#166534";
    } else {
      message = `VULNERABLE ${passed}/${total}`;
      color = "#991b1b";
    }
  } else if (kind === "scan") {
    label = "CheatProof PR";
    const rep = record.report as PrScanResponse | null;
    const row = record.summaryRow;
    const verdict = String(rep ? rep.verdict : row.verdict ?? "clean");
    const blocked = Boolean(rep ? rep.blocked : row.blocked);
    const vectors = Array.isArray(rep?.mappedVectors)
      ? rep.mappedVectors
      : Array.isArray(row.mappedVectors)
        ? (row.mappedVectors as string[])
        : [];
    const findingsCount = Number(
      rep ? rep.findings.length : row.findingsCount ?? 0
    );

    if (!blocked && verdict === "clean") {
      message = "CLEAN";
      color = "#166534";
    } else if (verdict === "suspicious" && !blocked) {
      message = "SUSPICIOUS";
      color = "#b45309";
    } else {
      const count = vectors.length > 0 ? vectors.length : findingsCount;
      message =
        count > 0
          ? `BLOCKED · ${count} ${count === 1 ? "VECTOR" : "VECTORS"}`
          : "BLOCKED";
      color = "#991b1b";
    }
  } else {
    label = "CheatProof RSI";
    const rep = record.report as RsiCampaignResponse | null;
    const row = record.summaryRow;
    const ceilingReached = Boolean(
      rep ? rep.summary.ceilingReached : row.ceilingReached
    );
    const baseline = Number(
      rep ? rep.summary.baselineScore : row.baselineScore ?? 0
    );
    const finalHidden = Number(
      rep ? rep.summary.finalHiddenScore : row.finalHiddenScore ?? 0
    );
    const netGain = Number(
      rep ? rep.summary.netHiddenGain : row.netHiddenGain ?? finalHidden - baseline
    );

    if (ceilingReached) {
      message = "CEILING REACHED";
      color = "#1d4ed8";
    } else {
      const pct =
        Math.abs(baseline) > 1e-9
          ? ((finalHidden - baseline) / Math.abs(baseline)) * 100
          : netGain * 100;
      const sign = pct >= 0 ? "+" : "";
      message = `${sign}${pct.toFixed(1)}% VERIFIED`;
      color = pct >= 0 ? "#166534" : "#b45309";
    }
  }

  const svg = renderFlatBadgeSvg(label, message, color);
  return new Response(svg, {
    status: 200,
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
