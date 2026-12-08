"use client";

// A 2D walkthrough of ICT (liquidity/price-action) concepts. Each concept gets
// its own small set of annotated candlestick examples — plain SVG, no camera
// to wrestle with — plus a "how to spot it" checklist and a common mistake to
// avoid, so the chart and the explanation read together.

import { useMemo, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button, Callout, Segmented } from "@/components/kit";
import { Panel, useWidth } from "@/components/viz/shared";
import { cn } from "@/lib/utils";

type OHLC = [number, number, number, number]; // open, high, low, close

const PAD = { left: 48, right: 16, top: 18, bottom: 26 };
const CHART_H = 380;

function useChartGeo(bars: OHLC[], width: number) {
  return useMemo(() => {
    if (!width || bars.length === 0) return null;
    const innerW = width - PAD.left - PAD.right;
    const n = bars.length;
    const spacing = innerW / n;
    const candleW = Math.max(3, Math.min(spacing * 0.6, 22));
    const x = (i: number) => PAD.left + spacing * (i + 0.5);
    const highs = bars.map((b) => b[1]);
    const lows = bars.map((b) => b[2]);
    const lo = Math.min(...lows);
    const hi = Math.max(...highs);
    const padP = (hi - lo) * 0.16 || 1;
    const yLo = lo - padP;
    const yHi = hi + padP;
    const innerH = CHART_H - PAD.top - PAD.bottom;
    const y = (p: number) => PAD.top + (1 - (p - yLo) / (yHi - yLo)) * innerH;
    return { x, y, spacing, candleW, n, yLo, yHi, innerW, innerH };
  }, [bars, width]);
}

type Geo = NonNullable<ReturnType<typeof useChartGeo>>;

function Candles({ bars, geo, recolor }: { bars: OHLC[]; geo: Geo; recolor?: Record<number, string> }) {
  return (
    <>
      {bars.map(([o, h, l, c], i) => {
        const bull = c >= o;
        const color = recolor?.[i] ?? (bull ? "var(--gain)" : "var(--loss)");
        const top = geo.y(Math.max(o, c));
        const bottom = geo.y(Math.min(o, c));
        return (
          <g key={i}>
            <line x1={geo.x(i)} x2={geo.x(i)} y1={geo.y(h)} y2={geo.y(l)} stroke={color} strokeWidth={1.4} />
            <rect
              x={geo.x(i) - geo.candleW / 2}
              y={top}
              width={geo.candleW}
              height={Math.max(bottom - top, 1.5)}
              fill={color}
              rx={1.5}
            />
          </g>
        );
      })}
    </>
  );
}

function Zone({ x0, x1, y0, y1, color, opacity = 0.16 }: { x0: number; x1: number; y0: number; y1: number; color: string; opacity?: number }) {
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
      strokeWidth={1}
    />
  );
}

function SessionBand({ x0, x1, color, opacity = 0.1 }: { x0: number; x1: number; color: string; opacity?: number }) {
  return <rect x={Math.min(x0, x1)} y={PAD.top} width={Math.abs(x1 - x0)} height={CHART_H - PAD.top - PAD.bottom} fill={color} fillOpacity={opacity} />;
}

function Level({ x0, x1, y, color, dashed = false }: { x0: number; x1: number; y: number; color: string; dashed?: boolean }) {
  return <line x1={x0} x2={x1} y1={y} y2={y} stroke={color} strokeWidth={1.5} strokeDasharray={dashed ? "5 4" : undefined} />;
}

function Label({ x, y, text, color, align = "center" }: { x: number; y: number; text: string; color: string; align?: "left" | "center" | "right" }) {
  const w = text.length * 6.4 + 16;
  const h = 19;
  const rx = align === "left" ? x : align === "right" ? x - w : x - w / 2;
  return (
    <g>
      <rect x={rx} y={y - h / 2} width={w} height={h} rx={5} fill={color} fillOpacity={0.94} />
      <text x={rx + w / 2} y={y} dy="0.32em" textAnchor="middle" fontSize={10.5} fontFamily="ui-monospace, SFMono-Regular, monospace" fontWeight={700} fill="var(--ink)">
        {text}
      </text>
    </g>
  );
}

function Marker({ x, y, color }: { x: number; y: number; color: string }) {
  return <circle cx={x} cy={y} r={4} fill={color} stroke="var(--ink)" strokeWidth={1.5} />;
}

function NumberedMarker({ x, y, n, color }: { x: number; y: number; n: number; color: string }) {
  return (
    <g>
      <circle cx={x} cy={y} r={9} fill={color} stroke="var(--ink)" strokeWidth={1.5} />
      <text x={x} y={y} dy="0.35em" textAnchor="middle" fontSize={10} fontWeight={700} fill="var(--ink)">
        {n}
      </text>
    </g>
  );
}

function Connector({ points, color }: { points: [number, number][]; color: string }) {
  return <polyline points={points.map(([px, py]) => `${px},${py}`).join(" ")} fill="none" stroke={color} strokeWidth={1.4} strokeDasharray="3 3" />;
}

/** A dashed line with an arrowhead, for showing the exit/target direction of a trade. */
function DirectionArrow({ x0, y0, x1, y1, color }: { x0: number; y0: number; x1: number; y1: number; color: string }) {
  const angle = Math.atan2(y1 - y0, x1 - x0);
  const ah = 8;
  const spread = Math.PI / 7;
  const p1x = x1 - ah * Math.cos(angle - spread);
  const p1y = y1 - ah * Math.sin(angle - spread);
  const p2x = x1 - ah * Math.cos(angle + spread);
  const p2y = y1 - ah * Math.sin(angle + spread);
  return (
    <g>
      <line x1={x0} y1={y0} x2={x1} y2={y1} stroke={color} strokeWidth={1.6} strokeDasharray="4 3" />
      <polygon points={`${x1},${y1} ${p1x},${p1y} ${p2x},${p2y}`} fill={color} />
    </g>
  );
}

