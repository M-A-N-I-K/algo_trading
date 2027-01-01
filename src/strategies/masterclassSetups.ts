import type { OHLC } from "../indicators/utils";
import { atr as atrSeries } from "../indicators/atr";
import { htfTrend } from "./ictModels";

// The setups of the "Forex & Gold Masterclass" PDF (Booming Bulls Academy),
// coded so they can be backtested. Where the PDF gives no number ("strong
// move", "power candle", "tested 2-3 times") the number chosen is in DEFAULTS.
//
// Long rules only; shorts run the same code on price-flipped candles. A signal
// at bar i uses bars 0..i and is entered at the market once bar i has closed.

export interface Signal { idx: number; side: "long" | "short"; stop: number }

export const DEFAULTS = {
  swingK: 3, // bars each side of a swing high/low
  strongAtr: 1, // "strong move" / "power candle": body ≥ this × ATR(14)
  bufferAtr: 0.1, // stop this far beyond the block, level or sweep
  maxBlockAtr: 2, // "order block too wide": skip
  levelTolAtr: 0.5, // touches this close together are one level
  lookback: 100, // bars a level, pattern or block stays valid
  retestBars: 30, // the retest must come this soon after the breakout
};

const flip = (c: OHLC[]): OHLC[] => c.map((b) => ({ ...b, open: -b.open, high: -b.low, low: -b.high, close: -b.close }));
const both = (c: OHLC[], scan: (c: OHLC[], side: "long" | "short") => { idx: number; stop: number }[]): Signal[] => [
  ...scan(c, "long").map((s) => ({ ...s, side: "long" as const })),
  ...scan(flip(c), "short").map((s) => ({ idx: s.idx, stop: -s.stop, side: "short" as const })),
].sort((a, b) => a.idx - b.idx);

/** Indexes of swing highs: strictly above the k bars either side. Known only k bars later. */
function swingHighs(c: OHLC[], k: number): number[] {
  const out: number[] = [];
  for (let i = k; i < c.length - k; i++) {
    let ok = true;
    for (let j = i - k; j <= i + k && ok; j++) if (j !== i && c[j].high >= c[i].high) ok = false;
    if (ok) out.push(i);
  }
  return out;
}

/** "Rejection or engulfing candle": an up close that engulfs the last down body, or whose lower wick is at least its body. */
export function bullishReaction(c: OHLC[], i: number): boolean {
  const b = c[i], p = c[i - 1];
  if (!p || b.close <= b.open) return false;
  const engulfs = p.close < p.open && b.close >= p.open && b.open <= p.close;
  return engulfs || b.open - b.low >= b.close - b.open;
}

/** Keep signals that agree with the bigger timeframe's structure. */
export function withTrend(signals: Signal[], c: OHLC[], htf: OHLC[]): Signal[] {
  const t = htfTrend(c, htf);
  return signals.filter((s) => t[s.idx] === (s.side === "long" ? 1 : -1));
}

/** Setup 1. A down candle followed by a strong up candle that leaves a fair value gap is the block; buy the reaction on the first return. */
export function orderBlock(c: OHLC[], d = DEFAULTS): Signal[] {
  return both(c, (c) => {
    const atr = atrSeries(c, 14);
    const out: { idx: number; stop: number }[] = [];
    for (let i = 15; i + 2 < c.length; i++) {
      const block = c[i], move = c[i + 1];
      if (block.close >= block.open || block.high >= c[i + 2].low) continue;
      if (!(move.close - move.open >= d.strongAtr * atr[i + 1])) continue;
      if (block.high - block.low > d.maxBlockAtr * atr[i + 1]) continue;
      for (let j = i + 3; j < Math.min(c.length, i + d.lookback); j++) {
        if (c[j].close < block.low) break;
        if (c[j].low > block.high) continue;
        // In the block: wait up to 5 bars for a reaction candle closing back above it.
        for (let m = j; m < Math.min(c.length, j + 5); m++) {
          if (c[m].close < block.low) break;
          if (bullishReaction(c, m) && c[m].close > block.high) {
            out.push({ idx: m, stop: Math.min(block.low, c[m].low) - d.bufferAtr * atr[m] });
            break;
          }
        }
        break;
      }
    }
    return out;
  });
}

