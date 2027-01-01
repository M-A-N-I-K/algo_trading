import { describe, expect, it } from "vitest";
import type { OHLC } from "../../indicators/utils";
import { adx, asiaSweep, breakoutRetest, nyTrap, orderBlock, reversalPattern, settle } from "../masterclassSetups";

const MIN = 60_000;
const bar = (t: number, ms: number, open: number, high: number, low: number, close: number): OHLC => ({ openTime: t, closeTime: t + ms - 1, open, high, low, close, volume: 1 });
const flip = (c: OHLC[]) => c.map((b) => ({ ...b, open: 200 - b.open, high: 200 - b.low, low: 200 - b.high, close: 200 - b.close }));
const H = 60 * MIN;
/** 20 quiet bars around 100 (ATR 1), then the given [open, high, low, close] bars. */
const series = (rows: number[][]) => [...Array.from({ length: 20 }, () => [100, 100.5, 99.5, 100]), ...rows].map(([o, h, l, c], i) => bar(i * H, H, o, h, l, c));

describe("orderBlock", () => {
  const c = series([[100, 100.2, 99.4, 99.6], [99.6, 103, 99.5, 102.8], [102.8, 104, 102.5, 103.8], [103.8, 104, 102, 102.2], [102.2, 102.3, 99.6, 101], [100.6, 101.4, 99.9, 101.2]]);
  it("buys the first reaction candle that closes back above the block", () => {
    const [s] = orderBlock(c).filter((x) => x.side === "long");
    expect(s.idx).toBe(25);
    expect(s.stop).toBeLessThan(99.4);
  });
  it("mirrors for shorts", () => {
    const [s] = orderBlock(flip(c)).filter((x) => x.side === "short");
    expect(s.idx).toBe(25);
    expect(s.stop).toBeGreaterThan(100.6);
  });
});

describe("breakoutRetest", () => {
  it("waits for the retest of a level touched twice", () => {
    const top = [100, 102, 99.8, 100.2], mid = [100, 100.5, 99.5, 100];
    const c = series([top, mid, mid, mid, mid, top, mid, mid, mid, mid, [100, 104, 99.9, 103.8], [103.8, 104, 103, 103.2], [103.2, 103.6, 101.9, 103.4]]);
    const s = breakoutRetest(c).filter((x) => x.side === "long");
    expect(s.map((x) => x.idx)).toEqual([32]); // not bar 30, the breakout
    expect(s[0].stop).toBeLessThan(101.9);
  });
});

describe("reversalPattern", () => {
  it("buys a double bottom on the close through the neckline", () => {
    const low = [99.9, 100, 97, 99.8], mid = [100, 100.5, 99.5, 100];
    const c = series([low, mid, mid, mid, mid, mid, low, mid, mid, mid, mid, [100, 102, 99.9, 101.8]]);
    const s = reversalPattern(c, "double").filter((x) => x.side === "long");
    expect(s.map((x) => x.idx)).toEqual([31]);
    expect(s[0].stop).toBeLessThan(97);
  });
});

describe("asiaSweep", () => {
  it("buys once when London sweeps the Asia low and closes back inside", () => {
    const c = series([[100, 100.2, 99, 99.2], [99.2, 100, 99.1, 99.8], [99.8, 100, 98.8, 99.9]]);
    const s = asiaSweep(c, { phase: (t) => ({ day: 0, asia: t < 20 * H, trade: t >= 20 * H }) });
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ idx: 21, side: "long" });
    expect(s[0].stop).toBeLessThan(99);
  });
});

describe("nyTrap", () => {
  // 3m bars. Tuesday's 13:00–22:30 UTC low is 99.9; Wednesday 07:30 UTC (13:00 IST) trades under it and closes back above.
  const start = Date.UTC(2026, 0, 6, 13), S = 3 * MIN;
  const signalAt = Date.UTC(2026, 0, 7, 7, 30);
  const c: OHLC[] = [];
  for (let t = start; t < signalAt - S; t += S) c.push(bar(t, S, 100, 100.02, 99.9, 100));
  c.push(bar(signalAt - S, S, 100, 100, 99.8, 99.85), bar(signalAt, S, 99.85, 99.97, 99.84, 99.95), bar(signalAt + S, S, 99.95, 100, 99.94, 99.96));
  const box: [number, number] = [780, 1350];
  it("buys the trap of the previous session's low", () => {
    const s = nyTrap(c, { session: box, adx: null });
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ idx: c.length - 2, side: "long" });
    expect(s[0].stop).toBeLessThan(99.8);
  });
  it("skips big candles and Mondays", () => {
    expect(nyTrap(c, { session: box, adx: null, maxCandlePct: 0.05 })).toHaveLength(0);
    const monday = c.map((b) => ({ ...b, openTime: b.openTime - 2 * 86_400_000 }));
    expect(nyTrap(monday, { session: box, adx: null })).toHaveLength(0);
    expect(nyTrap(monday, { session: box, adx: null, skipMonday: false })).toHaveLength(1);
  });
});

describe("adx", () => {
  it("is high in a one-way move", () => {
    const c = Array.from({ length: 60 }, (_, i) => bar(i * H, H, 100 + i, 101 + i, 99.9 + i, 100.9 + i));
    expect(adx(c)[59]).toBeCloseTo(100);
    expect(adx(c)[26]).toBeNaN();
  });
});

describe("settle", () => {
  const sig = [bar(0, 5 * MIN, 100, 100, 100, 100)];
  const signal = [{ idx: 0, side: "long" as const, stop: 99 }];
  const m1 = (rows: number[][]) => rows.map(([o, h, l, c], i) => bar((5 + i) * MIN, MIN, o, h, l, c));
  const o = { targetR: 2, exitBy: (t: number) => t + H };
  it("pays the target", () => expect(settle(sig, m1([[100, 101, 99.5, 101], [101, 102, 101, 102]]), signal, o)[0]).toMatchObject({ r: 2, exit: "target" }));
  it("counts a minute touching both as the stop", () => expect(settle(sig, m1([[100, 103, 98, 101]]), signal, o)[0]).toMatchObject({ r: -1, exit: "stop" }));
  it("fills a gap through the stop at the open", () => expect(settle(sig, m1([[100, 100, 100, 100], [98, 98, 97, 97]]), signal, o)[0].r).toBe(-2));
  it("moves to break-even halfway", () => expect(settle(sig, m1([[100, 101, 100, 101], [101, 101, 99, 99]]), signal, { ...o, beAt: 0.5 })[0]).toMatchObject({ r: 0, exit: "be" }));
  it("closes at the time limit", () => expect(settle(sig, m1([[100, 100.6, 100, 100.5]]), signal, o)[0]).toMatchObject({ r: 0.5, exit: "time" }));
});