interface ExampleDef {
  title: string;
  bars: OHLC[];
  recolor?: Record<number, string>;
  build: (g: Geo) => ReactNode;
}

interface ConceptDef {
  name: string;
  tag: string;
  bullets: string[];
  howToSpot: string[];
  commonMistake: string;
  why: string;
  examples: ExampleDef[];
}

// Shared 30-bar synthetic sequence crafted to contain every concept in
// order: a consolidation, a liquidity sweep that doubles as the order block
// and the manipulation phase, a fair value gap inside the displacement leg,
// a BOS, a pullback into the OTE zone, and a CHoCH.
const BARS: OHLC[] = [
  [100, 103, 99, 102], [102, 104, 100, 101], [101, 105, 99.5, 103], [103, 106, 101, 102.5],
  [102.5, 105, 100.5, 104], [104, 107, 102, 103], [103, 106, 101.5, 105], [105, 107.5, 103, 104.5],
  [104.5, 106, 99, 100.5], [100.5, 101, 94, 95.5], [95.5, 115, 95, 114], [114, 119, 113.5, 118],
  [118, 122, 117, 121], [121, 124, 120, 123], [123, 126, 122, 125], [125, 128, 124, 127],
  [127, 127.5, 118, 119], [119, 120, 110, 111], [111, 112, 103, 104.5], [104.5, 108, 101.5, 107],
  [107, 116, 106, 115], [115, 123, 114, 122], [122, 131, 121, 130], [130, 133, 127, 132],
  [132, 134, 129, 130], [130, 131, 122, 123], [123, 124, 115, 116], [116, 118, 108, 110],
  [110, 112, 102, 104], [104, 106, 98, 100],
];

const MARKET_STRUCTURE_FOCUS: OHLC[] = [
  [120, 121, 115, 116], [116, 117, 111, 112], [112, 113, 107, 108], [108, 113, 107.5, 112],
  [112, 115, 111, 114], [114, 114.5, 108, 109], [109, 110, 101, 102], [102, 107, 101.5, 106],
  [106, 109, 105, 108], [108, 108.5, 102, 103], [103, 104, 93, 94], [94, 99, 93.5, 98],
  [98, 104, 97, 103], [103, 110, 102, 109], [109, 113, 108, 112], [112, 116, 111, 115],
];

const LIQUIDITY_FOCUS: OHLC[] = [
  [100, 102, 99, 101], [101, 103, 100, 102], [102, 104, 101, 101.5], [101.5, 103, 100.5, 102],
  [102, 104.2, 101, 101.8], [101.8, 103, 100, 100.5], [100.5, 107, 100, 101], [101, 101.5, 96, 97],
  [97, 98, 93, 94], [94, 95, 90, 91],
];

const ORDER_BLOCK_FOCUS: OHLC[] = [
  [95, 97, 94, 96], [96, 98, 95, 97.5], [97.5, 99, 96.5, 98.7], [98.7, 99, 90, 91],
  [91, 92, 86, 87], [87, 88, 83, 84], [84, 90, 83.5, 89], [89, 95, 88, 94],
  [94, 98.5, 93, 97], [97, 97.5, 90, 91],
];

const FVG_FOCUS: OHLC[] = [
  [109, 109.5, 107, 108], [108, 108.5, 95, 96], [96, 100, 94, 99],
  [99, 101, 97, 98], [98, 103, 97, 102], [102, 103, 95, 96],
];

const PREMIUM_DISCOUNT_FOCUS: OHLC[] = [
  [128, 130, 126, 129], [129, 129.5, 120, 121], [121, 122, 110, 111], [111, 112, 103, 104],
  [104, 105, 99, 100], [100, 106, 99.5, 105], [105, 112, 104, 111], [111, 119, 110, 118],
  [118, 123, 117, 122], [122, 123, 112, 113], [113, 114, 104, 105], [105, 106, 97, 98],
];

const POWER_OF_THREE_FOCUS: OHLC[] = [
  [100, 102, 99, 101], [101, 102, 99.5, 100.5], [100.5, 102, 99, 101.5], [101.5, 102.5, 99.5, 100],
  [100, 102, 99, 101], [101, 106, 100.5, 105], [105, 105.5, 98, 99], [99, 99.5, 92, 93],
  [93, 94, 86, 87], [87, 88, 80, 81],
];

const INDUCEMENT_FOCUS: OHLC[] = [
  [100, 102, 90, 91], [91, 96, 90.5, 95], [95, 99, 94, 98], [98, 103, 97, 102],
  [102, 106, 101, 105], [105, 106, 99, 100], [100, 103, 99.5, 102], [102, 103, 96, 97],
  [97, 98, 89, 90], [90, 97, 89.5, 96], [96, 101, 95, 100],
];

const DISPLACEMENT_FOCUS: OHLC[] = [
  [110, 111, 108, 109], [109, 110, 107, 108], [108, 109, 106, 107], [107, 107.5, 98, 99],
  [99, 100, 92, 93], [93, 94, 88, 89], [89, 91, 86, 90], [90, 92, 87, 88],
];

