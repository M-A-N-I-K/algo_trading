"use client";

import { useState } from "react";
import { gridTotals, type HeatCell, type Slice } from "@/lib/journal/metrics";
import { money, Tooltip, TipRow, useWidth, type TipState } from "./shared";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const LABEL_W = 34;
const TOTAL_W = 128; // weekday totals to the right of the grid
const CELL_GAP = 2;
const HOUR_STRIP = 40; // hour totals under the grid
const AXIS_H = 18;
const ROW = 22; // fixed row height: the chart's height never depends on its width, so it can't jump once measured
const MIN_W = 560; // narrower than this, the grid scrolls sideways instead of shrinking past legibility

// Diverging: loss ↔ neutral ↔ gain. Intensity is sqrt-scaled so a single
// large trade doesn't wash every other cell out to the midpoint.
function cellColor(net: number, maxAbs: number): string {
  if (maxAbs === 0) return "var(--deck-2)";
  const t = Math.sqrt(Math.min(1, Math.abs(net) / maxAbs));
  const pole = net >= 0 ? "var(--gain)" : "var(--loss)";
  return `color-mix(in oklab, ${pole} ${Math.round(18 + t * 82)}%, var(--deck-2))`;
}

const hh = (h: number) => String(h).padStart(2, "0");
const hourRange = (h: number) => `${hh(h)}:00 to ${hh((h + 1) % 24)}:00`;

type Hover = { kind: "cell"; cell: HeatCell } | { kind: "day"; s: Slice } | { kind: "hour"; s: Slice };

/**
 * Net P&L by weekday and hour opened, with each weekday's total to the right
 * and each hour's total underneath. The totals are bars above or below a zero
 * line, so a losing hour reads by position as well as by color.
 */