/** Setup 2. Two or more swing highs at one level, a power candle closing above, then a reaction on the retest. */
export function breakoutRetest(c: OHLC[], d = DEFAULTS): Signal[] {
  return both(c, (c) => {
    const atr = atrSeries(c, 14);
    const highs = swingHighs(c, d.swingK);
    const out: { idx: number; stop: number }[] = [];
    let n = 0;
    for (let b = 15; b < c.length; b++) {
      while (n < highs.length && highs[n] + d.swingK < b) n++;
      if (!(c[b].close - c[b].open >= d.strongAtr * atr[b])) continue;
      // The highest level this candle closes through.
      let level = -Infinity, bottom = 0;
      for (let x = n - 1; x >= 0 && highs[x] >= b - d.lookback; x--) {
        const top = c[highs[x]].high;
        if (!(c[b].close > top && c[b - 1].close <= top) || top <= level) continue;
        const touches = [top];
        for (let y = n - 1; y >= 0 && highs[y] >= b - d.lookback; y--)
          if (y !== x && c[highs[y]].high <= top && top - c[highs[y]].high <= d.levelTolAtr * atr[b]) touches.push(c[highs[y]].high);
        if (touches.length < 2) continue;
        let held = true; // no earlier close above it since its first touch
        for (let j = highs[x] + 1; j < b && held; j++) if (c[j].close > top) held = false;
        if (held) { level = top; bottom = Math.min(...touches); }
      }
      if (level === -Infinity) continue;
      for (let j = b + 1; j < Math.min(c.length, b + 1 + d.retestBars); j++) {
        if (c[j].close < bottom) break;
        if (c[j].low <= level && c[j].close > level && bullishReaction(c, j)) {
          out.push({ idx: j, stop: Math.min(bottom, c[j].low) - d.bufferAtr * atr[j] });
          break;
        }
      }
    }
    return out;
  });
}

export interface AsiaOptions {
  /** Each bar's session: the day it belongs to and whether it builds the Asia range or may trade. */
  phase: (t: number) => { day: number; asia: boolean; trade: boolean };
}

/** Setup 3. London trades through one side of the Asia range and a bar closes back inside. One trade a day. */
export function asiaSweep(c: OHLC[], o: AsiaOptions, d = DEFAULTS): Signal[] {
  const all = both(c, (c) => {
    const atr = atrSeries(c, 14);
    const out: { idx: number; stop: number }[] = [];
    let day = -1, low = Infinity, sweep = Infinity, done = false;
    for (let i = 0; i < c.length; i++) {
      const p = o.phase(c[i].openTime);
      if (p.day !== day) { day = p.day; low = Infinity; sweep = Infinity; done = false; }
      if (p.asia) { low = Math.min(low, c[i].low); continue; }
      if (low === Infinity || done) continue;
      if (c[i].low < low) sweep = Math.min(sweep, c[i].low);
      if (sweep < Infinity && c[i].close > low) {
        // Back inside: trade it if the window is open, otherwise the sweep is used up.
        if (p.trade && Number.isFinite(atr[i])) { out.push({ idx: i, stop: sweep - d.bufferAtr * atr[i] }); done = true; }
        else sweep = Infinity;
      }
    }
    return out;
  });
  const seen = new Set<number>();
  return all.filter((s) => { const k = o.phase(c[s.idx].openTime).day; return !seen.has(k) && !!seen.add(k); });
}