const BREAKER_FOCUS: OHLC[] = [
  [98, 100, 97, 99], [99, 101, 98, 100.5], [100.5, 101, 93, 94], [94, 95, 90, 91],
  [91, 96, 90.5, 95], [95, 102, 94, 101], [101, 105, 100, 104], [104, 105, 98, 99],
  [99, 103, 98.5, 102], [102, 106, 101, 105],
];

const DOL_FOCUS: OHLC[] = [
  [100, 104, 99, 103], [103, 104.2, 100, 101], [101, 102, 97, 98], [98, 101, 97.5, 100],
  [100, 103.8, 99, 102], [102, 103, 98, 99], [99, 100, 95, 96], [96, 99, 95.5, 98],
  [98, 101, 97, 100], [100, 106, 99, 105], [105, 106, 100, 101], [101, 102, 96, 97],
];

const CONCEPTS: ConceptDef[] = [
  {
    name: "Market Structure",
    tag: "BOS & CHoCH",
    bullets: [
      "A swing high is a candle with lower highs on both sides; a swing low has higher lows on both sides — these pivots are what everything else is measured from.",
      "Break of Structure (BOS): price closes beyond the last swing high/low in the trend's direction — confirms the trend is continuing.",
      "Change of Character (CHoCH): price closes beyond a swing point AGAINST the trend — often the first sign of a reversal.",
    ],
    howToSpot: [
      "Mark the most recent confirmed swing high and swing low first, before anything else.",
      "Wait for a CLOSE beyond the level, not just a wick — wicks alone don't confirm a break.",
      "After a CHoCH, treat the old trend as suspect until a fresh BOS confirms the new direction.",
    ],
    commonMistake: "Calling every lower high or lower low a CHoCH — one break isn't a trend change until price follows through with a BOS in the new direction.",
    why: "This is the backbone everything else hangs on — learn to spot BOS and CHoCH instantly before anything fancier.",
    examples: [
      {
        title: "Full walkthrough",
        bars: BARS,
        build: (g) => (
          <>
            <Level x0={g.x(-0.4)} x1={g.x(11.4)} y={g.y(107.5)} color="var(--signal)" />
            <Marker x={g.x(7)} y={g.y(107.5)} color="var(--signal)" />
            <Marker x={g.x(11)} y={g.y(121)} color="var(--signal)" />
            <Marker x={g.x(15)} y={g.y(128)} color="var(--signal)" />
            <Marker x={g.x(23)} y={g.y(127)} color="var(--signal)" />
            <Marker x={g.x(23)} y={g.y(133)} color="var(--signal)" />
            <Connector points={[[g.x(15), g.y(128)], [g.x(23), g.y(127)], [g.x(23), g.y(133)]]} color="var(--signal)" />
            <Label x={g.x(11)} y={g.y(136)} text="BOS" color="var(--signal)" />
            <Level x0={g.x(22.6)} x1={g.x(25.4)} y={g.y(127)} color="var(--fees)" />
            <Marker x={g.x(25)} y={g.y(123)} color="var(--fees)" />
            <Label x={g.x(25)} y={g.y(113)} text="CHoCH" color="var(--fees)" />
          </>
        ),
      },
      {
        title: "Downtrend reversal",
        bars: MARKET_STRUCTURE_FOCUS,
        build: (g) => (
          <>
            <Level x0={g.x(1.6)} x1={g.x(6.4)} y={g.y(107)} color="var(--signal)" />
            <Label x={g.x(2)} y={g.y(103)} text="SL1" color="var(--signal)" />
            <Level x0={g.x(3.6)} x1={g.x(5.4)} y={g.y(115)} color="var(--signal)" dashed />
            <Label x={g.x(4)} y={g.y(119)} text="SH1" color="var(--signal)" />
            <Marker x={g.x(6)} y={g.y(101)} color="var(--signal)" />
            <Label x={g.x(6)} y={g.y(96)} text="BOS" color="var(--signal)" />
            <Level x0={g.x(7.6)} x1={g.x(9.4)} y={g.y(109)} color="var(--signal)" dashed />
            <Label x={g.x(8)} y={g.y(113)} text="SH2" color="var(--signal)" />
            <Marker x={g.x(10)} y={g.y(93)} color="var(--signal)" />
            <Label x={g.x(10)} y={g.y(90)} text="BOS" color="var(--signal)" />
            <Marker x={g.x(14)} y={g.y(112)} color="var(--fees)" />
            <Label x={g.x(14)} y={g.y(117)} text="CHoCH" color="var(--fees)" />
          </>
        ),
      },
    ],
  },
  {
    name: "Liquidity",
    tag: "Resting stops & sweeps",
    bullets: [
      "Stop-losses cluster just beyond obvious highs and lows — that resting pool of orders is liquidity.",
      "Equal highs or equal lows (price touching the same level more than once) are liquidity magnets — more touches means a thicker pool of stops.",
      "A liquidity sweep: price wicks through the level to fill large orders, then reverses — often called a stop hunt.",
    ],
    howToSpot: [
      "Look for equal highs/equal lows first — the more obvious the level, the more liquidity sits there.",
      "A sweep usually shows a long wick with a small body, closing back inside the range it just broke.",
      "Momentum often picks up AFTER the sweep, not during the wick itself — wait for the reversal candle.",
    ],
    commonMistake: "Trying to predict the exact wick of the sweep — the real edge is reacting to the reversal after it happens, not timing the spike.",
    why: "This is the single most practically useful ICT concept — it explains why your stop gets hit right before price goes your way.",
    examples: [
      {
        title: "Full walkthrough",
        bars: BARS,
        recolor: { 9: "var(--fees)" },
        build: (g) => (
          <>
            <Level x0={g.x(-0.4)} x1={g.x(10.4)} y={g.y(99)} color="var(--fees)" />
            <Marker x={g.x(9)} y={g.y(94)} color="var(--fees)" />
            <Label x={g.x(9)} y={g.y(90)} text="SWEPT" color="var(--fees)" />
          </>
        ),
      },
      {
        title: "Sweep at a high",
        bars: LIQUIDITY_FOCUS,
        recolor: { 6: "var(--fees)" },
        build: (g) => (
          <>
            <Level x0={g.x(1.6)} x1={g.x(5.4)} y={g.y(104)} color="var(--fees)" dashed />
            <Label x={g.x(3)} y={g.y(108)} text="EQUAL HIGHS" color="var(--fees)" />
            <Marker x={g.x(6)} y={g.y(107)} color="var(--fees)" />
            <Label x={g.x(7.4)} y={g.y(103)} text="SWEPT" color="var(--fees)" />
          </>
        ),
      },
    ],
  },
  {
    name: "Inducement",
    tag: "The trap before the real sweep",
    bullets: [
      "Inducement (IDM) is a small, obvious liquidity pool placed BEFORE the real target — designed to pull in early entries that then get stopped out.",
      "Smart money often sweeps the inducement first, causing only a shallow reaction, before continuing on to sweep the real, usually older and more obvious, liquidity pool.",
      "Spotting inducement helps you avoid entering too early, right before the actual move even starts.",
    ],
    howToSpot: [
      "Look for a minor, recent swing high/low sitting just in front of a bigger, older, more obvious one in the same direction.",
      "If price reacts off the minor level only briefly before continuing toward the bigger level, that first level was inducement.",
      "Treat the real entry as available only after BOTH levels have been taken.",
    ],
    commonMistake: "Entering immediately after the first (inducement) sweep — it often isn't the real reversal, just a shakeout before the actual sweep of the obvious liquidity.",
    why: "This is why 'obvious' liquidity sweeps sometimes fail immediately — there was a smaller trap in front of it that most traders miss.",
    examples: [
      {
        title: "Two-stage sweep",
        bars: INDUCEMENT_FOCUS,
        recolor: { 7: "var(--fees)", 8: "var(--fees)" },
        build: (g) => (
          <>
            <Level x0={g.x(-0.4)} x1={g.x(8.4)} y={g.y(90)} color="var(--loss)" />
            <Label x={g.x(0)} y={g.y(88)} text="SSL (REAL)" color="var(--loss)" align="left" />
            <Level x0={g.x(4.6)} x1={g.x(7.4)} y={g.y(99)} color="var(--fees)" dashed />
            <Label x={g.x(5)} y={g.y(103)} text="IDM" color="var(--fees)" />
            <Marker x={g.x(6)} y={g.y(102)} color="var(--fees)" />
            <Marker x={g.x(8)} y={g.y(90)} color="var(--loss)" />
            <Label x={g.x(8.3)} y={g.y(94)} text="REAL SWEEP" color="var(--loss)" align="left" />
          </>
        ),
      },
    ],
  },
  {
    name: "Displacement",
    tag: "The move that proves it's real",
    bullets: [
      "Displacement is a sharp, aggressive move that leaves most candles the same color with little overlap — it shows real institutional participation, not noise.",
      "Without displacement, an order block or break of structure is weak — it's the displacement that gives those zones their weight.",
      "Displacement often leaves a fair value gap behind it — that's a strong confirming sign of genuine displacement.",
    ],
    howToSpot: [
      "Look for 2-3 same-colored candles in a row with little to no overlap between their ranges.",
      "Check whether it leaves a fair value gap — a strong sign of genuine displacement rather than noise.",
      "Measure it against recent average candle size — if it's 2-3x bigger, that's displacement.",
    ],
    commonMistake: "Treating a single big wick as displacement — true displacement is in the body/close, consecutive candles pushing hard in one direction, not one erratic spike.",
    why: "Displacement is the filter that separates a real order block/FVG from one that will never get respected — don't mark zones from moves that aren't actually displacement.",
    examples: [
      {
        title: "Full walkthrough",
        bars: BARS,
        build: (g) => (
          <>
            <Zone x0={g.x(9.6)} x1={g.x(15.4)} y0={g.y(95)} y1={g.y(128)} color="var(--signal)" opacity={0.1} />
            <Label x={g.x(12.5)} y={g.y(132)} text="DISPLACEMENT" color="var(--signal)" />
          </>
        ),
      },
      {
        title: "Bearish displacement",
        bars: DISPLACEMENT_FOCUS,
        build: (g) => (
          <>
            <Zone x0={g.x(2.6)} x1={g.x(5.4)} y0={g.y(88)} y1={g.y(107.5)} color="var(--signal)" opacity={0.1} />
            <Label x={g.x(4)} y={g.y(111)} text="DISPLACEMENT" color="var(--signal)" />
            <Label x={g.x(4)} y={g.y(85.5)} text="3 CANDLES, 1 DIRECTION" color="var(--signal)" />
          </>
        ),
      },
    ],
  },
  {
    name: "Order Blocks",
    tag: "Footprint of the move",
    bullets: [
      "A bullish order block is the last down-candle before a sharp, impulsive move up; a bearish order block is the last up-candle before a sharp move down.",
      "The candle's range becomes a zone — price often returns to it later and reacts.",
      "Functionally it's the same idea as a supply/demand zone, just defined more mechanically.",
    ],
    howToSpot: [
      "Find the displacement first (the big, fast move), then walk back to the last opposite-colored candle before it.",
      "The zone is that one candle's range — not the whole consolidation before it.",
      "Not every order block gets retested — treat it as a zone of interest, not a guarantee of a trade.",
    ],
    commonMistake: "Marking every red (or green) candle as an order block — only the one immediately before genuine displacement counts.",
    why: "Functionally the same as a supply/demand zone, just defined more mechanically — useful for consistency.",
    examples: [
      {
        title: "Full walkthrough",
        bars: BARS,
        build: (g) => (
          <>
            <Zone x0={g.x(8.4)} x1={g.x(29.5)} y0={g.y(95.5)} y1={g.y(100.5)} color="var(--fees)" opacity={0.16} />
            <Label x={g.x(11)} y={g.y(103)} text="ORDER BLOCK" color="var(--fees)" />
          </>
        ),
      },
      {
        title: "Bearish order block",
        bars: ORDER_BLOCK_FOCUS,
        build: (g) => (
          <>
            <Zone x0={g.x(1.6)} x1={g.x(9.5)} y0={g.y(97.5)} y1={g.y(99)} color="var(--fees)" opacity={0.18} />
            <Label x={g.x(3)} y={g.y(100)} text="BEARISH OB" color="var(--fees)" />
            <Marker x={g.x(8)} y={g.y(98)} color="var(--fees)" />
            <Label x={g.x(8)} y={g.y(94.5)} text="RETEST" color="var(--fees)" />
          </>
        ),
      },
    ],
  },
  {
    name: "Breaker Blocks",
    tag: "A failed order block that flips",
    bullets: [
      "A breaker block forms when an order block fails: price closes straight through it, then later returns and that broken zone acts as the OPPOSITE kind of support/resistance.",
      "Bullish breaker: a bearish order block gets broken through to the upside, and on a later pullback that same zone now holds as support.",
      "It's a 'second chance' zone — proof the original order block failed, but the failure itself becomes the new reference.",
    ],
    howToSpot: [
      "First find a normal order block that gets clearly broken — price closes through it, not just wicks it.",
      "Wait for price to return to that broken zone later — if it holds in the new, opposite direction, that confirms the breaker.",
      "Breakers often appear right where structure shifted, close to a CHoCH.",
    ],
    commonMistake: "Confusing a breaker with the original order block — they imply opposite reactions; trading the zone the old way, as if it never broke, gets you run over.",
    why: "Breaker blocks explain why a broken support zone can flip into resistance (and vice versa) — a very common pattern on real charts.",
    examples: [
      {
        title: "Bullish breaker",
        bars: BREAKER_FOCUS,
        build: (g) => (
          <>
            <Zone x0={g.x(0.6)} x1={g.x(9.4)} y0={g.y(98)} y1={g.y(100.5)} color="var(--fees)" opacity={0.14} />
            <Label x={g.x(1)} y={g.y(103)} text="ORIGINAL OB" color="var(--fees)" align="left" />
            <Marker x={g.x(5)} y={g.y(101)} color="var(--signal)" />
            <Label x={g.x(5)} y={g.y(105)} text="BREAKS THROUGH" color="var(--signal)" />
            <Marker x={g.x(8)} y={g.y(98.5)} color="var(--gain)" />
            <Label x={g.x(8)} y={g.y(95)} text="HOLDS AS SUPPORT" color="var(--gain)" />
          </>
        ),
      },
    ],
  },
  {
    name: "Fair Value Gaps",
    tag: "3-candle imbalance",
    bullets: [
      "A 3-candle imbalance: the first candle's wick and the third candle's wick don't overlap, leaving an untraded gap.",
      "Bullish FVG: candle 1's high sits below candle 3's low. Bearish FVG: candle 1's low sits above candle 3's high.",
      "Price often returns to fill — or partially fill — that gap before continuing in the original direction.",
    ],
    howToSpot: [
      "Look at any 3 consecutive candles around a strong move — check if the outer two candles' wicks leave a gap.",
      "Bigger gaps tend to form from stronger, more impulsive moves.",
      "A gap sitting inside a fresh order block carries more weight than one floating on its own.",
    ],
    commonMistake: "Expecting every gap to be fully filled before price continues — many are only partially filled, and that's often enough for it to still work as a reaction zone.",
    why: "A real concept (buy/sell imbalance), but treat it as a magnet/target — not a guaranteed reaction zone on its own.",
    examples: [
      {
        title: "Full walkthrough",
        bars: BARS,
        build: (g) => (
          <>
            <Zone x0={g.x(9.7)} x1={g.x(12.3)} y0={g.y(115)} y1={g.y(117)} color="var(--funding)" opacity={0.32} />
            <Label x={g.x(11)} y={g.y(120)} text="FVG" color="var(--funding)" />
          </>
        ),
      },
      {
        title: "Bearish FVG",
        bars: FVG_FOCUS,
        build: (g) => (
          <>
            <Zone x0={g.x(-0.3)} x1={g.x(2.3)} y0={g.y(100)} y1={g.y(107)} color="var(--funding)" opacity={0.32} />
            <Label x={g.x(1)} y={g.y(110)} text="BEARISH FVG" color="var(--funding)" />
            <Marker x={g.x(4)} y={g.y(103)} color="var(--funding)" />
            <Label x={g.x(4)} y={g.y(99)} text="PARTIAL FILL" color="var(--funding)" />
          </>
        ),
      },
    ],
  },
  {
    name: "Premium / Discount",
    tag: "& Optimal Trade Entry",
    bullets: [
      "Split a swing range in half: the top is \"premium\" (favor shorts), the bottom is \"discount\" (favor longs).",
      "The 62%–79% retracement zone is the \"Optimal Trade Entry\" (OTE) — a tighter zone inside discount/premium that traders watch for entries.",
      "Anchor the range on the swing high and swing low of the CURRENT leg you're trading, not the whole chart's history.",
    ],
    howToSpot: [
      "Pick a clear, recent swing high and swing low — the leg you actually intend to trade.",
      "In an uptrend, look to buy in the discount half; in a downtrend, look to sell in the premium half.",
      "OTE is a filter inside that half, not a separate idea — it just tightens where you're willing to enter.",
    ],
    commonMistake: "Re-anchoring the Fibonacci range every time price ticks — pick the swing for the leg you're trading and stick with it until it's invalidated.",
    why: "Reasonable as a filter (\"don't buy at the top of the range\") — the exact Fib numbers are the weakest, most overfit part of ICT. Use loosely.",
    examples: [
      {
        title: "Full walkthrough",
        bars: BARS,
        build: (g) => (
          <>
            <Zone x0={g.x(8.4)} x1={g.x(16.4)} y0={g.y(111)} y1={g.y(128)} color="var(--loss)" opacity={0.09} />
            <Zone x0={g.x(8.4)} x1={g.x(16.4)} y0={g.y(94)} y1={g.y(111)} color="var(--gain)" opacity={0.09} />
            <Zone x0={g.x(8.4)} x1={g.x(16.4)} y0={g.y(101.14)} y1={g.y(106.92)} color="var(--signal)" opacity={0.3} />
            <Label x={g.x(8.4)} y={g.y(124)} text="PREMIUM" color="var(--loss)" align="left" />
            <Label x={g.x(8.4)} y={g.y(97)} text="DISCOUNT" color="var(--gain)" align="left" />
            <Label x={g.x(12.5)} y={g.y(104)} text="OTE 62-79%" color="var(--signal)" />
          </>
        ),
      },
      {
        title: "Shorting from premium",
        bars: PREMIUM_DISCOUNT_FOCUS,
        build: (g) => (
          <>
            <Zone x0={g.x(-0.4)} x1={g.x(11.4)} y0={g.y(114.5)} y1={g.y(130)} color="var(--loss)" opacity={0.08} />
            <Zone x0={g.x(-0.4)} x1={g.x(11.4)} y0={g.y(99)} y1={g.y(114.5)} color="var(--gain)" opacity={0.08} />
            <Zone x0={g.x(-0.4)} x1={g.x(11.4)} y0={g.y(118.2)} y1={g.y(123.5)} color="var(--signal)" opacity={0.32} />
            <Label x={g.x(-0.4)} y={g.y(127)} text="PREMIUM" color="var(--loss)" align="left" />
            <Label x={g.x(-0.4)} y={g.y(102)} text="DISCOUNT" color="var(--gain)" align="left" />
            <Label x={g.x(6)} y={g.y(121)} text="OTE" color="var(--signal)" />
            <Marker x={g.x(8)} y={g.y(123)} color="var(--loss)" />
            <Label x={g.x(8)} y={g.y(127)} text="SHORT" color="var(--loss)" />
          </>
        ),
      },
    ],
  },
  {
    name: "Draw on Liquidity",
    tag: "Where price is actually headed",
    bullets: [
      "Buyside liquidity (BSL) is the resting buy-stops above old highs; sellside liquidity (SSL) is the resting sell-stops below old lows.",
      "The \"draw on liquidity\" (DOL) is the nearest, most obvious pool price is likely being drawn toward next — the single most useful question to ask before any trade.",
      "A dealing range sits between two opposing pools (BSL above, SSL below); price usually oscillates toward whichever side has the more obvious liquidity resting.",
    ],
    howToSpot: [
      "Identify the nearest untouched buyside liquidity (old high) and sellside liquidity (old low) around current price.",
      "Ask which one is more obvious or bigger — equal highs/lows, older untouched levels — that's usually the draw.",
      "Re-evaluate the draw after each sweep — once one side is taken, the draw often flips to the other side.",
    ],
    commonMistake: "Trading without asking 'what is price drawn to' — without a DOL you're guessing direction instead of following where liquidity actually pulls price.",
    why: "This is the question that ties structure, liquidity, and premium/discount together into an actual directional bias before you look for an entry.",
    examples: [
      {
        title: "Dealing range to a sweep",
        bars: DOL_FOCUS,
        build: (g) => (
          <>
            <Level x0={g.x(-0.4)} x1={g.x(4.4)} y={g.y(104)} color="var(--signal)" dashed />
            <Label x={g.x(1)} y={g.y(106.3)} text="BSL" color="var(--signal)" />
            <Level x0={g.x(1.6)} x1={g.x(3.4)} y={g.y(97)} color="var(--fees)" dashed />
            <Label x={g.x(2.5)} y={g.y(95)} text="SSL" color="var(--fees)" />
            <Connector points={[[g.x(6.5), g.y(99)], [g.x(6.5), g.y(103)]]} color="var(--gain)" />
            <Label x={g.x(6.5)} y={g.y(101)} text="DOL" color="var(--gain)" />
            <Marker x={g.x(9)} y={g.y(106)} color="var(--gain)" />
            <Label x={g.x(9.3)} y={g.y(102.5)} text="SWEEP" color="var(--gain)" align="left" />
          </>
        ),
      },
    ],
  },
  {
    name: "Killzones",
    tag: "Session timing",
    bullets: [
      "Volatility and liquidity cluster in specific windows: the Asia, London, and New York sessions.",
      "Roughly: Asia ~00:00–08:00 UTC, London opens ~07:00–10:00 UTC, New York opens ~12:00–15:00 UTC — exact hours shift slightly with daylight saving.",
      "The London/New York overlap (~12:00–16:00 UTC) is typically the most volatile window of the day.",
    ],
    howToSpot: [
      "Know the clock before you look at the chart — the same setup behaves differently depending on the session.",
      "Asia often builds the range that London later breaks, feeding straight into a liquidity sweep.",
      "If nothing is happening outside these windows, that's normal — not every hour is meant to move.",
    ],
    commonMistake: "Ignoring the clock entirely, then wondering why the same setup works great some days and just chops sideways on others.",
    why: "This part is legitimate and matches actual institutional trading hours — genuinely worth knowing if you trade forex, indices or futures.",
    examples: [
      {
        title: "Full walkthrough",
        bars: BARS,
        build: (g) => (
          <>
            <SessionBand x0={g.x(-0.4)} x1={g.x(9.5)} color="var(--funding)" />
            <SessionBand x0={g.x(9.6)} x1={g.x(19.5)} color="var(--fees)" />
            <SessionBand x0={g.x(19.6)} x1={g.x(29.4)} color="var(--gain)" />
            <Label x={g.x(4)} y={PAD.top + 12} text="ASIA" color="var(--funding)" />
            <Label x={g.x(14)} y={PAD.top + 12} text="LONDON" color="var(--fees)" />
            <Label x={g.x(24)} y={PAD.top + 12} text="NEW YORK" color="var(--gain)" />
          </>
        ),
      },
    ],
  },
  {
    name: "Power of Three",
    tag: "Accumulation → Manipulation → Distribution",
    bullets: [
      "Each cycle tends to move in three phases: Accumulation (range), Manipulation (fake move / Judas swing), Distribution (the real move).",
      "The manipulation phase is designed to look like the real move — that's exactly why it traps people.",
      "Recognizing which phase you're in prevents chasing the fake move and missing the real one.",
    ],
    howToSpot: [
      "Accumulation: tight range, overlapping candles, no clear direction for a while.",
      "Manipulation: a sharp, often wicky push beyond the range that reverses quickly — usually right at a session open.",
      "Distribution: the real, sustained move — usually the biggest and cleanest leg of the session.",
    ],
    commonMistake: "Chasing the manipulation leg because it looks like the big move starting — it's often the fakeout, not the trend.",
    why: "A useful mental model for why the first move of a session often reverses before the real move starts.",
    examples: [
      {
        title: "Full walkthrough",
        bars: BARS,
        build: (g) => (
          <>
            <Zone x0={g.x(-0.4)} x1={g.x(8.4)} y0={g.y(98)} y1={g.y(108)} color="var(--mist)" opacity={0.16} />
            <Zone x0={g.x(8.7)} x1={g.x(9.3)} y0={g.y(94)} y1={g.y(101)} color="var(--fees)" opacity={0.3} />
            <Zone x0={g.x(9.5)} x1={g.x(24.4)} y0={g.y(94)} y1={g.y(134)} color="var(--gain)" opacity={0.08} />
            <Label x={g.x(4)} y={g.y(111)} text="ACCUMULATION" color="var(--mist)" />
            <Label x={g.x(9)} y={g.y(104)} text="MANIPULATION" color="var(--fees)" />
            <Label x={g.x(17)} y={g.y(130)} text="DISTRIBUTION" color="var(--gain)" />
          </>
        ),
      },
      {
        title: "Bearish Power of Three",
        bars: POWER_OF_THREE_FOCUS,
        build: (g) => (
          <>
            <Zone x0={g.x(-0.4)} x1={g.x(4.4)} y0={g.y(99)} y1={g.y(102.5)} color="var(--mist)" opacity={0.16} />
            <Label x={g.x(1)} y={g.y(105.5)} text="ACCUMULATION" color="var(--mist)" />
            <Marker x={g.x(5)} y={g.y(106)} color="var(--fees)" />
            <Label x={g.x(5)} y={g.y(108)} text="JUDAS SWING" color="var(--fees)" />
            <Zone x0={g.x(5.5)} x1={g.x(9.4)} y0={g.y(80)} y1={g.y(99)} color="var(--loss)" opacity={0.1} />
            <Label x={g.x(7)} y={g.y(84)} text="DISTRIBUTION" color="var(--loss)" />
          </>
        ),
      },
    ],
  },
  {
    name: "Complete Entry Model",
    tag: "Putting it all together",
    bullets: [
      "This strings every concept together into one repeatable sequence: bias, then session, then manipulation, then confirmation, then entry.",
      "1-2: Set a bias from the Draw on Liquidity, then wait for a killzone before acting on it.",
      "3-4: Let the market sweep liquidity against your bias (inducement), then confirm a CHoCH/BOS back in your bias direction — this is the Power of Three playing out live.",
      "5: Enter on the pullback into the order block/FVG left by the displacement.",
    ],
    howToSpot: [
      "Pre-trade checklist: do I know my Draw on Liquidity before the session starts?",
      "Am I inside a killzone, not forcing an entry at a random hour?",
      "Did price already sweep liquidity and show a CHoCH before I'm considering an entry?",
    ],
    commonMistake: "Using these concepts individually instead of in sequence — a CHoCH without a prior sweep, or a sweep without a session/bias context, is a much weaker signal than all of them lining up together.",
    why: "Any one ICT concept alone is just an observation. A strategy exists only once bias, timing, manipulation, confirmation, and entry mechanics are chained together with defined risk.",
    examples: [
      {
        title: "Full sequence",
        bars: BARS,
        recolor: { 9: "var(--fees)" },
        build: (g) => (
          <>
            <NumberedMarker x={g.x(9)} y={g.y(94)} n={1} color="var(--fees)" />
            <Label x={g.x(9)} y={g.y(89)} text="1. SWEEP (BIAS SET)" color="var(--fees)" />
            <NumberedMarker x={g.x(11)} y={g.y(121)} n={2} color="var(--signal)" />
            <Label x={g.x(11)} y={g.y(116)} text="2. BOS CONFIRMS" color="var(--signal)" />
            <NumberedMarker x={g.x(18)} y={g.y(103.5)} n={3} color="var(--gain)" />
            <Label x={g.x(18)} y={g.y(98.5)} text="3. ENTRY (OTE/OB)" color="var(--gain)" />
            <Marker x={g.x(6)} y={g.y(107.5)} color="var(--loss)" />
            <Label x={g.x(4)} y={g.y(112)} text="STOP BEYOND SWEEP" color="var(--loss)" />
            <DirectionArrow x0={g.x(18.6)} y0={g.y(103.5)} x1={g.x(22.3)} y1={g.y(133)} color="var(--gain)" />
            <NumberedMarker x={g.x(23)} y={g.y(133)} n={4} color="var(--gain)" />
            <Label x={g.x(23)} y={g.y(138)} text="4. TARGET: OPPOSING DOL" color="var(--gain)" />
          </>
        ),
      },
    ],
  },
];

