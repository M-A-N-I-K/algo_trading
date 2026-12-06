import type { OHLC } from "../indicators/utils";
import { atr as atrSeries } from "../indicators/atr";

// The three entry models taught on the Concepts page (src/components/ict),
// coded rule for rule so they can be backtested with resting limit orders.
//
//   A  Sweep → MSS → FVG: in a killzone, a sweep of the Asia range or the
//      previous day's high/low that closes back inside, a displacement close
//      through the last swing (MSS) leaving a fair value gap; limit at the
//      gap's midpoint, stop under the gap-making candle, half off at the leg's
//      high (TP1) with the stop to entry, the rest at the nearest untaken pool
//      beyond it (TP2, the draw). Needs TP2 ≥ 2R. Cancelled at the end of the
//      killzone or on a close through the gap.
//   B  OTE continuation: the 1h trend and a 15m displacement BOS agree; limit
//      at 70.5% of the leg, stop beyond the leg's start, target the leg's end.
//      Fills only in a killzone; cancelled on a close beyond 79%.
//   C  Breaker: swing high, a lower low that takes an older low, a close above
//      the swing high; limit at the middle of the last up-close candle at that
//      high, stop under it, target the high the break made (≥ 2R).
//
// Every rule is written for longs; shorts run the same code on price-flipped
// candles. Decisions at bar i use bars 0..i only (swings are confirmed `swingK`
// bars late, 1h bars count only once closed).

export type IctModel = "A" | "B" | "C";

export interface IctOrder {
  model: IctModel;
  side: "long" | "short";
  placedIdx: number; // the bar whose close places the order; it can fill from the next bar
  fillIdx: number;
  entry: number;
  stop: number;
  tp1: number | null; // half off here, stop to entry
  target: number;
}

export interface IctOptions {
  swingK?: number; // bars each side for a swing high/low
  displacementAtr?: number; // the breaking candle's body ≥ this × ATR(14); 0 = off
  stopBufferAtr?: number;
  minR?: number; // minimum reward to the final target, in R
  /** NY clock for a bar time: calendar day number and minutes after midnight. Injected by tests. */
  clock?: (ms: number) => { day: number; min: number };
  killzones?: [number, number][]; // NY minutes, start inclusive, end exclusive
  asia?: [number, number]; // NY minutes on the previous calendar day
  /** Trade only with the daily trend: close vs its 20-day average, or daily swing structure. Not part of the course rules. */
  dayTrend?: "off" | "sma20" | "structure";
}

export const ICT_DEFAULTS = {
  swingK: 2,
  displacementAtr: 1,
  stopBufferAtr: 0.1,
  minR: 2,
  killzones: [
    [2 * 60, 5 * 60], // London open
    [7 * 60, 10 * 60], // New York AM
  ] as [number, number][],
  asia: [20 * 60, 24 * 60] as [number, number],
  dayTrend: "off" as "off" | "sma20" | "structure",
};

const DAY_MS = 86_400_000;

/** New York calendar day and minute of day, with daylight saving (offset looked up once per UTC hour). */
export function newYorkClock(): (ms: number) => { day: number; min: number } {
  const fmt = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit" });
  const offsets = new Map<number, number>();
  return (ms) => {
    const hourKey = Math.floor(ms / 3_600_000);
    let off = offsets.get(hourKey);
    if (off === undefined) {
      const p = Object.fromEntries(fmt.formatToParts(new Date(hourKey * 3_600_000)).map((x) => [x.type, x.value]));
      off = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour) - hourKey * 3_600_000;
      offsets.set(hourKey, off);
    }
    const local = ms + off;
    return { day: Math.floor(local / DAY_MS), min: Math.floor((local % DAY_MS) / 60_000) };
  };
}

const flip = (c: OHLC[]): OHLC[] => c.map((b) => ({ ...b, open: -b.open, high: -b.low, low: -b.high, close: -b.close }));

function swingHighs(c: OHLC[], k: number): boolean[] {
  const out = new Array(c.length).fill(false);
  for (let i = k; i < c.length - k; i++) {
    let ok = true;
    for (let j = i - k; j <= i + k && ok; j++) if (j !== i && c[j].high >= c[i].high) ok = false;
    out[i] = ok;
  }
  return out;
}
function swingLows(c: OHLC[], k: number): boolean[] {
  return swingHighs(flip(c), k);
}