/** Wilder's ADX. */
export function adx(c: OHLC[], n = 14): number[] {
  const out = new Array<number>(c.length).fill(NaN);
  let tr = 0, up = 0, dn = 0, a = 0, k = 0;
  for (let i = 1; i < c.length; i++) {
    const u = c[i].high - c[i - 1].high, w = c[i - 1].low - c[i].low;
    const t = Math.max(c[i].high - c[i].low, Math.abs(c[i].high - c[i - 1].close), Math.abs(c[i].low - c[i - 1].close));
    const keep = i <= n ? 1 : 1 - 1 / n;
    tr = tr * keep + t; up = up * keep + (u > w && u > 0 ? u : 0); dn = dn * keep + (w > u && w > 0 ? w : 0);
    if (i < n) continue;
    const dx = up + dn > 0 ? (100 * Math.abs(up - dn)) / (up + dn) : 0;
    k++;
    a = k <= n ? a + dx / n : (a * (n - 1) + dx) / n;
    if (k >= n) out[i] = a;
  }
  return out;
}

export interface NyTrapOptions {
  /** UTC minutes of the "New York" box. The PDF's charts show 13:00–22:30 UTC; its text says IST (07:30–17:00 UTC). */
  session: [number, number];
  adx?: [number, number] | null;
  maxCandlePct?: number;
  skipMonday?: boolean;
  /** Stop beyond the last swing (falling back as the PDF says), or always beyond the last two candles. */
  stop?: "swing" | "last2";
}

const DAY = 86_400_000;
const IST = 330; // minutes ahead of UTC
export const TRAP_WINDOWS: [number, number][] = [[12 * 60 + 30, 16 * 60 + 30], [18 * 60 + 30, 24 * 60]]; // IST: London, New York

/** Setup 4. Gold, 3m: price beyond the last finished New York session's low (high) closes back across it. One entry per window. */
export function nyTrap(c: OHLC[], o: NyTrapOptions): Signal[] {
  const [lo, hi] = o.adx === null ? [-Infinity, Infinity] : (o.adx ?? [19, 45]);
  const maxPct = (o.maxCandlePct ?? 0.18) / 100;
  const strength = adx(c);
  const all = both(c, (c) => {
    const out: { idx: number; stop: number }[] = [];
    let level = Infinity, cur = Infinity, curDay = -1;
    for (let i = 2; i < c.length; i++) {
      const t = c[i].openTime, min = Math.floor((t % DAY) / 60_000), day = Math.floor(t / DAY);
      const inBox = min >= o.session[0] && min < o.session[1];
      if (curDay >= 0 && (!inBox || day !== curDay)) { level = cur; cur = Infinity; curDay = -1; }
      if (inBox) { curDay = day; cur = Math.min(cur, c[i].low); }
      const ist = t + IST * 60_000, istMin = Math.floor((ist % DAY) / 60_000);
      const b = c[i], p = c[i - 1];
      if (level === Infinity || !TRAP_WINDOWS.some(([a, z]) => istMin >= a && istMin < z)) continue;
      if ((o.skipMonday ?? true) && new Date(ist).getUTCDay() === 1) continue;
      if (!(b.close > level && b.close > b.open && (p.close <= level || b.low < level))) continue;
      const size = Math.abs(b.close) * maxPct;
      if (!(strength[i] >= lo && strength[i] <= hi) || b.high - b.low > size) continue;
      const pad = Math.abs(b.close) * 0.0001;
      let stop = Math.min(b.low, p.low);
      let swing = false;
      if (o.stop !== "last2")
        for (let j = i - 1; j >= Math.max(1, i - 10) && !swing; j--)
          if (c[j].low < c[j - 1].low && c[j].low <= c[j + 1].low && c[j].low < level) { stop = Math.min(c[j].low, b.low); swing = true; }
      if (!swing && b.close - stop > 1.5 * size) stop = b.low;
      out.push({ idx: i, stop: stop - pad });
    }
    return out;
  });
  const seen = new Set<string>();
  return all.filter((s) => {
    const ist = c[s.idx].openTime + IST * 60_000;
    const k = `${Math.floor(ist / DAY)}:${(ist % DAY) / 60_000 >= TRAP_WINDOWS[1][0]}`;
    return !seen.has(k) && !!seen.add(k);
  });
}

