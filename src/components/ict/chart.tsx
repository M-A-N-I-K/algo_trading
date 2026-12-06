"use client";

// SVG building blocks for the ICT lessons: candles, zones, levels, labels and
// arrows in price/bar coordinates, plus StepChart, which draws an example one
// step at a time (earlier steps dimmed, later candles hidden) so a lesson can
// be read as it would unfold live, without hindsight.

import { useMemo, type ReactNode } from "react";
import type { OHLC } from "./data";

export const PAD = { left: 14, right: 14, top: 18, bottom: 18 };
export const CHART_H = 400;

export interface Geo {
  /** Centre x of bar i (fractions allowed). */
  x: (i: number) => number;
  /** y of a price. */
  y: (p: number) => number;
  candleW: number;
  top: number;
  bottom: number;
}

export interface Step {
  caption: string;
  /** Candles after this index are hidden at this step (no hindsight). */
  upTo?: number;
  draw?: (g: Geo) => ReactNode;
}

export interface Example {
  title: string;
  bars: OHLC[];
  recolor?: Record<number, string>;
  /** Extra price room so labels above/below the candles stay on the chart. */
  range?: [number, number];
  steps: Step[];
}

function useGeo(bars: OHLC[], width: number, range?: [number, number]): Geo | null {
  return useMemo(() => {
    if (!width || bars.length === 0) return null;
    const innerW = width - PAD.left - PAD.right;
    const spacing = innerW / bars.length;
    const lo = Math.min(range?.[0] ?? Infinity, ...bars.map((b) => b[2]));
    const hi = Math.max(range?.[1] ?? -Infinity, ...bars.map((b) => b[1]));
    const pad = (hi - lo) * 0.1 || 1;
    const yLo = lo - pad;
    const yHi = hi + pad;
    const innerH = CHART_H - PAD.top - PAD.bottom;
    return {
      x: (i: number) => PAD.left + spacing * (i + 0.5),
      y: (p: number) => PAD.top + (1 - (p - yLo) / (yHi - yLo)) * innerH,
      candleW: Math.max(3, Math.min(spacing * 0.58, 22)),
      top: PAD.top,
      bottom: CHART_H - PAD.bottom,
    };
  }, [bars, width, range]);
}

function Candles({ bars, geo, recolor, upTo }: { bars: OHLC[]; geo: Geo; recolor?: Record<number, string>; upTo: number }) {
  return (
    <>
      {bars.map(([o, h, l, c], i) => {
        const color = recolor?.[i] ?? (c >= o ? "var(--gain)" : "var(--loss)");
        const top = geo.y(Math.max(o, c));
        const bottom = geo.y(Math.min(o, c));
        return (
          <g key={i} opacity={i > upTo ? 0.09 : 1} style={{ transition: "opacity 200ms" }}>
            <line x1={geo.x(i)} x2={geo.x(i)} y1={geo.y(h)} y2={geo.y(l)} stroke={color} strokeWidth={1.4} />
            <rect x={geo.x(i) - geo.candleW / 2} y={top} width={geo.candleW} height={Math.max(bottom - top, 1.5)} fill={color} rx={1.5} />
          </g>
        );
      })}
    </>
  );
}

/** Draws the example's steps 0..step; earlier steps are dimmed so the new one stands out. */
export function StepChart({ example, step, width, label }: { example: Example; step: number; width: number; label: string }) {
  const geo = useGeo(example.bars, width, example.range);
  if (!geo) return null;
  const shown = example.steps.slice(0, step + 1);
  const upTo = [...shown].reverse().find((s) => s.upTo !== undefined)?.upTo ?? example.bars.length - 1;
  return (
    <svg width={width} height={CHART_H} role="img" aria-label={label}>
      <Candles bars={example.bars} geo={geo} recolor={example.recolor} upTo={upTo} />
      {shown.map((s, i) => (
        <g key={i} opacity={i === step ? 1 : 0.42}>
          {s.draw?.(geo)}
        </g>
      ))}
    </svg>
  );
}

/* ---------- annotation primitives (price/bar coordinates) ---------- */

export function Zone({ g, from, to, lo, hi, color, opacity = 0.16 }: { g: Geo; from: number; to: number; lo: number; hi: number; color: string; opacity?: number }) {
  const x0 = g.x(from), x1 = g.x(to), y0 = g.y(hi), y1 = g.y(lo);
  return (
    <rect
      x={Math.min(x0, x1)}
      y={Math.min(y0, y1)}
      width={Math.max(Math.abs(x1 - x0), 1)}
      height={Math.max(Math.abs(y1 - y0), 1)}
      fill={color}
      fillOpacity={opacity}
      stroke={color}
      strokeOpacity={Math.min(opacity * 2.6, 0.85)}
    />
  );
}

export function Band({ g, from, to, color, opacity = 0.1 }: { g: Geo; from: number; to: number; color: string; opacity?: number }) {
  return <rect x={g.x(from)} y={g.top} width={g.x(to) - g.x(from)} height={g.bottom - g.top} fill={color} fillOpacity={opacity} />;
}