/**
 * Where a resting buy limit fills and how it ends, in R. Bars from `from`.
 * The fill bar counts only adverse moves (a stop there is a loss); whether it
 * reached a target after the fill is unknown, so targets count from the next
 * bar. Stop before target on any bar that touches both. Gaps fill at the open.
 */
export function settleLong(c: OHLC[], fillIdx: number, entry: number, stop: number, tp1: number | null, target: number) {
  const risk = entry - stop;
  let stopNow = stop;
  let open = 1; // share of the position still open
  let r = 0;
  if (c[fillIdx].low <= stop) return { r: -1, exitIdx: fillIdx };
  for (let i = fillIdx + 1; i < c.length; i++) {
    const b = c[i];
    if (b.low <= stopNow) {
      r += (open * (Math.min(b.open, stopNow) - entry)) / risk;
      return { r, exitIdx: i };
    }
    if (tp1 !== null && open === 1 && b.high >= tp1) {
      r += (0.5 * (Math.max(b.open, tp1) - entry)) / risk;
      open = 0.5;
      stopNow = entry;
    }
    if (b.high >= target) {
      r += (open * (Math.max(b.open, target) - entry)) / risk;
      return { r, exitIdx: i };
    }
  }
  const last = c[c.length - 1];
  return { r: r + (open * (last.close - entry)) / risk, exitIdx: c.length - 1 };
}

interface Ctx {
  c: OHLC[];
  day: number[]; // 1 when the daily trend allows this side (always 1 with dayTrend off)
  atr: number[];
  sh: boolean[];
  sl: boolean[];
  o: Required<Omit<IctOptions, "clock">> & { clock: (ms: number) => { day: number; min: number } };
}

const inKillzone = (ctx: Ctx, i: number) => {
  const m = ctx.o.clock(ctx.c[i].openTime).min;
  return ctx.o.killzones.findIndex(([a, b]) => m >= a && m < b);
};

/** The latest swing high confirmed by bar i (formed at or before i − k). */
function lastSwingHigh(ctx: Ctx, i: number, before = Infinity): number | null {
  for (let j = Math.min(i - ctx.o.swingK, before - 1); j >= 0; j--) if (ctx.sh[j]) return j;
  return null;
}
function lastSwingLow(ctx: Ctx, i: number, before = Infinity): number | null {
  for (let j = Math.min(i - ctx.o.swingK, before - 1); j >= 0; j--) if (ctx.sl[j]) return j;
  return null;
}

type RawOrder = Omit<IctOrder, "side" | "model">;

// ---------- Model A ----------

