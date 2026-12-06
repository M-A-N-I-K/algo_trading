import type { OHLC } from "../indicators/utils";
import { newYorkClock } from "./ictModels";

// The 5-minute opening range breakout of Zarattini & Aziz, "Can Day Trading
// Really Be Profitable?" (SSRN 4416622, 2023): the first candle after the
// 09:30 New York open sets the direction (up-close → long, down-close →
// short, doji → no trade). Enter at the next candle's open, stop at the far
// end of the opening candle, target `targetR` × risk, otherwise out at the
// close of the last candle before 16:00 New York. One trade a day.

export interface OrbOptions {
  rangeMinutes?: number; // length of the opening range, a multiple of the bar size
  targetR?: number; // Infinity = hold to the close
  clock?: (ms: number) => { day: number; min: number };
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

export function findOrbTrades(c: OHLC[], options: OrbOptions = {}): OrbTrade[] {
  const { rangeMinutes = 5, targetR = 10 } = options;
  const clock = options.clock ?? newYorkClock();
  const k = c.map((b) => clock(b.openTime));
  const open = 9 * 60 + 30;
  const close = 16 * 60;
  const trades: OrbTrade[] = [];
  for (let i = 0; i < c.length; i++) {
    if (k[i].min !== open) continue;
    // The opening range: bars from 09:30 until rangeMinutes later, all on the same day.
    let j = i;
    let hi = c[i].high, lo = c[i].low;
    while (j + 1 < c.length && k[j + 1].day === k[i].day && k[j + 1].min < open + rangeMinutes) {
      j++;
      hi = Math.max(hi, c[j].high);
      lo = Math.min(lo, c[j].low);
    }
    const e = j + 1;
    if (e >= c.length || k[e].day !== k[i].day || k[e].min !== open + rangeMinutes) continue;
    const dirClose = c[j].close - c[i].open;
    if (dirClose === 0) continue;
    const long = dirClose > 0;
    const entry = c[e].open;
    const stop = long ? lo : hi;
    const risk = long ? entry - stop : stop - entry;
    if (!(risk > 0)) continue;
    const target = long ? entry + targetR * risk : entry - targetR * risk;
    let exitIdx = e, r = 0, exit: OrbTrade["exit"] = "close";
    for (let t = e; t < c.length && k[t].day === k[i].day && k[t].min < close; t++) {
      const b = c[t];
      exitIdx = t;
      if (long ? b.low <= stop : b.high >= stop) {
        const px = long ? Math.min(b.open, stop) : Math.max(b.open, stop);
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
    trades.push({ day: k[i].day, side: long ? "long" : "short", entryIdx: e, exitIdx, entry, stop, r, exit });
  }
  return trades;
}
