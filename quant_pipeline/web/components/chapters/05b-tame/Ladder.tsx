"use client";

// The ladder: two small charts side by side. Left, the Sharpe ratio on
// paper of each preset. Right, its jumpiness. The points fill in as the
// reader scrolls. The reader sees one line fall a little and the other
// fall a lot.

import * as d3 from "d3";
import { useChartSize } from "@/components/scrolly";
import { COLORS, num } from "@/lib/theme";
import { PRESETS } from "./helpers";
import styles from "./tame.module.css";

const MONO = "var(--font-mono), ui-monospace, Menlo, monospace";

export interface LadderPoint {
  sharpe: number;
  jumpiness: number;
}

function Panel({
  title,
  values,
  shown,
  active,
  x0,
  w,
  h,
  zeroBase,
}: {
  title: string;
  values: number[];
  shown: number;
  active: number;
  x0: number;
  w: number;
  h: number;
  zeroBase: boolean;
}) {
  const top = 26;
  const bottom = h - 16;
  const finite = values.filter(Number.isFinite);
  const lo = zeroBase ? 0 : Math.min(...finite);
  const hi = Math.max(...finite);
  const pad = (hi - lo) * 0.15 || 0.1;
  const y = d3
    .scaleLinear()
    .domain([zeroBase ? 0 : lo - pad, hi + pad])
    .range([bottom, top]);
  const x = d3
    .scalePoint<number>()
    .domain(values.map((_, i) => i))
    .range([x0 + 14, x0 + w - 14]);
  const pts = values.slice(0, shown).map((v, i) => ({ v, i })).filter((p) => Number.isFinite(p.v));
  const line = d3
    .line<{ v: number; i: number }>()
    .x((p) => x(p.i)!)
    .y((p) => y(p.v));
  return (
    <g>
      <text x={x0 + 4} y={12} fontFamily={MONO} fontSize={10.5} fill={COLORS.inkSoft}>
        {title}
      </text>
      {values.map((_, i) => (
        <text key={i} x={x(i)} y={h - 3} textAnchor="middle" fontFamily={MONO} fontSize={9.5} fill={i < shown ? COLORS.inkSoft : COLORS.grid}>
          {PRESETS[i].short}
        </text>
      ))}
      <line x1={x0 + 6} x2={x0 + w - 6} y1={bottom + 2} y2={bottom + 2} stroke={COLORS.grid} />
      {pts.length > 1 ? <path d={line(pts) ?? ""} fill="none" stroke={COLORS.sage} strokeWidth={1.5} /> : null}
      {pts.map((p) => (
        <g key={p.i}>
          <circle cx={x(p.i)} cy={y(p.v)} r={p.i === active ? 4.5 : 3} fill={p.i === active ? COLORS.sageDeep : COLORS.paper} stroke={COLORS.sageDeep} strokeWidth={1.5} />
          {p.i === 0 || p.i === shown - 1 || p.i === active ? (
            <text x={x(p.i)} y={y(p.v) - 8} textAnchor="middle" fontFamily={MONO} fontSize={10} fontWeight={600} fill={COLORS.ink}>
              {num(p.v, 2)}
            </text>
          ) : null}
        </g>
      ))}
    </g>
  );
}

export function Ladder({ points, shown, active, fill = false }: { points: LadderPoint[]; shown: number; active: number; fill?: boolean }) {
  const [ref, { width, height }] = useChartSize<HTMLDivElement>();
  const half = width / 2;
  const label = points
    .slice(0, shown)
    .map((p, i) => `${PRESETS[i].label}: Sharpe ${num(p.sharpe, 2)}, jumpiness ${num(p.jumpiness, 2)}`)
    .join("; ");
  return (
    <div ref={ref} className={`${styles.ladder}${fill ? ` ${styles.ladderFill}` : ""}`}>
      {width > 0 && height > 0 ? (
        <svg width={width} height={height} role="img" aria-label={`The price of taming. ${label}.`}>
          <Panel title="Sharpe on paper" values={points.map((p) => p.sharpe)} shown={shown} active={active} x0={0} w={half - 6} h={height} zeroBase={false} />
          <Panel title="jumpiness" values={points.map((p) => p.jumpiness)} shown={shown} active={active} x0={half + 6} w={half - 6} h={height} zeroBase />
        </svg>
      ) : null}
    </div>
  );
}