function scanA(ctx: Ctx): RawOrder[] {
  const { c, atr, o } = ctx;
  const out: RawOrder[] = [];
  const clock = c.map((b) => o.clock(b.openTime));
  // Per NY day: the previous day's high/low and the Asia range (previous day, asia window).
  const dayHigh = new Map<number, number>();
  const dayLow = new Map<number, number>();
  const asiaHigh = new Map<number, number>();
  const asiaLow = new Map<number, number>();
  const firstIdx = new Map<number, number>();
  clock.forEach((k, i) => {
    dayHigh.set(k.day, Math.max(dayHigh.get(k.day) ?? -Infinity, c[i].high));
    dayLow.set(k.day, Math.min(dayLow.get(k.day) ?? Infinity, c[i].low));
    if (!firstIdx.has(k.day)) firstIdx.set(k.day, i);
    if (k.min >= o.asia[0] && k.min < o.asia[1]) {
      asiaHigh.set(k.day + 1, Math.max(asiaHigh.get(k.day + 1) ?? -Infinity, c[i].high));
      asiaLow.set(k.day + 1, Math.min(asiaLow.get(k.day + 1) ?? Infinity, c[i].low));
    }
  });
  // The previous day's levels are known only once that day is over.
  const prevDay = (d: number) => {
    for (let p = d - 1; p > d - 5; p--) if (dayHigh.has(p)) return p;
    return null;
  };

  const done = new Set<string>(); // one trade per killzone per day
  for (let s = 1; s < c.length; s++) {
    const kz = inKillzone(ctx, s);
    if (kz < 0) continue;
    const day = clock[s].day;
    if (done.has(`${day}:${kz}`) || ctx.day[s] !== 1) continue;
    const pd = prevDay(day);
    // Lows of today before s (the pool must still be untaken when swept).
    const start = firstIdx.get(day)!;
    let todayLow = Infinity;
    for (let j = start; j < s; j++) todayLow = Math.min(todayLow, c[j].low);
    const pools = [asiaLow.get(day), pd !== null ? dayLow.get(pd) : undefined].filter((p): p is number => p !== undefined && p < todayLow);
    // Asia low formed partly today (after midnight is excluded by the window), so "untaken today" is the check.
    const swept = pools.filter((p) => c[s].low < p && c[s].close > p);
    if (swept.length === 0) continue;

    const lh = lastSwingHigh(ctx, s);
    if (lh === null || c[lh].high <= c[s].close) continue;
    const level = c[lh].high;
    let sweepLow = c[s].low;
    // MSS within 8 bars, still in the same killzone.
    let m = -1;
    for (let j = s + 1; j <= Math.min(s + 8, c.length - 1) && inKillzone(ctx, j) === kz && clock[j].day === day; j++) {
      sweepLow = Math.min(sweepLow, c[j].low);
      if (c[j].close > level) {
        m = j;
        break;
      }
    }
    if (m < 0) continue;
    if (o.displacementAtr > 0 && !(c[m].close - c[m].open >= o.displacementAtr * atr[m])) continue;
    // The latest bullish FVG whose middle candle lies in the leg (s+1..m) and is up-close.
    let gap: { bottom: number; top: number; mid: number; third: number } | null = null;
    for (let mid = m; mid >= s + 1; mid--) {
      if (mid + 1 >= c.length) continue;
      const c1 = c[mid - 1], c2 = c[mid], c3 = c[mid + 1];
      if (c2.close > c2.open && c1.high < c3.low) {
        gap = { bottom: c1.high, top: c3.low, mid, third: mid + 1 };
        break;
      }
    }
    if (!gap) continue;
    const entry = (gap.bottom + gap.top) / 2;
    const stop = c[gap.mid].low - o.stopBufferAtr * (atr[gap.mid] || 0);
    if (entry <= stop) continue;

    // The order rests from the bar after the gap's third candle until the killzone ends.
    for (let i = gap.third + 1; i < c.length && inKillzone(ctx, i) === kz && clock[i].day === day; i++) {
      if (c[i].low <= entry) {
        if (c[i].open <= stop) break;
        // TP1: the leg's high so far. TP2: the nearest untaken pool above it.
        let legHigh = -Infinity;
        for (let j = s; j < i; j++) legHigh = Math.max(legHigh, c[j].high);
        let highSince = -Infinity;
        for (let j = start; j < i; j++) highSince = Math.max(highSince, c[j].high);
        const draws = [asiaHigh.get(day), pd !== null ? dayHigh.get(pd) : undefined].filter(
          (p): p is number => p !== undefined && p > legHigh && p > highSince,
        );
        if (draws.length === 0) break;
        const target = Math.min(...draws);
        const fill = Math.min(c[i].open, entry);
        if ((target - fill) / (fill - stop) < o.minR) break;
        out.push({ placedIdx: gap.third, fillIdx: i, entry: fill, stop, tp1: legHigh > fill ? legHigh : null, target });
        done.add(`${day}:${kz}`);
        break;
      }
      if (c[i].close < gap.bottom) break;
    }
  }
  return out;
}

// ---------- 1h trend (Models B and C) ----------

