import { describe, expect, it } from "vitest";
import type { OHLC } from "../../indicators/utils";
import { findOrbTrades } from "../openingRangeBreakout";

// 5m bars from 09:30 New York (14:30 UTC in January, EST).
const day = (rows: [number, number, number, number][]): OHLC[] =>
  rows.map(([open, high, low, close], i) => {
    const t = Date.UTC(2026, 0, 6, 14, 30) + i * 300_000;
    return { open, high, low, close, volume: 0, openTime: t, closeTime: t + 299_999 };
  });

describe("5-minute opening range breakout", () => {
  it("goes long after an up-close opening candle, stop at its low, out at the close", () => {
    const c = day([[100, 102, 99, 101.5], [101.5, 103, 101, 102.5], [102.5, 104, 102, 103.5]]);
    const [t] = findOrbTrades(c);
    expect(t).toMatchObject({ side: "long", entry: 101.5, stop: 99, exit: "close" });
    expect(t.r).toBeCloseTo((103.5 - 101.5) / 2.5);
  });

  it("goes short after a down-close candle and is stopped above its high", () => {
    const c = day([[100, 100.5, 98, 98.5], [98.5, 101, 98, 100]]);
    const [t] = findOrbTrades(c);
    expect(t).toMatchObject({ side: "short", stop: 100.5, exit: "stop", r: -1 });
  });

  it("takes the 10R target and skips a doji", () => {
    const c = day([[100, 101, 99.5, 100.5], [100.5, 112, 100.4, 111]]);
    expect(findOrbTrades(c)[0]).toMatchObject({ exit: "target", r: 10 });
    expect(findOrbTrades(day([[100, 101, 99, 100], [100, 101, 99, 100]]))).toHaveLength(0);
  });
});
