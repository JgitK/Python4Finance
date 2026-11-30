"use client";

// weights.svg: one horizontal bar for each stock, with a center line at 0%.
// A long weight goes right in its sector color. A short weight goes left in
// loss clay, and its label has a minus sign, so color is not the only cue.
// A dashed outline (the ghost) shows a second set of weights for
// comparison. React draws the SVG. CSS transitions move the bars, and
// reduced motion turns them off.

import * as d3 from "d3";
import { useChartSize, usePrefersReducedMotion } from "@/components/scrolly";
import { COLORS, DURATION, LOSS, sectorColor, signedPct } from "@/lib/theme";
import styles from "./tame.module.css";

const MONO = "var(--font-mono), ui-monospace, Menlo, monospace";
const LEFT = 52;
const RIGHT = 58;
const TOP = 20;

export interface WeightsChartProps {
  tickers: string[];
  sectors: string[];
  allSectors: readonly string[];
  weights: number[];
  ghost: number[] | null;
  /** The cap, or null. With shorts, the chart also marks −cap. */
  cap: number | null;
  shorts: boolean;
  ariaLabel: string;
}

const label = (w: number) => (Math.abs(w) < 0.0005 ? "0%" : signedPct(w, Math.abs(w) < 0.1 ? 1 : 0).replace("-", "−"));

export function WeightsChart({ tickers, sectors, allSectors, weights, ghost, cap, shorts, ariaLabel }: WeightsChartProps) {
  const [ref, { width, height }] = useChartSize<HTMLDivElement>();
  const reduced = usePrefersReducedMotion();
  const ms = reduced ? 0 : DURATION.medium;
  const move = `${ms}ms cubic-bezier(0.22, 1, 0.36, 1)`;

  const n = tickers.length;
  const all = [...weights, ...(ghost ?? []), 0, cap ?? 0, shorts && cap ? -cap : 0];
  const lo = Math.min(...all);
  const hi = Math.max(0.05, ...all);
  const x = d3
    .scaleLinear()
    .domain([lo, hi])
    .nice(5)
    .range([LEFT, Math.max(LEFT + 20, width - RIGHT)]);
  const x0 = x(0);
  const rowH = n > 0 ? Math.max(14, Math.min(44, (height - TOP - 4) / n)) : 0;
  const bar = Math.min(22, rowH * 0.6);
  const ticks = x.ticks(width < 420 ? 3 : 5);

  return (
    <div ref={ref} className={styles.chart}>
      {width > 0 && height > 0 ? (
        <svg width={width} height={height} role="img" aria-label={ariaLabel} style={{ overflow: "hidden" }}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={TOP - 4} y2={TOP + rowH * n} stroke={COLORS.grid} strokeWidth={t === 0 ? 0 : 1} />
              <text x={x(t)} y={TOP - 8} textAnchor="middle" fontFamily={MONO} fontSize={10.5} fill={COLORS.inkSoft}>
                {`${Math.round(t * 100)}%`.replace("-", "−")}
              </text>
            </g>
          ))}
          {cap != null ? (
            <>
              <line x1={x(cap)} x2={x(cap)} y1={TOP - 4} y2={TOP + rowH * n} stroke={COLORS.tanDeep} strokeDasharray="4 3" strokeWidth={1.5}>
                <title>{`The cap: no stock above ${Math.round(cap * 100)}%`}</title>
              </line>
              {shorts ? (
                <line x1={x(-cap)} x2={x(-cap)} y1={TOP - 4} y2={TOP + rowH * n} stroke={COLORS.tanDeep} strokeDasharray="4 3" strokeWidth={1.5} />
              ) : null}
            </>
          ) : null}
          {tickers.map((t, i) => {
            const w = weights[i] ?? 0;
            const g = ghost?.[i];
            const y = TOP + i * rowH + (rowH - bar) / 2;
            const left = Math.min(x0, x(w));
            const len = Math.abs(x(w) - x0);
            return (
              <g key={t}>
                <title>{`${t} · ${sectors[i]}: ${label(w)}${g != null ? ` (compare ${label(g)})` : ""}`}</title>
                <text x={LEFT - 8} y={y + bar / 2} textAnchor="end" dominantBaseline="central" fontFamily={MONO} fontSize={11.5} fontWeight={600} fill={COLORS.ink}>
                  {t}
                </text>
                {g != null ? (
                  <rect
                    y={y - 2}
                    height={bar + 4}
                    rx={3}
                    fill="none"
                    stroke={COLORS.stone}
                    strokeWidth={1.5}
                    strokeDasharray="4 3"
                    style={{ x: Math.min(x0, x(g)), width: Math.max(1, Math.abs(x(g) - x0)), transition: `x ${move}, width ${move}` } as React.CSSProperties}
                  />
                ) : null}
                <rect
                  y={y}
                  height={bar}
                  rx={3}
                  fill={w < 0 ? LOSS : sectorColor(sectors[i], allSectors)}
                  style={{ x: left, width: Math.max(len, Math.abs(w) > 0.0005 ? 2 : 0), transition: `x ${move}, width ${move}` } as React.CSSProperties}
                />
                <text
                  x={width - 4}
                  y={y + bar / 2}
                  textAnchor="end"
                  dominantBaseline="central"
                  fontFamily={MONO}
                  fontSize={11.5}
                  fontWeight={w < 0 ? 600 : 400}
                  fill={w < 0 ? LOSS : COLORS.inkSoft}
                >
                  {label(w)}
                </text>
              </g>
            );
          })}
          <line x1={x0} x2={x0} y1={TOP - 4} y2={TOP + rowH * n} stroke={COLORS.inkSoft} strokeWidth={1.25} />
        </svg>
      ) : null}
    </div>
  );
}