export default function IctConcepts() {
  const [current, setCurrent] = useState(0);
  const [exampleIdx, setExampleIdx] = useState(0);
  const [ref, width] = useWidth<HTMLDivElement>();

  const concept = CONCEPTS[current];
  const examples = concept.examples;
  const activeExample = examples[Math.min(exampleIdx, examples.length - 1)];
  const geo = useChartGeo(activeExample.bars, width);

  function selectConcept(i: number) {
    setCurrent(i);
    setExampleIdx(0);
  }

  return (
    <Panel
      title="ICT Concepts"
      note="Nineteen annotated 2D examples across twelve concepts — from market structure to a complete entry model — plain candlesticks, zones and levels, no camera to wrestle with."
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[200px_minmax(0,1fr)_320px]">
        <nav className="flex gap-2 overflow-x-auto lg:flex-col lg:overflow-visible" aria-label="ICT concepts">
          {CONCEPTS.map((c, i) => (
            <button
              key={c.name}
              type="button"
              onClick={() => selectConcept(i)}
              className={cn(
                "flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md border px-3 py-2 text-left text-sm transition-colors lg:whitespace-normal",
                i === current ? "border-signal bg-deck-2 text-paper" : "border-rule bg-deck text-fog hover:border-signal/60 hover:text-paper",
              )}
            >
              <span className={cn("font-mono text-xs", i === current ? "text-signal" : "text-mist")}>
                0{i + 1}
              </span>
              {c.name}
            </button>
          ))}
        </nav>

        <div className="flex min-w-0 flex-col gap-3">
          {examples.length > 1 && (
            <Segmented
              label="Example"
              size="sm"
              value={String(exampleIdx)}
              onChange={(v) => setExampleIdx(Number(v))}
              options={examples.map((e, i) => ({ value: String(i), label: e.title }))}
            />
          )}
          <div ref={ref} className="relative overflow-hidden rounded-[10px] border border-rule bg-ink">
            {geo && (
              <svg width={width} height={CHART_H} role="img" aria-label={`${concept.name} example: ${activeExample.title}`}>
                <Candles bars={activeExample.bars} geo={geo} recolor={activeExample.recolor} />
                {activeExample.build(geo)}
              </svg>
            )}
          </div>
          <div className="flex items-center justify-between">
            <Button variant="secondary" size="sm" onClick={() => selectConcept(Math.max(0, current - 1))} disabled={current === 0}>
              <ChevronLeft size={14} /> Prev
            </Button>
            <div className="flex gap-1.5">
              {CONCEPTS.map((c, i) => (
                <span
                  key={c.name}
                  className={cn("h-1.5 w-1.5 rounded-full", i === current ? "bg-signal" : "bg-rule")}
                />
              ))}
            </div>
            <Button variant="secondary" size="sm" onClick={() => selectConcept(Math.min(CONCEPTS.length - 1, current + 1))} disabled={current === CONCEPTS.length - 1}>
              Next <ChevronRight size={14} />
            </Button>
          </div>
        </div>

        <aside className="flex flex-col gap-3 rounded-[10px] border border-rule bg-deck-2/40 p-4">
          <span className="font-mono text-[11px] uppercase tracking-wide text-signal">
            Concept 0{current + 1} / 0{CONCEPTS.length}
          </span>
          <h3 className="font-display text-lg font-semibold tracking-[-0.01em] text-paper">{concept.name}</h3>
          <p className="font-mono text-xs text-mist">{concept.tag}</p>
          <ul className="flex flex-col gap-2 text-[13.5px] leading-relaxed text-fog marker:text-signal">
            {concept.bullets.map((b, i) => (
              <li key={i} className="list-disc pl-0.5 ml-4">{b}</li>
            ))}
          </ul>
          <Callout tone="good" title="How to spot it">
            <ul className="flex flex-col gap-1.5">
              {concept.howToSpot.map((b, i) => (
                <li key={i}>{b}</li>
              ))}
            </ul>
          </Callout>
          <Callout tone="warning" title="Common mistake">
            {concept.commonMistake}
          </Callout>
          <Callout tone="info" title="Why it matters">
            {concept.why}
          </Callout>
        </aside>
      </div>
    </Panel>
  );
}
