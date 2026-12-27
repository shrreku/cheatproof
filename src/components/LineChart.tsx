"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

export interface ChartSeries {
  id: string;
  label: string;
  color: string;
  dash?: string;
  values: number[];
}

const PAD = { top: 14, right: 12, bottom: 26, left: 44 };
const LABEL_GAP = 17;

/** Pushes end labels apart so they never overlap, keeping their vertical order. */
function spreadLabels(ys: number[], min: number, max: number): number[] {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  for (let k = 1; k < order.length; k++) {
    order[k].y = Math.max(order[k].y, order[k - 1].y + LABEL_GAP);
  }
  const overflow = (order.at(-1)?.y ?? 0) - max;
  if (overflow > 0) {
    order[order.length - 1].y -= overflow;
    for (let k = order.length - 2; k >= 0; k--) {
      order[k].y = Math.min(order[k].y, order[k + 1].y - LABEL_GAP);
    }
  }
  const out: number[] = [];
  for (const o of order) out[o.i] = Math.max(min, o.y);
  return out;
}

export function LineChart({
  title,
  note,
  series,
  yMin = 0,
  yMax,
  yTicks,
  format,
  xName,
  xTotal,
  liveDot = false,
  height = 260,
  step = false,
}: {
  title: string;
  note: string;
  series: ChartSeries[];
  yMin?: number;
  yMax: number;
  yTicks: number[];
  format: (v: number) => string;
  xName: string;
  xTotal?: number;
  liveDot?: boolean;
  height?: number;
  step?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const count = series[0]?.values.length ?? 0;
  const totalCount = Math.max(count, xTotal ?? count);
  const labelled = width >= 440 && series.length > 1 && count >= totalCount;
  const right = labelled ? 136 : PAD.right;
  const innerW = Math.max(1, width - PAD.left - right);
  const innerH = height - PAD.top - PAD.bottom;
  const x = (i: number) => PAD.left + (i / Math.max(1, totalCount - 1)) * innerW;
  const y = (v: number) => PAD.top + innerH - ((v - yMin) / (yMax - yMin || 1)) * innerH;

  const path = (values: number[]) =>
    values
      .map((v, i) => {
        if (i === 0) return `M${x(0).toFixed(1)} ${y(v).toFixed(1)}`;
        const to = `L${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
        return step ? `L${x(i).toFixed(1)} ${y(values[i - 1]).toFixed(1)}${to}` : to;
      })
      .join("");

  const labelYs = spreadLabels(
    series.map((s) => y(s.values.at(-1) ?? 0)),
    PAD.top,
    PAD.top + innerH
  );
  const shown = hover === null ? null : Math.min(hover, count - 1);

  function onMove(e: PointerEvent<SVGSVGElement>) {
    if (count === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const t = (e.clientX - rect.left - PAD.left) / innerW;
    setHover(Math.min(count - 1, Math.round(Math.min(1, Math.max(0, t)) * (totalCount - 1))));
  }

  function onKey(e: KeyboardEvent<SVGSVGElement>) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const delta = e.key === "ArrowLeft" ? -1 : 1;
    setHover((h) => Math.min(count - 1, Math.max(0, (h ?? count - 1) + delta)));
  }

  return (
    <figure className="min-w-0">
      <figcaption>
        <p id={titleId} className="text-base font-bold">
          {title}
        </p>
        <p className="mt-0.5 text-sm text-scope-dim">{note}</p>
      </figcaption>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-live="off">
        {series.map((s) => (
          <li key={s.id} className="inline-flex items-center gap-2">
            <svg width="18" height="4" aria-hidden>
              <line x2="18" y1="2" y2="2" stroke={s.color} strokeWidth="3" strokeDasharray={s.dash} />
            </svg>
            {s.label}
            {shown !== null && <span className="font-bold">{format(s.values[shown])}</span>}
          </li>
        ))}
        {shown !== null && (
          <li className="text-scope-dim">
            {xName} {shown + 1}
          </li>
        )}
      </ul>
      <div ref={box} className="relative mt-2" style={{ height }}>
        {width > 0 && (
          <svg
            width={width}
            height={height}
            role="img"
            aria-labelledby={titleId}
            tabIndex={0}
            className="absolute inset-0 block touch-pan-y"
            onPointerMove={onMove}
            onPointerDown={onMove}
            onPointerLeave={() => setHover(null)}
            onKeyDown={onKey}
            onBlur={() => setHover(null)}
          >
            {yTicks.map((t) => (
              <g key={t}>
                <line
                  x1={PAD.left}
                  x2={PAD.left + innerW}
                  y1={y(t)}
                  y2={y(t)}
                  stroke="var(--color-scope-rule)"
                />
                <text
                  x={PAD.left - 8}
                  y={y(t) + 4}
                  textAnchor="end"
                  fontSize="12"
                  fill="var(--color-scope-dim)"
                >
                  {format(t)}
                </text>
              </g>
            ))}
            <text x={PAD.left} y={height - 6} fontSize="12" fill="var(--color-scope-dim)">
              {xName} 1
            </text>
            <text
              x={PAD.left + innerW}
              y={height - 6}
              textAnchor="end"
              fontSize="12"
              fill="var(--color-scope-dim)"
            >
              {xName} {totalCount}
            </text>
            {/* Dashed lines go last so they stay visible over a solid line at the same value. */}
            {[...series].sort((a, b) => Number(!!a.dash) - Number(!!b.dash)).map((s) => (
              <path
                key={s.id}
                d={path(s.values)}
                fill="none"
                stroke={s.color}
                strokeWidth="2.25"
                strokeDasharray={s.dash}
                strokeLinejoin="round"
              />
            ))}
            {liveDot && count > 0 && shown === null &&
              series.map((s) => {
                const lastVal = s.values[count - 1];
                if (lastVal === undefined) return null;
                return (
                  <circle
                    key={`live-${s.id}`}
                    cx={x(count - 1)}
                    cy={y(lastVal)}
                    r="4.5"
                    fill={s.color}
                    stroke="var(--color-scope)"
                    strokeWidth="2"
                  />
                );
              })}
            {labelled &&
              series.map((s, i) => (
                <text
                  key={s.id}
                  x={PAD.left + innerW + 10}
                  y={labelYs[i] + 4}
                  fontSize="13"
                  fontWeight="600"
                  fill="var(--color-scope-ink)"
                >
                  {s.label}
                </text>
              ))}
            {shown !== null && (
              <>
                <line
                  x1={x(shown)}
                  x2={x(shown)}
                  y1={PAD.top}
                  y2={PAD.top + innerH}
                  stroke="var(--color-scope-dim)"
                />
                {series.map((s) => (
                  <circle
                    key={s.id}
                    cx={x(shown)}
                    cy={y(s.values[shown])}
                    r="4.5"
                    fill={s.color}
                    stroke="var(--color-scope)"
                    strokeWidth="2"
                  />
                ))}
              </>
            )}
          </svg>
        )}
      </div>
    </figure>
  );
}
