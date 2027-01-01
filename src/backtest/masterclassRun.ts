import { readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import type { OHLC } from "../indicators/utils";
import { roundTripCostPerUnitUsd } from "../lib/costs/broker";
import { newYorkClock } from "../strategies/ictModels";
import { asiaSweep, breakoutRetest, nyTrap, orderBlock, reversalPattern, settle, withTrend, type SettledTrade, type Signal } from "../strategies/masterclassSetups";
import { parseMt5Bars, resampleBars } from "./mt5Bars";

// The Forex & Gold Masterclass setups on the MT5 1-minute exports, Jan 2020 – Nov 2026.
//   NODE_OPTIONS=--max-old-space-size=8192 npx tsx src/backtest/masterclassRun.ts
// The broker's round trip (spread + commission) comes off every trade, in R.
// Not modelled: the PDF's news blackout (no historical calendar) and swaps.

const DIR = process.env.MT5_EXPORT_DIR ??
  join(homedir(), "Library/Application Support/net.metaquotes.wine.metatrader5/drive_c/users/user/Desktop");
const MARKETS = (process.env.MC_MARKETS ?? "XAUUSD,XAGUSD,BTCUSD,ETHUSD,NDX100,SPX500,GBPUSD").split(",");
const files = readdirSync(DIR);
const MIN = 60_000, DAY = 86_400_000;

const ny = newYorkClock();
// Intraday trades are out by 16:55 New York, before the daily close.
const dayEnd = (t: number) => { const m = ny(t).min, cut = 16 * 60 + 55; return t + ((m < cut ? cut - m : cut + 1440 - m) * MIN); };
const days = (n: number) => (t: number) => t + n * DAY;

const lonFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hourCycle: "h23", hour: "2-digit" });
const lonOpen = new Map<number, number>(); // UTC day → 08:00 London in UTC minutes
function londonOpen(day: number): number {
  let v = lonOpen.get(day);
  if (v === undefined) { v = (8 - (Number(lonFmt.format(new Date(day * DAY + 12 * 3_600_000))) - 12)) * 60; lonOpen.set(day, v); }
  return v;
}
// Asia from 00:00 UTC (5:30 AM IST) to the London open; trades in London's first `hours`.
const asiaPhase = (hours: number) => (t: number) => {
  const day = Math.floor(t / DAY), min = (t % DAY) / MIN, open = londonOpen(day);
  return { day, asia: min < open, trade: min >= open && min < open + hours * 60 };
};

interface Variant { name: string; gold?: boolean; tf: string; signals: (b: (tf: string) => OHLC[]) => Signal[]; targetR: number; beAt?: number; exitBy: (t: number) => number }
const V: Variant[] = [];
for (const [tf, htf, exitBy] of [["5m", "1h", dayEnd], ["15m", "1h", dayEnd], ["1h", "4h", days(10)]] as const) {
  for (const [n, fn] of [["1 OrderBlock", orderBlock], ["2 BreakRetest", breakoutRetest]] as const) {
    V.push({ name: `${n} ${tf} 2R`, tf, signals: (b) => fn(b(tf)), targetR: 2, exitBy });
    V.push({ name: `${n} ${tf} 2R trend`, tf, signals: (b) => withTrend(fn(b(tf)), b(tf), b(htf)), targetR: 2, exitBy });
    V.push({ name: `${n} ${tf} 2R trend BE`, tf, signals: (b) => withTrend(fn(b(tf)), b(tf), b(htf)), targetR: 2, beAt: 0.5, exitBy });
  }
  for (const k of ["double", "hs"] as const) V.push({ name: `Pattern ${k} ${tf} 2R`, tf, signals: (b) => reversalPattern(b(tf), k), targetR: 2, exitBy });
}
for (const tf of ["5m", "15m"]) for (const h of [1, 9]) for (const beAt of [undefined, 0.5])
  V.push({ name: `3 AsiaLondon ${tf} ${h === 1 ? "1st hour" : "all London"} 2R${beAt ? " BE" : ""}`, tf, signals: (b) => asiaSweep(b(tf), { phase: asiaPhase(h) }), targetR: 2, beAt, exitBy: dayEnd });
const UTC_BOX: [number, number] = [780, 1350], IST_BOX: [number, number] = [450, 1020];
const trap = (name: string, o: Parameters<typeof nyTrap>[1], targetR = 1.5, beAt?: number) =>
  V.push({ name: `4 NYTrap ${name}`, gold: true, tf: "3m", signals: (b) => nyTrap(b("3m"), o), targetR, beAt, exitBy: dayEnd });
