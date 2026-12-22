import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { OHLC } from "../indicators/utils";
import { roundTripCostPerUnitUsd } from "../lib/costs/broker";
import { SERVER_TIME_ZONE } from "../lib/mt5/report";
import { parseMt5Bars, resampleBars } from "./mt5Bars";
import { findSvpTrades, type SvpEntry, type SvpOptions, type SvpTarget } from "../strategies/volumeProfile";

// Volume-profile fade (sell VAH, buy VAL) on the MT5 bar exports, Jan 2020 – Nov 2026.
//   npx tsx src/backtest/svpRun.ts          intraday: trades close at the session's end
//   SVP_MODE=swing npx tsx src/backtest/svpRun.ts   weekly/monthly profiles, held for days
// Costs: the broker's round trip (spread + commission) is taken off every trade in R.

const DIR = process.env.MT5_EXPORT_DIR ??
  join(homedir(), "Library/Application Support/net.metaquotes.wine.metatrader5/drive_c/users/user/Desktop");
const TF: Record<string, string> = { "5m": "M5", "15m": "M15", "1h": "H1", "4h": "H4" };
const files = readdirSync(DIR);
const cache = new Map<string, OHLC[]>();
function load(symbol: string, interval: string): OHLC[] {
  const key = `${symbol}${interval}`;
  if (!cache.has(key) && interval === "1d") cache.set(key, resampleBars(load(symbol, "1h"), "1d"));
  if (!cache.has(key)) {
    const f = files.find((n) => n.startsWith(`${symbol}_${TF[interval]}_`) && n.endsWith(".csv"));
    if (!f) throw new Error(`no ${symbol} ${interval} export`);
    cache.set(key, parseMt5Bars(readFileSync(join(DIR, f), "utf8")).bars);
  }
  return cache.get(key)!;
}

