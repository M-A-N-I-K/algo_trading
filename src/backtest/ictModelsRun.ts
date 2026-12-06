import { readFeedCandles } from "../lib/mt5/feed";
import { roundTripCostPerUnitUsd } from "../lib/costs/broker";
import { findIctOrders, settleOrders, type IctModel, type IctOptions } from "../strategies/ictModels";

// Backtests the Concepts page's entry models on the MT5 terminal's own bars
// (15m execution, 1h trend) with resting limit orders and the prop account's
// costs, in R. Prints one row per model × market, then the totals.
//
//   npx tsx src/backtest/ictModelsRun.ts                 # defaults
//   ICT_VARIANT='{"displacementAtr":0}' npx tsx src/backtest/ictModelsRun.ts

const MARKETS = (process.env.ICT_MARKETS ?? "XAUUSD,XAGUSD,BTCUSD,ETHUSD,NDX100,SPX500,EURUSD,GBPUSD").split(",");
const MODELS = (process.env.ICT_MODELS ?? "A,B,C").split(",") as IctModel[];
const LTF = process.env.ICT_LTF ?? "15m";
const HTF = process.env.ICT_HTF ?? "1h";
const variant: IctOptions = process.env.ICT_VARIANT ? JSON.parse(process.env.ICT_VARIANT) : {};

interface Row { model: IctModel; market: string; n: number; perWeek: number; win: number; pfNet: number; avgGross: number; avgNet: number; totalNet: number; dd: number; years: Record<string, number> }

const pf = (rs: number[]) => {
  const w = rs.filter((r) => r > 0).reduce((s, r) => s + r, 0);
  const l = -rs.filter((r) => r < 0).reduce((s, r) => s + r, 0);
  return l === 0 ? Infinity : w / l;
};
const maxDd = (rs: number[]) => {
  let eq = 0, peak = 0, dd = 0;
  for (const r of rs) { eq += r; peak = Math.max(peak, eq); dd = Math.max(dd, peak - eq); }
  return dd;
};

async function main() {
  const rows: Row[] = [];
  const all: Record<string, { gross: number[]; net: number[]; weeks: number }> = {};
  for (const market of MARKETS) {
    const ltf = await readFeedCandles(market, LTF);
    const htf = await readFeedCandles(market, HTF);
    if (!ltf || !htf) { console.log(`${market}: no MT5 bars`); continue; }
    const weeks = (ltf[ltf.length - 1].openTime - ltf[0].openTime) / (7 * 86_400_000);
    for (const model of MODELS) {
      const trades = settleOrders(ltf, findIctOrders(model, ltf, htf, variant));
      const gross = trades.map((t) => t.r);
      const net = trades.map((t) => t.r - roundTripCostPerUnitUsd(market, Math.abs(t.entry)).total / Math.abs(t.entry - t.stop));
      const years: Record<string, number> = {};
      trades.forEach((t, i) => { const y = new Date(ltf[t.fillIdx].openTime).getUTCFullYear(); years[y] = (years[y] ?? 0) + net[i]; });
      const sum = (a: number[]) => a.reduce((s, r) => s + r, 0);
      rows.push({
        model, market, n: trades.length, perWeek: trades.length / weeks,
        win: trades.length ? net.filter((r) => r > 0).length / trades.length : 0,
        pfNet: pf(net), avgGross: trades.length ? sum(gross) / trades.length : 0, avgNet: trades.length ? sum(net) / trades.length : 0,
        totalNet: sum(net), dd: maxDd(net), years,
      });
      const a = (all[model] ??= { gross: [], net: [], weeks });
      a.gross.push(...gross); a.net.push(...net); a.weeks = Math.max(a.weeks, weeks);
    }
    const first = new Date(ltf[0].openTime).toISOString().slice(0, 10), last = new Date(ltf[ltf.length - 1].openTime).toISOString().slice(0, 10);
    console.error(`${market}: ${first} → ${last}`);
  }
  const f = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "∞");
  console.log(`${LTF} entries, ${HTF} trend, variant ${JSON.stringify(variant)}`);
  console.log("model market    trades /wk  win%  PFnet avgR(gross) avgR(net) totalR(net) maxDD(R)  by year (net R)");
  for (const r of rows) {
    const yrs = Object.entries(r.years).map(([y, v]) => `${y}:${f(v, 1)}`).join(" ");
    console.log(`${r.model}     ${r.market.padEnd(9)} ${String(r.n).padStart(5)} ${f(r.perWeek, 1).padStart(4)} ${f(r.win * 100, 0).padStart(4)} ${f(r.pfNet).padStart(6)} ${f(r.avgGross, 3).padStart(10)} ${f(r.avgNet, 3).padStart(9)} ${f(r.totalNet, 1).padStart(10)} ${f(r.dd, 1).padStart(8)}  ${yrs}`);
  }
  for (const [model, a] of Object.entries(all)) {
    const sum = (x: number[]) => x.reduce((s, r) => s + r, 0);
    console.log(`ALL ${model}: ${a.net.length} trades, PF net ${f(pf(a.net))}, avg ${f(sum(a.gross) / a.net.length, 3)}R gross / ${f(sum(a.net) / a.net.length, 3)}R net, total ${f(sum(a.net), 1)}R net`);
  }
}

main();
