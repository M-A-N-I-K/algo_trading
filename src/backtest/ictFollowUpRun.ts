import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { OHLC } from "../indicators/utils";
import { roundTripCostPerUnitUsd } from "../lib/costs/broker";
import { parseMt5Bars, resampleBars } from "./mt5Bars";
import { findIctOrders, newYorkClock, settleOrders, type IctModel, type IctOptions } from "../strategies/ictModels";
import { findOrbTrades } from "../strategies/openingRangeBreakout";

// Follow-up tests from the web research (2026-12-06), on the long MT5 bar
// exports (Jan 2020 – Nov 2026) instead of the 3-year live feed:
//   1. models A/B with a daily-trend filter (15m entries, 1h trend)
//   2. 5-minute opening range breakout on the indices
//   3. models A/B/C on 4h entries with a daily trend
//
//   npx tsx src/backtest/ictFollowUpRun.ts [trend|orb|4h]

const DIR = process.env.MT5_EXPORT_DIR ??
  join(homedir(), "Library/Application Support/net.metaquotes.wine.metatrader5/drive_c/users/user/Desktop");
const TF: Record<string, string> = { "5m": "M5", "15m": "M15", "1h": "H1", "4h": "H4", "1d": "Daily" };
const files = readdirSync(DIR);
const m1Cache = new Map<string, OHLC[]>();

function load(symbol: string, interval: string): OHLC[] | null {
  const f = files.find((n) => n.startsWith(`${symbol}_${TF[interval]}_`) && n.endsWith(".csv"));
  if (f) {
    let text = readFileSync(join(DIR, f), "utf8");
    // Daily exports have no <TIME> column: every bar opens at 00:00 server time.
    if (!text.slice(0, 200).includes("<TIME>"))
      text = text.replace(/^(\S+)\t/gm, (_, d) => (d === "<DATE>" ? "<DATE>\t<TIME>\t" : `${d}\t00:00:00\t`));
    return parseMt5Bars(text).bars;
  }
  const m1 = files.find((n) => n.startsWith(`${symbol}_M1_`));
  if (!m1 || interval === "1d") return null;
  if (!m1Cache.has(symbol)) m1Cache.set(symbol, parseMt5Bars(readFileSync(join(DIR, m1))).bars);
  return resampleBars(m1Cache.get(symbol)!, interval);
}

const sum = (a: number[]) => a.reduce((s, r) => s + r, 0);
const pf = (rs: number[]) => {
  const w = sum(rs.filter((r) => r > 0)), l = -sum(rs.filter((r) => r < 0));
  return l === 0 ? Infinity : w / l;
};
const f = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "∞");
const netR = (market: string, entry: number, stop: number, r: number) =>
  r - roundTripCostPerUnitUsd(market, Math.abs(entry)).total / Math.abs(entry - stop);

interface Res { label: string; n: number; net: number[]; gross: number[]; years: Record<string, number> }
function line(r: Res) {
  const yrs = Object.entries(r.years).map(([y, v]) => `${y.slice(2)}:${f(v, 0)}`).join(" ");
  console.log(`${r.label.padEnd(26)} ${String(r.n).padStart(5)}  win ${f((r.net.filter((x) => x > 0).length / (r.n || 1)) * 100, 0).padStart(3)}%  PF ${f(pf(r.net)).padStart(5)}  gross ${f(sum(r.gross) / (r.n || 1), 3).padStart(6)}  net ${f(sum(r.net) / (r.n || 1), 3).padStart(6)}  total ${f(sum(r.net), 1).padStart(7)}R  ${yrs}`);
}
function total(label: string, rs: Res[]) {
  const net = rs.flatMap((r) => r.net), gross = rs.flatMap((r) => r.gross);
  const yearsUp = new Set<string>(), yearsAll = new Set<string>();
  const byYear: Record<string, number> = {};
  rs.forEach((r) => Object.entries(r.years).forEach(([y, v]) => (byYear[y] = (byYear[y] ?? 0) + v)));
  Object.entries(byYear).forEach(([y, v]) => { yearsAll.add(y); if (v > 0) yearsUp.add(y); });
  const marketsUp = rs.filter((r) => sum(r.net) > 0).length;
  console.log(`== ${label}: ${net.length} trades, PF ${f(pf(net))}, ${f(sum(gross) / net.length, 3)}R gross / ${f(sum(net) / net.length, 3)}R net, total ${f(sum(net), 1)}R; markets up ${marketsUp}/${rs.length}, years up ${yearsUp.size}/${yearsAll.size}\n`);
}