export default function WeekdayHourHeatmap({ cells }: { cells: HeatCell[] }) {
  const [ref, boxWidth] = useWidth<HTMLDivElement>();
  const width = boxWidth ? Math.max(boxWidth, MIN_W) : 0;
  const [hover, setHover] = useState<Hover | null>(null);
  const maxAbs = Math.max(0, ...cells.filter((c) => c.count).map((c) => Math.abs(c.net)));
  const { byWeekday, byHour } = gridTotals(cells);
  const dayMax = Math.max(1e-9, ...byWeekday.map((s) => Math.abs(s.net)));
  const hourMax = Math.max(1e-9, ...byHour.map((s) => Math.abs(s.net)));

  const step = Math.floor((width - LABEL_W - TOTAL_W) / 24);
  const cell = step - CELL_GAP;
  const cellH = ROW - CELL_GAP;
  const gridH = 7 * ROW;
  const h = gridH + 8 + HOUR_STRIP + AXIS_H;
  const gridRight = LABEL_W + 24 * step;
  const stripMid = gridH + 8 + HOUR_STRIP / 2;
  const totalsX = gridRight + 10;
  const totalsHalf = 30;
  const totalsMid = totalsX + totalsHalf; // zero line of the weekday bars

  let tip: TipState | null = null;
  if (hover?.kind === "cell") {
    const c = hover.cell;
    tip = {
      x: LABEL_W + c.hour * step + cell / 2,
      y: c.weekday * ROW,
      content: (
        <>
          <p className="mb-1 text-paper">
            {DAYS[c.weekday]} {hourRange(c.hour)}
          </p>
          <TipRow label="Trades opened" value={c.count} />
          <TipRow label="Net" value={money(c.net)} />
        </>
      ),
    };
  } else if (hover?.kind === "hour") {
    tip = {
      x: LABEL_W + hover.s.key * step + cell / 2,
      y: gridH,
      content: (
        <>
          <p className="mb-1 text-paper">Every day, {hourRange(hover.s.key)}</p>
          <TipRow label="Trades opened" value={hover.s.count} />
          <TipRow label="Net" value={money(hover.s.net)} />
        </>
      ),
    };
  } else if (hover?.kind === "day") {
    tip = {
      x: totalsMid,
      y: hover.s.key * ROW,
      content: (
        <>
          <p className="mb-1 text-paper">Every {DAYS[hover.s.key]}</p>
          <TipRow label="Trades opened" value={hover.s.count} />
          <TipRow label="Net" value={money(hover.s.net)} />
        </>
      ),
    };
  }

  return (
    <div>
      <div ref={ref} className="overflow-x-auto">
        <div className="relative" style={{ height: h, width: width || undefined }}>
          {width > 0 && (
            <svg
              width={width}
              height={h}
              role="img"
              aria-label="Net P&L by weekday and hour the trade was opened, with totals per weekday and per hour"
              onMouseLeave={() => setHover(null)}
            >
              {DAYS.map((d, wd) => (
                <text key={d} x={0} y={wd * ROW + cellH / 2} dy="0.32em" fontSize={11} fill="var(--mist)">
                  {d}
                </text>
              ))}
              {cells.map((c) => (
                <rect
                  key={`${c.weekday}-${c.hour}`}
                  x={LABEL_W + c.hour * step}
                  y={c.weekday * ROW}
                  width={cell}
                  height={cellH}
                  rx={2}
                  fill={c.count ? cellColor(c.net, maxAbs) : "var(--deck-2)"}
                  fillOpacity={c.count ? 1 : 0.45}
                  stroke={hover?.kind === "cell" && hover.cell === c ? "var(--paper)" : "none"}
                  strokeWidth={1.5}
                  onMouseEnter={() => setHover({ kind: "cell", cell: c })}
                />
              ))}

              {/* Weekday totals */}
              <line x1={totalsMid} x2={totalsMid} y1={0} y2={gridH - CELL_GAP} stroke="var(--mist)" strokeOpacity={0.6} />
              {byWeekday.map((s) => {
                const w = (Math.abs(s.net) / dayMax) * totalsHalf;
                const active = hover?.kind === "day" && hover.s.key === s.key;
                return (
                  <g key={s.key} onMouseEnter={() => setHover({ kind: "day", s })}>
                    <rect x={totalsX} y={s.key * ROW} width={width - totalsX} height={cellH} fill="transparent" />
                    {s.count > 0 && (
                      <rect
                        x={s.net >= 0 ? totalsMid : totalsMid - w}
                        y={s.key * ROW + cellH / 2 - 3}
                        width={Math.max(1, w)}
                        height={6}
                        rx={2}
                        fill={s.net >= 0 ? "var(--gain)" : "var(--loss)"}
                        opacity={hover == null || active ? 1 : 0.55}
                      />
                    )}
                    <text x={width} y={s.key * ROW + cellH / 2} dy="0.32em" textAnchor="end" fontSize={11} fill={s.count ? "var(--fog)" : "var(--mist)"}>
                      {s.count ? money(s.net, { digits: 0 }) : "–"}
                    </text>
                  </g>
                );
              })}

              {/* Hour totals */}
              <line x1={LABEL_W} x2={gridRight - CELL_GAP} y1={stripMid} y2={stripMid} stroke="var(--mist)" strokeOpacity={0.6} />
              <text x={0} y={stripMid} dy="0.32em" fontSize={11} fill="var(--mist)">
                All
              </text>
              {byHour.map((s) => {
                const bh = (Math.abs(s.net) / hourMax) * (HOUR_STRIP / 2 - 2);
                const active = hover?.kind === "hour" && hover.s.key === s.key;
                return (
                  <g key={s.key} onMouseEnter={() => setHover({ kind: "hour", s })}>
                    <rect x={LABEL_W + s.key * step} y={gridH + 4} width={step} height={HOUR_STRIP + 4} fill="transparent" />
                    {s.count > 0 && (
                      <rect
                        x={LABEL_W + s.key * step}
                        y={s.net >= 0 ? stripMid - bh : stripMid}
                        width={cell}
                        height={Math.max(1, bh)}
                        rx={2}
                        fill={s.net >= 0 ? "var(--gain)" : "var(--loss)"}
                        opacity={hover == null || active ? 1 : 0.55}
                      />
                    )}
                  </g>
                );
              })}

              {[0, 6, 12, 18, 23].map((hr) => (
                <text key={hr} x={LABEL_W + hr * step + cell / 2} y={h - 4} textAnchor="middle" fontSize={11} fill="var(--mist)">
                  {hh(hr)}
                </text>
              ))}
            </svg>
          )}
          <Tooltip tip={tip} containerWidth={width} />
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fog">
        <span>Losing</span>
        <span
          className="h-2 w-28 rounded-full"
          style={{
            background:
              "linear-gradient(90deg, var(--loss), color-mix(in oklab, var(--loss) 18%, var(--deck-2)), var(--deck-2), color-mix(in oklab, var(--gain) 18%, var(--deck-2)), var(--gain))",
          }}
        />
        <span>Winning</span>
        <span className="ml-2 text-mist">Your local time. Totals per weekday on the right, per hour underneath.</span>
      </div>
    </div>
  );
}