trap("PDF rules", { session: UTC_BOX });
trap("PDF rules + BE", { session: UTC_BOX }, 1.5, 0.5);
trap("IST box as written", { session: IST_BOX });
trap("IST box + BE", { session: IST_BOX }, 1.5, 0.5);
trap("stop last 2", { session: UTC_BOX, stop: "last2" });
trap("no ADX", { session: UTC_BOX, adx: null });
trap("with Mondays", { session: UTC_BOX, skipMonday: false });
trap("target 1R", { session: UTC_BOX }, 1);
trap("target 2R", { session: UTC_BOX }, 2);
trap("target 3R", { session: UTC_BOX }, 3);

type T = SettledTrade & { net: number };
const res = V.map(() => ({} as Record<string, T[]>));
let skipped = 0;
for (const m of MARKETS) {
  const file = files.find((n) => n.startsWith(`${m}_M1_`));
  if (!file) throw new Error(`no ${m} M1 export`);
  const { bars: m1, barMs } = parseMt5Bars(readFileSync(join(DIR, file)));
  if (barMs !== MIN) throw new Error(`${file} is not 1-minute data`);
  const cache = new Map<string, OHLC[]>();
  const b = (tf: string) => cache.get(tf) ?? cache.set(tf, resampleBars(m1, tf)).get(tf)!;
  V.forEach((v, i) => {
    if (v.gold && m !== "XAUUSD") return;
    const all = settle(b(v.tf), m1, v.signals(b), v).map((t) => {
      const cost = roundTripCostPerUnitUsd(m, t.entry).total / Math.abs(t.entry - t.stop);
      return { ...t, cost, net: t.r - cost };
    });
    // By default, a stop under twice the round-trip cost counts as untradeable.
    res[i][m] = all.filter((t) => t.cost < Number(process.env.MC_MAX_COST_R ?? 0.5));
    skipped += all.length - res[i][m].length;
  });
  console.error(`${m}: ${m1.length} bars, ${new Date(m1[0].openTime).toISOString().slice(0, 10)} – ${new Date(m1[m1.length - 1].openTime).toISOString().slice(0, 10)}`);
}

const sum = (a: number[]) => a.reduce((s, x) => s + x, 0);
const f = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "-");
function line(name: string, ts: T[]) {
  ts = [...ts].sort((a, b) => a.exitTime - b.exitTime);
  const net = ts.map((t) => t.net), n = ts.length || 1;
  const years: Record<string, number> = {};
  for (const t of ts) { const y = String(new Date(t.entryTime).getUTCFullYear()); years[y] = (years[y] ?? 0) + t.net; }
  let eq = 0, pk = 0, dd = 0;
  for (const r of net) { eq += r; pk = Math.max(pk, eq); dd = Math.max(dd, pk - eq); }
  const c = (e: string) => ts.filter((t) => t.exit === e).length;
  const pf = sum(net.filter((r) => r > 0)) / -sum(net.filter((r) => r < 0));
  console.log(`${name.padEnd(36)} n ${String(ts.length).padStart(5)}  T/S/BE/time ${[c("target"), c("stop"), c("be"), c("time")].join("/").padEnd(20)} hit ${f((100 * c("target")) / (c("target") + c("stop")), 1)}%  PF ${f(pf)}  gross ${f(sum(ts.map((t) => t.r)) / n, 3).padStart(6)} net ${f(sum(net) / n, 3).padStart(6)}  total ${f(eq, 0).padStart(5)}R dd ${f(dd, 0).padStart(4)}R  ${Object.entries(years).sort().map(([y, r]) => `${y.slice(2)}:${f(r, 0)}`).join(" ")}`);
}
console.log("== Gold"); V.forEach((v, i) => line(v.name, res[i].XAUUSD ?? []));
console.log(`\n== All ${MARKETS.length} markets`);
V.forEach((v, i) => {
  if (v.gold) return;
  line(v.name, Object.values(res[i]).flat());
  console.log(`    ${Object.entries(res[i]).map(([m, t]) => `${m} ${f(sum(t.map((x) => x.net)) / (t.length || 1), 3)}`).join("  ")}`);
});
console.log("\n== NY trap, the last 97 trades in the data (the PDF reports 97)");
V.forEach((v, i) => { if (v.gold && res[i].XAUUSD) { const t = res[i].XAUUSD.slice(-97); line(`${v.name} from ${new Date(t[0].entryTime).toISOString().slice(0, 10)}`, t); } });
console.log(`\n${skipped} trades left out: stop too close to the cost`);
