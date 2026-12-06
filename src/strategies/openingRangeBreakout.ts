import type { OHLC } from "../indicators/utils";
import type { Signal, Strategy, TradeTarget } from "../types";
import { newYorkClock } from "./ictModels";

// Opening range breakout, after Zarattini & Aziz, "Can Day Trading Really Be
// Profitable?" (SSRN 4416622, 2023). The opening range is the first
// `rangeMinutes` after the 09:30 New York open. If it closes above where it
// opened, go long; below, go short; unchanged, no trade. Enter at the open
// of the next candle, stop at the far end of the range, target `targetR` ×
// risk, otherwise out at 16:00 New York. One trade a day.
//
// The paper uses a 5-minute range. On the broker's MT5 bars (Jan 2020 – Nov
// 2026) a 30-minute range did better on NDX100, so that is the default.

export interface OrbOptions {
  rangeMinutes?: number; // length of the opening range, a multiple of the bar size
  targetR?: number; // Infinity = hold to the close
  clock?: (ms: number) => { day: number; min: number };
}

export const ORB_DEFAULTS = { rangeMinutes: 30, targetR: 10 };

const OPEN = 9 * 60 + 30;
const CLOSE = 16 * 60;

export interface OrbSetup {
  day: number; // New York calendar day
  side: "long" | "short";
  signalIdx: number; // last candle of the opening range
  rangeHigh: number;
  rangeLow: number;
  stop: number;
  exitAt: number; // 16:00 New York that day, ms
}

/** Opening-range setups, one per New York day, known at the close of the range's last candle. */
export function findOrbSetups(c: OHLC[], options: OrbOptions = {}): OrbSetup[] {
  const rangeMinutes = options.rangeMinutes ?? ORB_DEFAULTS.rangeMinutes;
  const clock = options.clock ?? newYorkClock();
  const k = c.map((b) => clock(b.openTime));
  const out: OrbSetup[] = [];
  for (let i = 0; i < c.length; i++) {
    if (k[i].min !== OPEN) continue;
    let j = i, hi = c[i].high, lo = c[i].low;
    while (j + 1 < c.length && k[j + 1].day === k[i].day && k[j + 1].min < OPEN + rangeMinutes) {
      j++;
      hi = Math.max(hi, c[j].high);
      lo = Math.min(lo, c[j].low);
    }
    // The range must be complete: its last candle ends exactly rangeMinutes after the open.
    const barMin = Math.round((c[j].closeTime + 1 - c[j].openTime) / 60_000);
    if (k[j].min + barMin !== OPEN + rangeMinutes) continue;
    const move = c[j].close - c[i].open;
    if (move === 0) continue;
    const long = move > 0;
    out.push({
      day: k[i].day, side: long ? "long" : "short", signalIdx: j, rangeHigh: hi, rangeLow: lo,
      stop: long ? lo : hi, exitAt: c[i].openTime + (CLOSE - OPEN) * 60_000,
    });
  }
  return out;
}

export interface OrbTrade {
  day: number;
  side: "long" | "short";
  entryIdx: number;
  exitIdx: number;
  entry: number;
  stop: number;
  r: number; // before costs
  exit: "stop" | "target" | "close";
}

/** Settles every setup: in at the next open, out at the stop, the target or the last candle before 16:00. */
export function findOrbTrades(c: OHLC[], options: OrbOptions = {}): OrbTrade[] {
  const targetR = options.targetR ?? ORB_DEFAULTS.targetR;
  const trades: OrbTrade[] = [];
  for (const s of findOrbSetups(c, options)) {
    const e = s.signalIdx + 1;
    if (e >= c.length || c[e].openTime >= s.exitAt || c[e].openTime - c[s.signalIdx].closeTime > 1) continue;
    const long = s.side === "long";
    const entry = c[e].open;
    const risk = long ? entry - s.stop : s.stop - entry;
    if (!(risk > 0)) continue;
    const target = long ? entry + targetR * risk : entry - targetR * risk;
    let exitIdx = e, r = 0, exit: OrbTrade["exit"] = "close";
    for (let t = e; t < c.length && c[t].openTime < s.exitAt; t++) {
      const b = c[t];
      exitIdx = t;
      if (long ? b.low <= s.stop : b.high >= s.stop) {
        const px = long ? Math.min(b.open, s.stop) : Math.max(b.open, s.stop);
        r = (long ? px - entry : entry - px) / risk;
        exit = "stop";
        break;
      }
      if (long ? b.high >= target : b.low <= target) {
        r = targetR;
        exit = "target";
        break;
      }
      r = (long ? b.close - entry : entry - b.close) / risk;
    }
    trades.push({ day: s.day, side: s.side, entryIdx: e, exitIdx, entry, stop: s.stop, r, exit });
  }
  return trades;
}

/** The registry's strategy: signals on the range's last candle, the engine fills at the next open. */
export function createOpeningRangeBreakoutStrategy(options: OrbOptions = {}): Strategy {
  const targetR = options.targetR ?? ORB_DEFAULTS.targetR;
  const build = (candles: OHLC[]) => {
    const signals: Signal[] = candles.map(() => "HOLD");
    const targets: (TradeTarget | null)[] = candles.map(() => null);
    for (const s of findOrbSetups(candles, options)) {
      const ref = candles[s.signalIdx].close; // the fill is the next open; the close stands in for it
      const risk = Math.abs(ref - s.stop);
      if (!(risk > 0) || (s.side === "long" ? ref <= s.stop : ref >= s.stop)) continue;
      signals[s.signalIdx] = s.side === "long" ? "BUY" : "SELL";
      targets[s.signalIdx] = {
        stopLoss: s.stop,
        takeProfit: s.side === "long" ? ref + targetR * risk : ref - targetR * risk,
        exitAt: s.exitAt,
      };
    }
    return { signals, targets };
  };
  return {
    name: "Opening Range Breakout",
    generateSignals: (candles) => build(candles).signals,
    getTradeTargets: (candles) => build(candles).targets,
  };
}
