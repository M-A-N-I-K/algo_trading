import { describe, expect, it } from "vitest";
import type { OHLC } from "../../indicators/utils";
import { DAY } from "../../components/ict/data";
import { findIctOrders, newYorkClock, settleLong, settleOrders } from "../ictModels";

const bars = (rows: [number, number, number, number][], t0 = 0, step = 900_000): OHLC[] =>
  rows.map(([open, high, low, close], i) => ({ open, high, low, close, volume: 0, openTime: t0 + i * step, closeTime: t0 + (i + 1) * step - 1 }));

describe("settleLong", () => {
  it("loses 1R when the fill bar also hits the stop, and ignores a target on the fill bar", () => {
    const c = bars([[105, 112, 98, 100]]);
    expect(settleLong(c, 0, 100, 99, null, 110).r).toBe(-1);
    const c2 = bars([[105, 112, 99.5, 110], [110, 111, 109, 110]]);
    expect(settleLong(c2, 0, 100, 99, null, 112).r).toBeCloseTo(10); // closed at the end of data
  });

  it("takes half at TP1, moves the stop to entry, and the stop wins a bar that touches both", () => {
    const c = bars([[101, 101, 100, 100.5], [100.5, 102.5, 100.2, 102], [102, 103, 99.9, 100]]);
    // TP1 102 → +1R on half; then the bar to 99.9 stops the rest at entry (0R).
    expect(settleLong(c, 0, 100, 99, 102, 105).r).toBeCloseTo(1);
    const c2 = bars([[101, 101, 100, 100.5], [100.5, 106, 98, 104]]);
    expect(settleLong(c2, 0, 100, 99, 102, 105).r).toBe(-1);
  });

  it("fills a gap through the stop at the open", () => {
    const c = bars([[101, 101, 100, 100.5], [97, 98, 96, 97]]);
    expect(settleLong(c, 0, 100, 99, null, 105).r).toBeCloseTo(-3);
  });
});

describe("New York clock", () => {
  it("follows daylight saving", () => {
    const clock = newYorkClock();
    expect(clock(Date.UTC(2026, 0, 6, 7, 0)).min).toBe(2 * 60); // EST: UTC−5
    expect(clock(Date.UTC(2026, 6, 6, 6, 0)).min).toBe(2 * 60); // EDT: UTC−4
  });
});

describe("Model A on the course's worked day", () => {
  // Bars 0–2 on the previous day, 3–9 in its Asia session, 10+ from the London open.
  const ny = (day: number, min: number) => Date.UTC(2026, 0, 5 + day, 5, 0) + min * 60_000; // EST
  const times = DAY.map((_, i) => (i < 3 ? ny(0, 10 * 60 + i * 15) : i < 10 ? ny(0, 20 * 60 + (i - 3) * 15) : ny(1, 2 * 60 + (i - 10) * 15)));
  const c: OHLC[] = DAY.map(([open, high, low, close], i) => ({ open, high, low, close, volume: 0, openTime: times[i], closeTime: times[i] + 899_999 }));

  it("places the limit at the FVG midpoint, fills on bar 15 and exits half at 112, half at 118", () => {
    const orders = findIctOrders("A", c, [], { swingK: 1, displacementAtr: 0, stopBufferAtr: 0 });
    expect(orders).toHaveLength(1);
    const [o] = orders;
    expect(o).toMatchObject({ side: "long", placedIdx: 12, fillIdx: 15, stop: 99.4, tp1: 112, target: 118 });
    expect(o.entry).toBeCloseTo(103.1);
    const [t] = settleOrders(c, orders);
    expect(t.r).toBeCloseTo(0.5 * (112 - 103.1) / 3.7 + 0.5 * (118 - 103.1) / 3.7);
  });

  it("finds nothing outside the killzones", () => {
    const shifted = c.map((b) => ({ ...b, openTime: b.openTime + 12 * 3_600_000, closeTime: b.closeTime + 12 * 3_600_000 }));
    expect(findIctOrders("A", shifted, [], { swingK: 1, displacementAtr: 0, stopBufferAtr: 0 })).toHaveLength(0);
  });
});

describe("daily loss cap", () => {
  it("skips fills on a New York day once it has two losses", async () => {
    const { settleOrders } = await import("../ictModels");
    // 15m bars from 10:00 New York (15:00 UTC, January). Each order fills and is stopped on its own bar.
    const t0 = Date.UTC(2026, 0, 6, 15, 0);
    const c = Array.from({ length: 8 }, (_, i) => ({ open: 100, high: 101, low: 95, close: 100, volume: 0, openTime: t0 + i * 900_000, closeTime: t0 + i * 900_000 + 899_999 }));
    const orders = [0, 2, 4, 6].map((i) => ({ side: "long" as const, placedIdx: i, fillIdx: i, entry: 100, stop: 97, tp1: null, target: 110 }));
    expect(settleOrders(c, orders as never)).toHaveLength(4);
    expect(settleOrders(c, orders as never, { maxLossesPerDay: 2 })).toHaveLength(2);
  });
});