// One account trading every market: once ACCOUNT_CAP trades have closed at a loss
// in a New York day, no new trade opens until the next day.
const ACCOUNT_CAP = Number(process.env.ICT_ACCOUNT_CAP ?? Infinity);
const nyClock = newYorkClock();
function accountCap(label: string, all: { fill: number; exit: number; net: number; gross: number }[]) {
  all.sort((a, b) => a.fill - b.fill);
  const kept: typeof all = [];
  for (const t of all) {
    const d = nyClock(t.fill).day;
    const lost = kept.filter((k) => k.net < 0 && k.exit < t.fill && nyClock(k.exit).day === d).length;
    if (lost < ACCOUNT_CAP) kept.push(t);
  }
  const years: Record<string, number> = {};
  kept.forEach((t) => { const y = String(new Date(t.fill).getUTCFullYear()); years[y] = (years[y] ?? 0) + t.net; });
  const byYear = Object.values(years);
  let eq = 0, pk = 0, dd = 0;
  for (const t of kept) { eq += t.net; pk = Math.max(pk, eq); dd = Math.max(dd, pk - eq); }
  console.log(`## ${label} ACCOUNT cap ${ACCOUNT_CAP}: ${kept.length}/${all.length} trades kept, PF ${f(pf(kept.map((t) => t.net)))}, ${f(sum(kept.map((t) => t.net)) / kept.length, 3)}R net, total ${f(eq, 1)}R, maxDD ${f(dd, 1)}R, years up ${byYear.filter((v) => v > 0).length}/${byYear.length}  ${Object.entries(years).map(([y, v]) => `${y.slice(2)}:${f(v, 0)}`).join(" ")}\n`);
}

function runModels(markets: string[], models: IctModel[], ltfI: string, htfI: string, variants: [string, IctOptions][]) {
  const data = markets.map((m) => ({ m, ltf: load(m, ltfI), htf: load(m, htfI), day: load(m, "1d") }));
  for (const model of models) for (const [vName, v] of variants) {
    const rs: Res[] = [];
    const account: { fill: number; exit: number; net: number; gross: number }[] = [];
    for (const { m, ltf, htf, day } of data) {
      if (!ltf || !htf || !day) continue;
      const cap = { maxLossesPerDay: LOSS_CAP, isLoss: (t: { entry: number; stop: number; r: number }) => netR(m, t.entry, t.stop, t.r) < 0 };
      // A stop closer than the round-trip cost can't be traded (bad ticks make a few of these).
      const orders = findIctOrders(model, ltf, htf, v, day).filter(
        (o) => Math.abs(o.entry - o.stop) > roundTripCostPerUnitUsd(m, Math.abs(o.entry)).total,
      );
      const trades = settleOrders(ltf, orders, cap);
      trades.forEach((t, i) => account.push({ fill: ltf[t.fillIdx].openTime, exit: ltf[t.exitIdx].closeTime, net: netR(m, t.entry, t.stop, t.r), gross: t.r }));
      const years: Record<string, number> = {};
      const net = trades.map((t) => netR(m, t.entry, t.stop, t.r));
      trades.forEach((t, i) => { const y = String(new Date(ltf[t.fillIdx].openTime).getUTCFullYear()); years[y] = (years[y] ?? 0) + net[i]; });
      const r = { label: `${model} ${vName} ${m}`, n: trades.length, net, gross: trades.map((t) => t.r), years };
      line(r); rs.push(r);
    }
    total(`${model} ${ltfI}/${htfI} ${vName}`, rs);
    if (ACCOUNT_CAP < Infinity) accountCap(`${model} ${ltfI}/${htfI} ${vName}`, account);
  }
}

// ICT_LOSS_CAP=2: no new trades for the New York day after 2 losing trades (after costs).
const LOSS_CAP = Number(process.env.ICT_LOSS_CAP ?? Infinity);
const MARKETS = ["XAUUSD", "XAGUSD", "BTCUSD", "ETHUSD", "NDX100", "SPX500", "GBPUSD"];
const which = process.argv[2] ?? "trend";

if (which === "trend") {
  runModels(MARKETS, ["A", "B"], "15m", "1h", [["none", {}], ["sma20", { dayTrend: "sma20" }], ["struct", { dayTrend: "structure" }]]);
}
if (which === "15m") {
  runModels(MARKETS, ["A", "B", "C"], "15m", "1h", [["none", {}], ["sma20", { dayTrend: "sma20" }]]);
}
if (which === "4h") {
  runModels(MARKETS, ["A", "B", "C"], "4h", "1d", [["none", {}], ["sma20", { dayTrend: "sma20" }], ["k1", { swingK: 1 }]]);
}
if (which === "orb") {
  for (const targetR of [10, 2, Infinity]) for (const range of [5, 15, 30]) {
    const rs: Res[] = [];
    for (const m of ["NDX100", "SPX500"]) {
      const c = load(m, "5m");
      if (!c) continue;
      const day = load(m, "1d")!;
      const trades = findOrbTrades(c, { targetR, rangeMinutes: range });
      const net = trades.map((t) => netR(m, t.entry, t.stop, t.r));
      const years: Record<string, number> = {};
      trades.forEach((t, i) => { const y = String(new Date(c[t.entryIdx].openTime).getUTCFullYear()); years[y] = (years[y] ?? 0) + net[i]; });
      const r = { label: `ORB ${range}m ${targetR}R ${m}`, n: trades.length, net, gross: trades.map((t) => t.r), years };
      line(r); rs.push(r);
      void day;
    }
    total(`ORB ${range}m target ${targetR}R`, rs);
  }
}