/** Chart patterns: double bottom, or inverse head & shoulders. Buy the close through the neckline, stop under the lowest low. */
export function reversalPattern(c: OHLC[], kind: "double" | "hs", d = DEFAULTS): Signal[] {
  // Written on bottoms, so swing lows are the swing highs of the flipped series.
  return both(c, (c) => {
    const atr = atrSeries(c, 14);
    const lows = swingHighs(flip(c), d.swingK);
    const out: { idx: number; stop: number }[] = [];
    const need = kind === "double" ? 2 : 3;
    for (let x = need - 1; x < lows.length; x++) {
      const p = lows.slice(x - need + 1, x + 1);
      const from = p[0], last = p[need - 1], tol = d.levelTolAtr * atr[last];
      if (!(tol > 0) || last - from > d.lookback || last - from < 2 * d.swingK) continue;
      const l = p.map((i) => c[i].low);
      if (kind === "double" ? Math.abs(l[0] - l[1]) > tol : !(l[1] < l[0] - tol && l[1] < l[2] - tol)) continue;
      let neck = -Infinity;
      for (let j = from; j <= last; j++) neck = Math.max(neck, c[j].high);
      const floor = Math.min(...l);
      for (let j = last + d.swingK; j < Math.min(c.length, last + d.retestBars); j++) {
        if (c[j].low < floor) break;
        if (c[j].close > neck) {
          if (c[j - 1].close <= neck) out.push({ idx: j, stop: floor - d.bufferAtr * atr[j] });
          break;
        }
      }
    }
    return out;
  });
}

export interface SettledTrade { side: "long" | "short"; entryTime: number; exitTime: number; entry: number; stop: number; r: number; exit: "target" | "stop" | "be" | "time" }

/**
 * Enter at the first 1m open after the signal bar closes; walk 1m bars to the
 * stop, the target, or `exitBy`. A minute touching both counts as the stop.
 * `beAt`: move the stop to entry once this share of the target is reached.
 * One position at a time.
 */
export function settle(c: OHLC[], m1: OHLC[], signals: Signal[], o: { targetR: number; beAt?: number; exitBy: (entryTime: number) => number }): SettledTrade[] {
  const out: SettledTrade[] = [];
  let k = 0, free = -Infinity;
  for (const s of signals) {
    const at = c[s.idx].closeTime + 1;
    if (at < free) continue;
    while (k < m1.length && m1[k].openTime < at) k++;
    // No bar within 5 minutes: the market is closed.
    if (k >= m1.length || m1[k].openTime - at > 300_000) continue;
    const sg = s.side === "long" ? 1 : -1;
    const entry = m1[k].open, risk = sg * (entry - s.stop);
    if (!(risk > 0)) continue;
    const end = o.exitBy(m1[k].openTime);
    let stopR = -1, r = NaN, exit: SettledTrade["exit"] = "time", j = k;
    for (; j < m1.length && m1[j].openTime < end; j++) {
      const b = m1[j];
      const toR = (px: number) => (sg * (px - entry)) / risk;
      const worst = toR(sg === 1 ? b.low : b.high), best = toR(sg === 1 ? b.high : b.low);
      if (worst <= stopR) { r = Math.min(stopR, toR(b.open)); exit = stopR === 0 ? "be" : "stop"; break; }
      if (best >= o.targetR) { r = o.targetR; exit = "target"; break; }
      if (o.beAt && best >= o.beAt * o.targetR) stopR = 0;
    }
    if (Number.isNaN(r)) { j = Math.min(Math.max(j - 1, k), m1.length - 1); r = (sg * (m1[j].close - entry)) / risk; }
    free = m1[j].closeTime + 1;
    out.push({ side: s.side, entryTime: m1[k].openTime, exitTime: free, entry, stop: s.stop, r, exit });
  }
  return out;
}