/** For each LTF bar, the 1h structure trend from 1h bars closed before it: 1 up, -1 down, 0 unknown. */
export function htfTrend(ltf: OHLC[], htf: OHLC[], k = 3): number[] {
  const sh = swingHighs(htf, k);
  const sl = swingLows(htf, k);
  const trendAt: number[] = []; // after 1h bar h closes
  let lastHigh: number | null = null;
  let lastLow: number | null = null;
  let trend = 0;
  for (let h = 0; h < htf.length; h++) {
    const conf = h - k;
    if (conf >= 0 && sh[conf]) lastHigh = htf[conf].high;
    if (conf >= 0 && sl[conf]) lastLow = htf[conf].low;
    if (lastHigh !== null && htf[h].close > lastHigh) trend = 1;
    if (lastLow !== null && htf[h].close < lastLow) trend = -1;
    trendAt.push(trend);
  }
  const out: number[] = [];
  let h = -1;
  for (const b of ltf) {
    while (h + 1 < htf.length && htf[h + 1].closeTime < b.openTime) h++;
    out.push(h >= 0 ? trendAt[h] : 0);
  }
  return out;
}

/** For each LTF bar, the daily trend from days closed before it: close above its 20-day average (1) or below (-1). */
export function dailySmaTrend(ltf: OHLC[], daily: OHLC[], period = 20): number[] {
  const at: number[] = daily.map((d, i) => {
    if (i + 1 < period) return 0;
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += daily[j].close;
    return d.close > sum / period ? 1 : -1;
  });
  const out: number[] = [];
  let h = -1;
  for (const b of ltf) {
    while (h + 1 < daily.length && daily[h + 1].closeTime < b.openTime) h++;
    out.push(h >= 0 ? at[h] : 0);
  }
  return out;
}

// ---------- Model B ----------

function scanB(ctx: Ctx, trend: number[]): RawOrder[] {
  const { c, atr, o } = ctx;
  const out: RawOrder[] = [];
  let busyUntil = -1;
  for (let b = 1; b < c.length; b++) {
    if (b <= busyUntil || trend[b] !== 1 || ctx.day[b] !== 1) continue;
    const h = lastSwingHigh(ctx, b);
    if (h === null) continue;
    // A bullish BOS: first close above the swing high, made by a displacement candle.
    if (!(c[b].close > c[h].high && c[b - 1].close <= c[h].high)) continue;
    if (o.displacementAtr > 0 && !(c[b].close - c[b].open >= o.displacementAtr * atr[b])) continue;
    let legLow = Infinity;
    for (let j = h; j <= b; j++) legLow = Math.min(legLow, c[j].low);
    let legHigh = c[b].high;
    const stop = legLow - o.stopBufferAtr * (atr[b] || 0);
    for (let i = b + 1; i < Math.min(c.length, b + 96); i++) {
      if (trend[i] !== 1) break;
      const range = legHigh - legLow;
      const entry = legHigh - 0.705 * range;
      const invalid = legHigh - 0.79 * range;
      if (c[i].low <= entry) {
        if (inKillzone(ctx, i) < 0 || c[i].open <= stop) break; // reached outside a killzone: missed
        const fill = Math.min(c[i].open, entry);
        if ((legHigh - fill) / (fill - stop) < o.minR) break;
        out.push({ placedIdx: i - 1, fillIdx: i, entry: fill, stop, tp1: null, target: legHigh });
        busyUntil = i;
        break;
      }
      if (c[i].close < invalid) break;
      legHigh = Math.max(legHigh, c[i].high);
    }
  }
  return out;
}

// ---------- Model C ----------

function scanC(ctx: Ctx, trend: number[]): RawOrder[] {
  const { c, atr, o } = ctx;
  const out: RawOrder[] = [];
  let busyUntil = -1;
  for (let b = 1; b < c.length; b++) {
    if (b <= busyUntil || trend[b] !== 1 || ctx.day[b] !== 1) continue;
    const h = lastSwingHigh(ctx, b);
    if (h === null || b - h > 30) continue;
    if (!(c[b].close > c[h].high && c[b - 1].close <= c[h].high)) continue;
    // Between the swing high and the break, a low under the swing low that came before the high.
    const l0 = lastSwingLow(ctx, b, h);
    if (l0 === null) continue;
    let lowAfter = Infinity;
    for (let j = h + 1; j < b; j++) lowAfter = Math.min(lowAfter, c[j].low);
    if (!(lowAfter < c[l0].low)) continue;
    // The breaker: the last up-close candle at the swing high (the high's bar or up to 2 before).
    let z = -1;
    for (let j = h; j >= Math.max(0, h - 2); j--) if (c[j].close > c[j].open) { z = j; break; }
    if (z < 0) continue;
    const bottom = c[z].low, top = c[z].high;
    const entry = (bottom + top) / 2;
    const stop = bottom - o.stopBufferAtr * (atr[b] || 0);
    if (entry >= c[b].close || entry <= stop) continue;
    let target = c[b].high;
    for (let i = b + 1; i < Math.min(c.length, b + 48); i++) {
      if (c[i].low <= entry) {
        if (c[i].open <= stop) break;
        const fill = Math.min(c[i].open, entry);
        if ((target - fill) / (fill - stop) < o.minR) break;
        out.push({ placedIdx: i - 1, fillIdx: i, entry: fill, stop, tp1: null, target });
        busyUntil = i;
        break;
      }
      if (c[i].close < bottom) break;
      target = Math.max(target, c[i].high);
    }
  }
  return out;
}

