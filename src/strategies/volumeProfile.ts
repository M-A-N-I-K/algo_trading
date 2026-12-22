import type { OHLC } from "../indicators/utils";

// Session volume profile (SVP) fade: sell at the prior session's value area
// high (VAH), buy at its value area low (VAL).
//
// Profile: each bar's (tick) volume is spread evenly over the price bins its
// high–low range covers. The point of control (POC) is the fullest bin; the
// value area grows from the POC towards the fuller neighbour until it holds
// `valueArea` of the session's volume.

export interface Profile { poc: number; vah: number; val: number; low: number; high: number }

export function volumeProfile(bars: OHLC[], bins = 100, valueArea = 0.7): Profile | null {
  if (!bars.length) return null;
  const low = Math.min(...bars.map((b) => b.low));
  const high = Math.max(...bars.map((b) => b.high));
  if (!(high > low)) return null;
  const step = (high - low) / bins;
  const vol = new Array<number>(bins).fill(0);
  for (const b of bars) {
    const lo = Math.min(bins - 1, Math.floor((b.low - low) / step));
    const hi = Math.min(bins - 1, Math.floor((b.high - low) / step));
    const v = (b.volume || 1) / (hi - lo + 1);
    for (let i = lo; i <= hi; i++) vol[i] += v;
  }
  const total = vol.reduce((s, v) => s + v, 0);
  let poc = 0;
  for (let i = 1; i < bins; i++) if (vol[i] > vol[poc]) poc = i;
  let a = poc, z = poc, inside = vol[poc];
  while (inside < total * valueArea && (a > 0 || z < bins - 1)) {
    const down = a > 0 ? vol[a - 1] : -1;
    const up = z < bins - 1 ? vol[z + 1] : -1;
    if (up >= down) inside += vol[++z];
    else inside += vol[--a];
  }
  return { poc: low + (poc + 0.5) * step, vah: low + (z + 1) * step, val: low + a * step, low, high };
}

export type SvpEntry = "limit" | "rejection";
export type SvpTarget = number | "poc" | "opposite";

export interface SvpOptions {
  /** "limit": resting order at VAH/VAL. "rejection": a bar pokes through the level and closes back inside. */
  entry: SvpEntry;
  /** A multiple of risk, the prior POC, or the opposite value-area edge. */
  target: SvpTarget;
  /** Limit model: stop this fraction of the value-area width past the level. */
  stopFrac?: number;
  /** Only trade sessions that open inside the prior value area. */
  openInside?: boolean;
  /** UTC hours [from, to) in which a new trade may start. */
  hours?: [number, number];
  /** Swing: hold up to this many entry bars past the session's end instead of closing at it. */
  maxHoldBars?: number;
}

export interface SvpTrade { side: "LONG" | "SHORT"; entry: number; stop: number; target: number; r: number; entryTime: number; exitTime: number; day: string }

/**
 * `profileBars` (any fine timeframe) build each session's profile; `bars` (the
 * entry timeframe) trade the next session. `sessionOf` names a bar's session.
 * One trade per side per session; anything still open at the session's end
 * closes at its last bar, or with `maxHoldBars` after that many bars.
 * If a bar touches both stop and target, the stop wins.
 */
export function findSvpTrades(profileBars: OHLC[], bars: OHLC[], sessionOf: (t: number) => string, o: SvpOptions): SvpTrade[] {
  const group = (bs: OHLC[]) => {
    const m = new Map<string, OHLC[]>();
    for (const b of bs) { const k = sessionOf(b.openTime); (m.get(k) ?? m.set(k, []).get(k)!).push(b); }
    return m;
  };
  const prof = group(profileBars);
  // Each session as an index range into `bars`, so a swing trade can run on past it.
  const days = new Map<string, [number, number]>();
  bars.forEach((b, i) => { const k = sessionOf(b.openTime); const r = days.get(k); if (r) r[1] = i + 1; else days.set(k, [i, i + 1]); });
  // Session keys sort in time order (ISO dates); each session trades the last profiled one before it.
  const profKeys = [...prof.keys()].sort();
  const out: SvpTrade[] = [];
  let k = -1;
  for (const key of [...days.keys()].sort()) {
    while (k + 1 < profKeys.length && profKeys[k + 1] < key) k++;
    if (k < 0) continue;
    const p = volumeProfile(prof.get(profKeys[k])!);
    const [from, to] = days.get(key)!;
    if (!p || p.vah - p.val <= 0) continue;
    if (o.openInside && !(bars[from].open > p.val && bars[from].open < p.vah)) continue;
    const width = p.vah - p.val;
    for (const side of ["SHORT", "LONG"] as const) {
      const t = trade(bars, from, to, p, width, side, o);
      if (t) out.push({ ...t, day: key });
    }
  }
  return out.sort((a, b) => a.entryTime - b.entryTime);
}

function trade(bars: OHLC[], from: number, to: number, p: Profile, width: number, side: "LONG" | "SHORT", o: SvpOptions): Omit<SvpTrade, "day"> | null {
  const short = side === "SHORT";
  const level = short ? p.vah : p.val;
  const okHour = (t: number) => !o.hours || (new Date(t).getUTCHours() >= o.hours[0] && new Date(t).getUTCHours() < o.hours[1]);
  // Price must start on the value-area side of the level, so a session that opens above VAH doesn't fill at once.
  let armed = short ? bars[from].open < level : bars[from].open > level;
  for (let i = from; i < to; i++) {
    const b = bars[i];
    const through = short ? b.high >= level : b.low <= level;
    if (!armed) { armed = short ? b.close < level : b.close > level; continue; }
    if (!through || !okHour(b.openTime)) continue;
    let entry: number, stop: number, start: number;
    if (o.entry === "limit") {
      // The order rests at the level, so the bar must reach it from inside (a gap past it would fill earlier or worse).
      if (short ? b.open >= level : b.open <= level) continue;
      entry = level;
      stop = short ? level + width * (o.stopFrac ?? 0.25) : level - width * (o.stopFrac ?? 0.25);
      start = i; // the fill bar can stop out, but not reach the target
    } else {
      if (short ? b.close >= level : b.close <= level) continue;
      if (i + 1 >= to) return null;
      entry = b.close;
      stop = short ? b.high : b.low;
      start = i + 1;
    }
    const risk = Math.abs(entry - stop);
    if (!(risk > 0)) return null;
    const target = o.target === "poc" ? p.poc : o.target === "opposite" ? (short ? p.val : p.vah) : short ? entry - risk * o.target : entry + risk * o.target;
    if (short ? target >= entry : target <= entry) return null;
    const rOf = (px: number) => (short ? entry - px : px - entry) / risk;
    const end = o.maxHoldBars ? Math.min(bars.length, i + 1 + o.maxHoldBars) : to;
    if (start >= end) return null;
    for (let j = start; j < end; j++) {
      const c = bars[j];
      if (short ? c.high >= stop : c.low <= stop) return { side, entry, stop, target, r: -1, entryTime: b.openTime, exitTime: c.closeTime };
      if (j === i && o.entry === "limit") continue;
      if (short ? c.low <= target : c.high >= target) return { side, entry, stop, target, r: rOf(target), entryTime: b.openTime, exitTime: c.closeTime };
    }
    const last = bars[end - 1];
    return { side, entry, stop, target, r: rOf(last.close), entryTime: b.openTime, exitTime: last.closeTime };
  }
  return null;
}
