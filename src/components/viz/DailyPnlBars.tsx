"use client";

import { useMemo, useState } from "react";
import type { DayRow, Limits } from "@/lib/journal/metrics";
import { EmptyState, Legend, money, Tooltip, TipRow, useWidth, type TipState } from "./shared";

const H = 220;
const PAD = { left: 56, right: 12, top: 14, bottom: 24 };

const dayFmt = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const shortFmt = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const asDate = (day: string) => new Date(`${day}T12:00:00Z`);

/**
 * Net P&L per trading day as bars above and below zero, with the account's
 * daily stop and profit lock drawn across, so the days that ran past either
 * stand out. Bars sit on one zero line: up is a green day, down a red one.
 */
export default function DailyPnlBars({ days, limits }: { days: DayRow[]; limits: Limits }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);

  const geo = useMemo(() => {
    if (!width || days.length === 0) return null;
    const values = days.map((d) => d.net);
    const hi = Math.max(0, ...values, limits.profitLock ?? 0) * 1.2 || 1;
    const lo = Math.min(0, ...values, limits.dailyStop ? -limits.dailyStop : 0) * 1.3 || -1;
    const innerW = width - PAD.left - PAD.right;
    const slot = innerW / days.length;
    const barW = Math.max(2, Math.min(36, slot - 2)); // 2px surface gap
    const y = (v: number) => PAD.top + ((hi - v) / (hi - lo)) * (H - PAD.top - PAD.bottom);
    const xMid = (i: number) => PAD.left + i * slot + slot / 2;
    const best = values.indexOf(Math.max(...values));
    const worst = values.indexOf(Math.min(...values));
    // Date labels: the ends, plus every Monday when there's room for them.
    const room = slot >= 14;
    // Labels are about 44px wide: keep 56px between centres. The first and
    // last day always get one; a Monday in between drops out if it crowds them.
    const last = days.length - 1;
    const far = (i: number, j: number) => xMid(i) - xMid(j) >= 56;
    const labels: number[] = [0];
    for (let i = 1; i < last; i++) if (room && asDate(days[i].day).getUTCDay() === 1 && far(i, labels[labels.length - 1])) labels.push(i);
    while (labels.length > 1 && !far(last, labels[labels.length - 1])) labels.pop();
    if (last > 0 && far(last, labels[labels.length - 1])) labels.push(last);
    return { y, xMid, slot, barW, best, worst, labels, innerW };
  }, [days, limits, width]);

  let tip: TipState | null = null;
  if (geo && hover != null) {
    const d = days[hover];
    const past =
      limits.dailyStop && d.net < -limits.dailyStop ? "Past the daily stop" : limits.profitLock && d.net > limits.profitLock ? "Past the profit lock" : null;
    tip = {
      x: geo.xMid(hover),
      y: geo.y(Math.max(0, d.net)),
      content: (
        <>
          <p className="mb-1 text-paper">{dayFmt.format(asDate(d.day))}</p>
          <TipRow label="Net" value={money(d.net)} />
          <TipRow label="Trades" value={d.count} />
          {past && <p className="mt-1 text-fog">{past}</p>}
        </>
      ),
    };
  }


  const zero = geo?.y(0) ?? 0;
  // The limit's value sits on the axis, where no bar can cover it; the legend names it.
  const limitLine = (v: number, color: string) =>
    geo && (
      <g pointerEvents="none">
        <line x1={PAD.left} x2={width - PAD.right} y1={geo.y(v)} y2={geo.y(v)} stroke={color} strokeWidth={1} strokeDasharray="4 3" />
        <text x={PAD.left - 8} y={geo.y(v)} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--fog)">
          {money(v, { digits: 0 })}
        </text>
      </g>
    );
  const legend = [
    ...(limits.profitLock != null
      ? [
          {
            label: `Profit lock ${money(limits.profitLock, { digits: 0 })}`,
            color: "var(--gain)",
            shape: "dash" as const,
          },
        ]
      : []),
    ...(limits.dailyStop != null
      ? [
          {
            label: `Daily stop ${money(-limits.dailyStop, { digits: 0 })}`,
            color: "var(--loss)",
            shape: "dash" as const,
          },
        ]
      : []),
  ];

  return (
    <div>
      {legend.length > 0 && (
        <div className="mb-3">
          <Legend items={legend} />
        </div>
      )}
      <div ref={ref} className="relative" style={{ height: H }}>
        {days.length === 0 && <EmptyState height={H}>Close a trade to see your days.</EmptyState>}
        {geo && (
          <svg width={width} height={H} role="img" aria-label={`Net P&L for each of ${days.length} trading days`} onMouseLeave={() => setHover(null)}>
            <line x1={PAD.left} x2={width - PAD.right} y1={zero} y2={zero} stroke="var(--mist)" strokeWidth={1} />
            <text x={PAD.left - 8} y={zero} dy="0.32em" textAnchor="end" fontSize={11} fill="var(--mist)">
              $0
            </text>
            {limits.dailyStop != null && limitLine(-limits.dailyStop, "var(--loss)")}
            {limits.profitLock != null && limitLine(limits.profitLock, "var(--gain)")}

            {days.map((d, i) => {
              const top = geo.y(Math.max(0, d.net));
              const h = Math.max(1, Math.abs(geo.y(d.net) - zero));
              const x = geo.xMid(i) - geo.barW / 2;
              const r = Math.min(4, geo.barW / 2, h);
              // Rounded only at the data end; flat on the zero line.
              const path =
                d.net >= 0
                  ? `M${x},${zero} V${top + r} q0,-${r} ${r},-${r} H${x + geo.barW - r} q${r},0 ${r},${r} V${zero} Z`
                  : `M${x},${zero} V${zero + h - r} q0,${r} ${r},${r} H${x + geo.barW - r} q${r},0 ${r},-${r} V${zero} Z`;
              return (
                <g key={d.day} onMouseEnter={() => setHover(i)}>
                  <rect x={geo.xMid(i) - geo.slot / 2} y={PAD.top} width={geo.slot} height={H - PAD.top - PAD.bottom} fill="transparent" />
                  <path d={path} fill={d.net >= 0 ? "var(--gain)" : "var(--loss)"} opacity={hover == null || hover === i ? 1 : 0.5} />
                </g>
              );
            })}

            {/* Direct labels on the best and worst day only. */}
            {[geo.best, geo.worst]
              .filter((i, k, a) => a.indexOf(i) === k && days[i].net !== 0)
              .map((i) => (
                <text
                  key={i}
                  x={Math.min(Math.max(geo.xMid(i), PAD.left + 24), width - PAD.right - 24)}
                  y={days[i].net >= 0 ? geo.y(days[i].net) - 6 : geo.y(days[i].net) + 14}
                  textAnchor="middle"
                  fontSize={11}
                  fill="var(--paper)"
                  pointerEvents="none"
                >
                  {money(days[i].net, { digits: 0 })}
                </text>
              ))}

            {geo.labels.map((i) => (
              <text
                key={i}
                x={geo.xMid(i)}
                y={H - 6}
                textAnchor={i === 0 && days.length > 1 ? "start" : i === days.length - 1 && days.length > 1 ? "end" : "middle"}
                fontSize={11}
                fill="var(--mist)"
              >
                {shortFmt.format(asDate(days[i].day))}
              </text>
            ))}
          </svg>
        )}
        <Tooltip tip={tip} containerWidth={width} />
      </div>
    </div>
  );
}