export function Level({ g, from, to, price, color, dashed = false }: { g: Geo; from: number; to: number; price: number; color: string; dashed?: boolean }) {
  return <line x1={g.x(from)} x2={g.x(to)} y1={g.y(price)} y2={g.y(price)} stroke={color} strokeWidth={1.5} strokeDasharray={dashed ? "5 4" : undefined} />;
}

export function VLine({ g, at, color }: { g: Geo; at: number; color: string }) {
  return <line x1={g.x(at)} x2={g.x(at)} y1={g.top} y2={g.bottom} stroke={color} strokeWidth={1.2} strokeDasharray="4 4" />;
}

/** A filled tag. align says which side of (bar, price) the tag sits on. */
export function Tag({ g, bar, price, text, color, align = "center" }: { g: Geo; bar: number; price: number; text: string; color: string; align?: "left" | "center" | "right" }) {
  const x = g.x(bar), y = g.y(price);
  const w = text.length * 6.5 + 14;
  const h = 19;
  const rx = align === "left" ? x : align === "right" ? x - w : x - w / 2;
  return (
    <g>
      <rect x={rx} y={y - h / 2} width={w} height={h} rx={5} fill={color} fillOpacity={0.95} />
      <text x={rx + w / 2} y={y} dy="0.33em" textAnchor="middle" fontSize={10.5} fontFamily="ui-monospace, SFMono-Regular, monospace" fontWeight={700} fill="var(--ink)">
        {text}
      </text>
    </g>
  );
}

export function Dot({ g, bar, price, color }: { g: Geo; bar: number; price: number; color: string }) {
  return <circle cx={g.x(bar)} cy={g.y(price)} r={4} fill={color} stroke="var(--ink)" strokeWidth={1.5} />;
}

export function Num({ g, bar, price, n, color }: { g: Geo; bar: number; price: number; n: number; color: string }) {
  return (
    <g>
      <circle cx={g.x(bar)} cy={g.y(price)} r={9} fill={color} stroke="var(--ink)" strokeWidth={1.5} />
      <text x={g.x(bar)} y={g.y(price)} dy="0.35em" textAnchor="middle" fontSize={10} fontWeight={700} fill="var(--ink)">
        {n}
      </text>
    </g>
  );
}

/** A dashed arrow from (bar0, p0) to (bar1, p1). */
export function Arrow({ g, from, to, color }: { g: Geo; from: [number, number]; to: [number, number]; color: string }) {
  const x0 = g.x(from[0]), y0 = g.y(from[1]), x1 = g.x(to[0]), y1 = g.y(to[1]);
  const a = Math.atan2(y1 - y0, x1 - x0);
  const ah = 8, sp = Math.PI / 7;
  return (
    <g>
      <line x1={x0} y1={y0} x2={x1} y2={y1} stroke={color} strokeWidth={1.6} strokeDasharray="4 3" />
      <polygon points={`${x1},${y1} ${x1 - ah * Math.cos(a - sp)},${y1 - ah * Math.sin(a - sp)} ${x1 - ah * Math.cos(a + sp)},${y1 - ah * Math.sin(a + sp)}`} fill={color} />
    </g>
  );
}

/** Entry, stop and target bands for a trade (TradingView "position" style). Tags are placed by the lesson. */
export function Position({ g, from, to, entry, stop, target }: { g: Geo; from: number; to: number; entry: number; stop: number; target: number }) {
  return (
    <>
      <Zone g={g} from={from} to={to} lo={Math.min(entry, target)} hi={Math.max(entry, target)} color="var(--gain)" opacity={0.1} />
      <Zone g={g} from={from} to={to} lo={Math.min(entry, stop)} hi={Math.max(entry, stop)} color="var(--loss)" opacity={0.13} />
      <Level g={g} from={from} to={to} price={entry} color="var(--paper)" />
    </>
  );
}

/** A tag pinned to the top edge of the chart, for session names. */
export function TopTag({ g, bar, text, color }: { g: Geo; bar: number; text: string; color: string }) {
  const w = text.length * 6.5 + 14;
  const x = g.x(bar) - w / 2;
  const y = g.top + 11;
  return (
    <g>
      <rect x={x} y={y - 9.5} width={w} height={19} rx={5} fill={color} fillOpacity={0.95} />
      <text x={x + w / 2} y={y} dy="0.33em" textAnchor="middle" fontSize={10.5} fontFamily="ui-monospace, SFMono-Regular, monospace" fontWeight={700} fill="var(--ink)">
        {text}
      </text>
    </g>
  );
}

export const C = {
  gain: "var(--gain)",
  loss: "var(--loss)",
  signal: "var(--signal)",
  fees: "var(--fees)",
  funding: "var(--funding)",
  mist: "var(--mist)",
  paper: "var(--paper)",
} as const;