// Sessions on the broker's server clock (the day the firm's daily limit resets on).
const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: SERVER_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" });
const dayCache = new Map<number, string>();
const serverDay = (t: number) => {
  const h = Math.floor(t / 3_600_000);
  let d = dayCache.get(h);
  if (!d) { d = fmt.format(new Date(t)); dayCache.set(h, d); }
  return d;
};
const serverWeek = (t: number) => {
  const d = new Date(`${serverDay(t)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};

const serverMonth = (t: number) => serverDay(t).slice(0, 7);
const SWING = process.env.SVP_MODE === "swing";

const MARKETS = ["XAUUSD", "BTCUSD", "NDX100"];
const TARGETS: SvpTarget[] = [1, 1.5, 2, 3, 4, "poc", "opposite"];
type Setup = { name: string; profileTf: string; tf: string; session: (t: number) => string; maxHoldBars?: number };
const SWING_SETUPS: Setup[] = [
  { name: "week 4h close@end", profileTf: "1h", tf: "4h", session: serverWeek },
  { name: "week 4h hold10d", profileTf: "1h", tf: "4h", session: serverWeek, maxHoldBars: 60 },
  { name: "week 1d hold10d", profileTf: "1h", tf: "1d", session: serverWeek, maxHoldBars: 10 },
  { name: "month 4h hold20d", profileTf: "4h", tf: "4h", session: serverMonth, maxHoldBars: 120 },
  { name: "month 1d hold20d", profileTf: "4h", tf: "1d", session: serverMonth, maxHoldBars: 20 },
  { name: "month 1d close@end", profileTf: "4h", tf: "1d", session: serverMonth },
];
const INTRADAY_SETUPS: Setup[] = [
  { name: "day 5m", profileTf: "5m", tf: "5m", session: serverDay },
  { name: "day 15m", profileTf: "5m", tf: "15m", session: serverDay },
  { name: "day 1h", profileTf: "5m", tf: "1h", session: serverDay },
  { name: "week 1h", profileTf: "1h", tf: "1h", session: serverWeek },
  { name: "week 4h", profileTf: "1h", tf: "4h", session: serverWeek },
];
const SETUPS = SWING ? SWING_SETUPS : INTRADAY_SETUPS;
const FILTERS: [string, Partial<SvpOptions>][] = [["all", {}], ["openIn", { openInside: true }]];
// 18:00–21:00 IST is 12:30–15:30 UTC; the nearest whole hours.
if (process.env.SVP_WINDOW && !SWING) FILTERS.push(["18-21IST", { hours: [12, 16] }]);

const sum = (a: number[]) => a.reduce((s, r) => s + r, 0);
const pf = (rs: number[]) => { const w = sum(rs.filter((r) => r > 0)), l = -sum(rs.filter((r) => r < 0)); return l === 0 ? Infinity : w / l; };
const f = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "∞");

interface Row { label: string; n: number; avg: number; pf: number; total: number; win: number; perMkt: string; first: number; second: number; yearsUp: string; maxDd: number }
const rows: Row[] = [];

for (const s of SETUPS) for (const entry of ["limit", "rejection"] as SvpEntry[]) for (const [fName, fOpt] of FILTERS) for (const target of TARGETS) {
  const all: { t: number; g: number; r: number }[] = [];
  const perMkt: string[] = [];
  for (const m of MARKETS) {
    const trades = findSvpTrades(load(m, s.profileTf), load(m, s.tf), s.session, { entry, target, maxHoldBars: s.maxHoldBars, ...fOpt })
      // A stop tighter than the round-trip cost can't be traded.
      .map((t) => ({ t: t.entryTime, g: t.r, r: t.r -roundTripCostPerUnitUsd(m, t.entry).total / Math.abs(t.entry - t.stop), risk: Math.abs(t.entry - t.stop), cost: roundTripCostPerUnitUsd(m, t.entry).total }))
      .filter((t) => t.risk > 2 * t.cost);
    perMkt.push(`${m.slice(0, 3)} ${String(trades.length).padStart(4)} ${f(sum(trades.map((t) => t.r)) / (trades.length || 1), 3).padStart(6)}`);
    all.push(...trades);
  }
  all.sort((a, b) => a.t - b.t);
  const net = all.map((t) => t.r);
  const split = Date.UTC(2024, 0, 1);
  const years: Record<string, number> = {};
  all.forEach((t) => { const y = String(new Date(t.t).getUTCFullYear()); years[y] = (years[y] ?? 0) + t.r; });
  let eq = 0, pk = 0, dd = 0;
  for (const r of net) { eq += r; pk = Math.max(pk, eq); dd = Math.max(dd, pk - eq); }
  const a = all.filter((t) => t.t < split).map((t) => t.r), b = all.filter((t) => t.t >= split).map((t) => t.r);
  rows.push({
    label: `${s.name} ${entry} ${fName} ${target}${typeof target === "number" ? "R" : ""}`,
    n: net.length, avg: sum(net) / (net.length || 1), pf: pf(net), total: sum(net), win: net.filter((r) => r > 0).length / (net.length || 1),
    perMkt: perMkt.join(" | "), first: sum(a) / (a.length || 1), second: sum(b) / (b.length || 1),
    yearsUp: `${Object.values(years).filter((v) => v > 0).length}/${Object.keys(years).length}`, maxDd: dd,
  });
  const r = rows[rows.length - 1];
  console.log(`${r.label.padEnd(40)} n ${String(r.n).padStart(5)} win ${f(r.win * 100, 0).padStart(3)}% PF ${f(r.pf).padStart(5)} gross ${f(sum(all.map((t) => t.g)) / (all.length || 1), 3).padStart(6)}R net ${f(r.avg, 3).padStart(6)}R total ${f(r.total, 0).padStart(6)}R dd ${f(r.maxDd, 0).padStart(4)}R  20-23 ${f(r.first, 3).padStart(6)} 24-26 ${f(r.second, 3).padStart(6)} yrs ${r.yearsUp}  ${r.perMkt}`);
}

console.log("\n== Best 12 by net R per trade (at least 150 trades)");
for (const r of rows.filter((r) => r.n >= (SWING ? 100 : 150)).sort((a, b) => b.avg - a.avg).slice(0, 12))
  console.log(`${r.label.padEnd(40)} n ${String(r.n).padStart(5)} PF ${f(r.pf)} net ${f(r.avg, 3)}R  20-23 ${f(r.first, 3)} 24-26 ${f(r.second, 3)} yrs ${r.yearsUp}  ${r.perMkt}`);
console.log(`\n${rows.filter((r) => r.avg > 0).length}/${rows.length} variants positive after costs`);
