import { describe, expect, it } from "vitest";
import type { OHLC } from "../../indicators/utils";
import { createOpeningRangeBreakoutStrategy, findOrbSetups, findOrbTrades } from "../openingRangeBreakout";

// 5m bars from 09:30 New York (14:30 UTC in January, EST).
const day = (rows: [number, number, number, number][]): OHLC[] =>
  rows.map(([open, high, low, close], i) => {
    const t = Date.UTC(2026, 0, 6, 14, 30) + i * 300_000;
    return { open, high, low, close, volume: 0, openTime: t, closeTime: t + 299_999 };
  });

const five = { rangeMinutes: 5, targetR: 10 };

describe("5-minute opening range breakout", () => {
  it("goes long after an up-close opening candle, stop at its low, out at the close", () => {
    const c = day([[100, 102, 99, 101.5], [101.5, 103, 101, 102.5], [102.5, 104, 102, 103.5]]);
    const [t] = findOrbTrades(c, five);
    expect(t).toMatchObject({ side: "long", entry: 101.5, stop: 99, exit: "close" });
    expect(t.r).toBeCloseTo((103.5 - 101.5) / 2.5);
  });

  it("goes short after a down-close candle and is stopped above its high", () => {
    const c = day([[100, 100.5, 98, 98.5], [98.5, 101, 98, 100]]);
    const [t] = findOrbTrades(c, five);
    expect(t).toMatchObject({ side: "short", stop: 100.5, exit: "stop", r: -1 });
  });

  it("takes the 10R target and skips a doji", () => {
    const c = day([[100, 101, 99.5, 100.5], [100.5, 112, 100.4, 111]]);
    expect(findOrbTrades(c, five)[0]).toMatchObject({ exit: "target", r: 10 });
    expect(findOrbTrades(day([[100, 101, 99, 100], [100, 101, 99, 100]]), five)).toHaveLength(0);
  });
});

describe("30-minute opening range breakout strategy (defaults)", () => {
  // Six 5m candles 09:30–10:00 rising from 100 to 103, then the 10:00 candle.
  const rows: [number, number, number, number][] = [
    [100, 100.6, 99, 100.5], [100.5, 101.2, 100.2, 101], [101, 101.6, 100.8, 101.5],
    [101.5, 102.2, 101.2, 102], [102, 102.7, 101.8, 102.5], [102.5, 103.2, 102.2, 103], [103, 104, 102.8, 103.8],
  ];

  it("signals a long on the 09:55 candle with the range low as stop, 10R target and a 16:00 exit", () => {
    const c = day(rows);
    const s = createOpeningRangeBreakoutStrategy();
    const signals = s.generateSignals(c);
    expect(signals.indexOf("BUY")).toBe(5);
    expect(signals.filter((x) => x !== "HOLD")).toHaveLength(1);
    const t = s.getTradeTargets!(c)[5]!;
    expect(t.stopLoss).toBe(99);
    expect(t.takeProfit).toBeCloseTo(103 + 10 * 4);
    expect(t.exitAt).toBe(Date.UTC(2026, 0, 6, 21, 0));
  });

  it("has no setup until the whole range has closed", () => {
    expect(findOrbSetups(day(rows.slice(0, 5)))).toHaveLength(0);
  });
});