/** Every order the model places on these candles, longs and shorts, with fills. */
export function findIctOrders(model: IctModel, ltf: OHLC[], htf: OHLC[], options: IctOptions = {}, daily: OHLC[] = []): IctOrder[] {
  const o = { ...ICT_DEFAULTS, ...options, clock: options.clock ?? newYorkClock() };
  const run = (c: OHLC[], h: OHLC[], side: "long" | "short", d: OHLC[]): IctOrder[] => {
    const day =
      o.dayTrend === "sma20" ? dailySmaTrend(c, d) : o.dayTrend === "structure" ? htfTrend(c, d, 2) : new Array(c.length).fill(1);
    const ctx: Ctx = { c, day, atr: atrSeries(c, 14), sh: swingHighs(c, o.swingK), sl: swingLows(c, o.swingK), o };
    const raw = model === "A" ? scanA(ctx) : model === "B" ? scanB(ctx, htfTrend(c, h)) : scanC(ctx, htfTrend(c, h));
    const s = side === "long" ? 1 : -1;
    return raw.map((x) => ({
      ...x,
      model,
      side,
      entry: s * x.entry,
      stop: s * x.stop,
      tp1: x.tp1 === null ? null : s * x.tp1,
      target: s * x.target,
    }));
  };
  return [...run(ltf, htf, "long", daily), ...run(flip(ltf), flip(htf), "short", flip(daily))].sort((a, b) => a.fillIdx - b.fillIdx);
}

export interface IctTrade extends IctOrder {
  exitIdx: number;
  r: number; // before costs
}

export interface SettleOptions {
  /** Stop trading for the New York day after this many losing trades (closed that day). */
  maxLossesPerDay?: number;
  /** Whether a trade counts as a loss; defaults to r < 0 before costs. Pass one that subtracts costs. */
  isLoss?: (t: IctTrade) => boolean;
  clock?: (ms: number) => { day: number; min: number };
}

/** Settles orders one position at a time (an order filling while another trade is open is skipped). */
export function settleOrders(c: OHLC[], orders: IctOrder[], options: SettleOptions = {}): IctTrade[] {
  const flipped = flip(c);
  const trades: IctTrade[] = [];
  const { maxLossesPerDay = Infinity, isLoss = (t: IctTrade) => t.r < 0 } = options;
  const clock = options.clock ?? newYorkClock();
  const day = (i: number) => clock(c[i].openTime).day;
  const losses = new Map<number, number>();
  let freeFrom = 0;
  for (const x of orders) {
    if (x.fillIdx < freeFrom) continue;
    if ((losses.get(day(x.fillIdx)) ?? 0) >= maxLossesPerDay) continue;
    const s = x.side === "long" ? 1 : -1;
    const series = x.side === "long" ? c : flipped;
    const res = settleLong(series, x.fillIdx, s * x.entry, s * x.stop, x.tp1 === null ? null : s * x.tp1, s * x.target);
    const t = { ...x, exitIdx: res.exitIdx, r: res.r };
    trades.push(t);
    if (isLoss(t)) losses.set(day(t.exitIdx), (losses.get(day(t.exitIdx)) ?? 0) + 1);
    freeFrom = res.exitIdx + 1;
  }
  return trades;
}
