// One sentence per dashboard chart saying what it shows for these trades, so
// the answer comes before the chart. Pure: built from metrics.ts outputs.

import type { DaysTakeaway, EquityPoint, GroupRow, HoldSplit, Limits, RTakeaway, Slice } from "@/lib/journal/metrics";
import { extremes } from "@/lib/journal/metrics";
import { duration, money as fmtMoney, pct, signedNumber } from "./format";

// A word joiner after the minus keeps "−$209.88" from wrapping after the sign.
const money = (...a: Parameters<typeof fmtMoney>) => fmtMoney(...a).replace("−", "−\u2060");

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const hh = (h: number) => String(h).padStart(2, "0");
const dayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const dayName = (day: string) => dayFmt.format(new Date(`${day}T12:00:00Z`));

export function equityText(series: EquityPoint[]): string | null {
  if (!series.length) return null;
  const last = series[series.length - 1];
  const peak = Math.max(0, ...series.map((p) => p.net));
  const costs = last.gross - last.net;
  const where =
    last.drawdown < -0.005
      ? `${money(-last.drawdown, { sign: false })} below your best of ${money(peak)}`
      : "at its high";
  const cost = costs > 0.5 ? ` Fees and funding took ${money(costs, { sign: false })}.` : "";
  return `Net ${money(last.net)} after ${plural(series.length, "trade")}, ${where}.${cost}`;
}

export function daysText(t: DaysTakeaway, limits: Limits): string | null {
  if (!t.green && !t.red) return null;
  const parts = [`${plural(t.green, "green day")}, ${t.red} red.`];
  if (limits.dailyStop) {
    parts.push(
      t.overStop
        ? `${t.overStop === 1 ? "One day" : `${t.overStop} days`} closed past the ${money(limits.dailyStop, { sign: false, digits: 0 })} daily stop.`
        : `No day closed past the ${money(limits.dailyStop, { sign: false, digits: 0 })} daily stop.`,
    );
  }
  if (t.worst) parts.push(`Worst ${dayName(t.worst.day)}, ${money(t.worst.net)}.`);
  if (t.best) parts.push(`Best ${dayName(t.best.day)}, ${money(t.best.net)}.`);
  return parts.join(" ");
}

export function rText(r: RTakeaway): string | null {
  if (!r.count) return null;
  const first = `${r.fullLosses} of ${r.count} trades lost a full 1R or more; ${r.bigWins} made 2R or more.`;
  if (r.avgWinR == null || r.avgLossR == null || r.breakevenWinRate == null || r.winRate == null) return first;
  const verdict = r.winRate >= r.breakevenWinRate ? "you win" : "you only win";
  return `${first} With wins of ${signedNumber(r.avgWinR, 1, "R")} and losses of ${signedNumber(-r.avgLossR, 1, "R")} on average, you break even winning ${pct(r.breakevenWinRate, 0)} of trades; ${verdict} ${pct(r.winRate, 0)}.`;
}

export function timingText(byHour: Slice[], byWeekday: Slice[]): string | null {
  const h = extremes(byHour);
  const d = extremes(byWeekday);
  const parts: string[] = [];
  if (h.worst) parts.push(`Worst hour ${hh(h.worst.key)}:00, ${money(h.worst.net)} over ${plural(h.worst.count, "trade")}.`);
  if (h.best) parts.push(`Best ${hh(h.best.key)}:00, ${money(h.best.net)} over ${plural(h.best.count, "trade")}.`);
  if (d.worst) parts.push(`${DAYS[d.worst.key]}s cost you the most: ${money(d.worst.net)}.`);
  return parts.length ? parts.join(" ") : null;
}

export function holdText(s: HoldSplit): string | null {
  if (!s.quick.count || !s.held.count) return null;
  const cut = duration(s.cutoff);
  return `Closed within ${cut}: ${plural(s.quick.count, "trade")}, ${money(s.quick.net)}. Held ${cut} or longer: ${plural(s.held.count, "trade")}, ${money(s.held.net)}.`;
}

export function groupText(rows: GroupRow[], labelOf: (k: string) => string = (k) => k): string | null {
  if (rows.length < 2) return null;
  const sorted = [...rows].sort((a, b) => a.net - b.net);
  const worst = sorted[0];
  const best = sorted[sorted.length - 1];
  const parts: string[] = [];
  if (best.net > 0) parts.push(`${labelOf(best.key)} made the most: ${money(best.net)} over ${plural(best.count, "trade")}.`);
  if (worst.net < 0) parts.push(`${labelOf(worst.key)} lost the most: ${money(worst.net)} over ${plural(worst.count, "trade")}.`);
  return parts.length ? parts.join(" ") : null;
}
