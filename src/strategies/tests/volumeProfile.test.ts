import { describe, expect, it } from "vitest";
import type { OHLC } from "../../indicators/utils";
import { findSvpTrades, volumeProfile } from "../volumeProfile";

const H = 3_600_000;
const bar = (t: number, open: number, high: number, low: number, close: number, volume = 10): OHLC => ({ openTime: t, closeTime: t + H - 1, open, high, low, close, volume });

describe("volumeProfile", () => {
  it("puts the POC where volume trades and 70% around it", () => {
    const bars = [bar(0, 100, 101, 99, 100, 80), bar(H, 100, 110, 90, 100, 20)];
    const p = volumeProfile(bars, 20)!;
    expect(p.poc).toBeGreaterThan(99);
    expect(p.poc).toBeLessThan(101);
    expect(p.val).toBeGreaterThan(90);
    expect(p.vah).toBeLessThan(110);
    expect(p.val).toBeLessThan(p.poc);
    expect(p.vah).toBeGreaterThan(p.poc);
  });
});

describe("findSvpTrades", () => {
  // Day 0 builds the profile around 100; day 1 rallies into VAH and falls back.
  const day0 = [bar(0, 100, 101, 99, 100, 80), bar(H, 100, 110, 90, 100, 20)];
  const session = (t: number) => String(Math.floor(t / (24 * H)));
  const D = 24 * H;

  it("sells a limit at VAH and takes a fixed R target", () => {
    const p = volumeProfile(day0)!;
    const day1 = [bar(D, 100, 100.5, 99.5, 100), bar(D + H, 100, p.vah + 0.1, 99.8, 100.2), bar(D + 2 * H, 100.2, 100.3, 90, 91)];
    const [t] = findSvpTrades(day0, day1, session, { entry: "limit", target: 1 }).filter((x) => x.side === "SHORT");
    expect(t.entry).toBeCloseTo(p.vah);
    expect(t.r).toBe(1);
  });

  it("counts a bar that hits both stop and target as a loss", () => {
    const p = volumeProfile(day0)!;
    const day1 = [bar(D, 100, 100.5, 99.5, 100), bar(D + H, 100, p.vah, 99.8, 100.2), bar(D + 2 * H, 100, 120, 80, 100)];
    const [t] = findSvpTrades(day0, day1, session, { entry: "limit", target: 1 }).filter((x) => x.side === "SHORT");
    expect(t.r).toBe(-1);
  });

  it("holds a swing trade into the next session with maxHoldBars", () => {
    const p = volumeProfile(day0)!;
    const day1 = [bar(D, 100, 100.5, 99.5, 100), bar(D + H, 100, p.vah, 100, p.vah - 0.05)];
    const day2 = [bar(2 * D, 100, 100.3, 90, 91)];
    const short = (o: object) => findSvpTrades(day0, [...day1, ...day2], session, { entry: "limit", target: 1, ...o }).filter((x) => x.side === "SHORT")[0];
    expect(short({}).r).toBeLessThan(1); // closed at the end of day 1
    expect(short({ maxHoldBars: 5 }).r).toBe(1);
  });

  it("waits for a close back inside on the rejection model", () => {
    const p = volumeProfile(day0)!;
    const day1 = [bar(D, 100, 100.5, 99.5, 100), bar(D + H, 100, p.vah + 1, 99.8, p.vah - 0.2), bar(D + 2 * H, p.vah - 0.2, p.vah, 90, 91)];
    const [t] = findSvpTrades(day0, day1, session, { entry: "rejection", target: 2 }).filter((x) => x.side === "SHORT");
    expect(t.entry).toBeCloseTo(p.vah - 0.2);
    expect(t.stop).toBeCloseTo(p.vah + 1);
    expect(t.r).toBe(2);
  });
});
