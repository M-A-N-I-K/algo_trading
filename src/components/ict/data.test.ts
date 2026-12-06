import { describe, expect, it } from "vitest";
import {
  BEARISH_FVG, BEARISH_OB, BREAKER, BREAKER_TRADE, DAY, DAY_LEG, DAY_LEVELS as L, DAY_TRADE, DEALING_RANGE,
  INDUCEMENT, MARKET_STRUCTURE, PREMIUM_SHORT, SHORT_LEG, SHORT_TRADE, fromNewYork, fvgCE, retrace, retraceUp, rMultiple,
  type OHLC,
} from "./data";

const O = 0, H = 1, LO = 2, C = 3;
const isSwingHigh = (b: OHLC[], i: number) => b[i][H] > b[i - 1][H] && b[i][H] >= b[i + 1][H];
const isSwingLow = (b: OHLC[], i: number) => b[i][LO] < b[i - 1][LO] && b[i][LO] <= b[i + 1][LO];
const between = (b: OHLC[], from: number, to: number) => b.slice(from, to + 1);

// The lessons label these bars; if a candle is edited, the label must still be true.
describe("the bullish day the lessons annotate", () => {
  it("has an untouched old high until the run on it", () => {
    expect(DAY[0][H]).toBe(L.oldHigh);
    expect(Math.max(...between(DAY, 1, L.bslRunBar - 1).map((b) => b[H]))).toBeLessThan(L.oldHigh);
    expect(DAY[L.bslRunBar][H]).toBeGreaterThan(L.oldHigh);
    expect(DAY[L.bslRunBar][C]).toBeLessThan(L.oldHigh); // a run on stops, not acceptance above
  });

  it("sweeps the equal lows and closes back inside", () => {
    expect(DAY[4][LO]).toBe(L.equalLows[0]);
    expect(DAY[7][LO]).toBe(L.equalLows[1]);
    const s = DAY[L.sweepBar];
    expect(s[LO]).toBe(L.sweepLow);
    expect(s[LO]).toBeLessThan(Math.min(...L.equalLows));
    expect(s[C]).toBeGreaterThan(Math.max(...L.equalLows));
    expect(Math.min(...between(DAY, 5, L.sweepBar - 1).map((b) => b[LO]))).toBeGreaterThan(Math.max(...L.equalLows) - 0.1);
  });

  it("shifts structure with a close above the lower high", () => {
    expect(isSwingHigh(DAY, 8)).toBe(true);
    expect(DAY[8][H]).toBe(L.lowerHigh);
    expect(L.lowerHigh).toBeLessThan(L.rangeHigh);
    expect(DAY[L.mssBar][C]).toBeGreaterThan(L.lowerHigh);
    expect(DAY[L.mssBar - 1][C]).toBeLessThan(L.lowerHigh);
  });

  it("marks the bullish order block on the last down-close candle before the displacement", () => {
    const ob = DAY[L.obBar];
    expect(ob[C]).toBeLessThan(ob[O]);
    expect(DAY[L.obBar + 1][C]).toBeGreaterThan(DAY[L.obBar + 1][O]);
  });

  it("leaves a fair value gap between candle 1's high and candle 3's low", () => {
    expect(DAY[L.fvg.first][H]).toBe(L.fvg.bottom);
    expect(DAY[L.fvg.third][LO]).toBe(L.fvg.top);
    expect(L.fvg.top).toBeGreaterThan(L.fvg.bottom);
    expect(fvgCE).toBeCloseTo(103.1);
  });

  it("pulls back into the gap and the OTE without touching the stop, then breaks structure", () => {
    expect(isSwingHigh(DAY, 13)).toBe(true);
    expect(DAY[13][H]).toBe(L.swingHigh);
    // Nothing between the gap and the fill trades down to the entry.
    expect(Math.min(...between(DAY, L.fvg.third + 1, L.fillBar - 1).map((b) => b[LO]))).toBeGreaterThan(DAY_TRADE.entry);
    const fill = DAY[L.fillBar];
    expect(fill[LO]).toBeLessThanOrEqual(DAY_TRADE.entry);
    expect(fill[LO]).toBeLessThan(retrace(DAY_LEG, 0.62));
    expect(fill[LO]).toBeGreaterThan(retrace(DAY_LEG, 0.79));
    expect(Math.min(...between(DAY, L.fillBar, DAY.length - 1).map((b) => b[LO]))).toBeGreaterThan(DAY_TRADE.stop);
    expect(DAY[L.bosBar][C]).toBeGreaterThan(L.swingHigh);
    expect(Math.max(...between(DAY, L.fillBar, L.bosBar - 1).map((b) => b[C]))).toBeLessThan(L.swingHigh);
  });

  it("puts the stop under the displacement candle and the wide stop under the sweep", () => {
    expect(DAY_TRADE.stop).toBeLessThan(DAY[L.mssBar][LO]);
    expect(DAY_TRADE.wideStop).toBeLessThan(L.sweepLow);
  });

  it("hits TP1 before TP2, and ends with a bearish CHoCH through the higher low", () => {
    const firstAbove = (p: number) => DAY.findIndex((b, i) => i > L.fillBar && b[H] >= p);
    expect(firstAbove(DAY_TRADE.tp1)).toBe(L.bosBar);
    expect(firstAbove(DAY_TRADE.tp2)).toBe(L.bslRunBar);
    expect(isSwingLow(DAY, 18)).toBe(true);
    expect(DAY[18][LO]).toBe(L.higherLow);
    expect(DAY[L.chochBar][C]).toBeLessThan(L.higherLow);
    expect(DAY_TRADE.trailExit).toBeLessThan(L.higherLow);
    expect(DAY[L.chochBar][LO]).toBeLessThan(DAY_TRADE.trailExit);
  });

  it("works out the R multiples the exit lesson quotes", () => {
    const r = (x: number) => Math.round(rMultiple(DAY_TRADE.entry, DAY_TRADE.stop, x) * 100) / 100;
    expect(r(DAY_TRADE.tp1)).toBe(2.17);
    expect(r(DAY_TRADE.tp2)).toBe(3.63);
    expect(r(DAY_TRADE.trailExit)).toBe(1.73);
  });
});

describe("the focused examples", () => {
  it("market structure: two bearish BOS then a CHoCH above the last lower high", () => {
    const b = MARKET_STRUCTURE;
    expect(isSwingLow(b, 2) && b[2][LO] === 107).toBe(true);
    expect(b[6][C]).toBeLessThan(107);
    expect(isSwingHigh(b, 8) && b[8][H] === 109).toBe(true);
    expect(isSwingLow(b, 6) && b[6][LO] === 101).toBe(true);
    expect(b[10][C]).toBeLessThan(101);
    expect(b[13][C]).toBeLessThanOrEqual(109);
    expect(b[14][C]).toBeGreaterThan(109);
  });

  it("inducement: a minor low swept first, then the real low", () => {
    const b = INDUCEMENT;
    expect(isSwingLow(b, 5) && b[5][LO] === 99).toBe(true);
    expect(b[7][LO]).toBeLessThan(99);
    expect(b[7][LO]).toBeGreaterThan(90);
    expect(b[8][LO]).toBeLessThan(b[0][LO]);
    expect(b[9][C]).toBeGreaterThan(b[0][LO]);
  });

  it("bearish order block and FVG are retested", () => {
    expect(BEARISH_OB[2][C]).toBeGreaterThan(BEARISH_OB[2][O]);
    expect(BEARISH_OB[8][H]).toBeGreaterThan(BEARISH_OB[2][O]);
    expect(BEARISH_OB[8][H]).toBeLessThan(BEARISH_OB[2][H]);
    expect(BEARISH_FVG[0][LO]).toBeGreaterThan(BEARISH_FVG[2][H]);
    expect(BEARISH_FVG[4][H]).toBeGreaterThan(BEARISH_FVG[2][H]);
    expect(BEARISH_FVG[4][H]).toBeLessThan(BEARISH_FVG[0][LO]);
  });

  it("premium short fills in the OTE and reaches the low without touching the stop", () => {
    expect(retraceUp(SHORT_LEG, 0.705)).toBeCloseTo(SHORT_TRADE.entry, 1);
    const b = PREMIUM_SHORT;
    expect(Math.max(...b.slice(5, SHORT_TRADE.fillBar).map((x) => x[H]))).toBeLessThan(SHORT_TRADE.entry);
    expect(b[SHORT_TRADE.fillBar][H]).toBeGreaterThanOrEqual(SHORT_TRADE.entry);
    expect(Math.max(...b.slice(SHORT_TRADE.fillBar).map((x) => x[H]))).toBeLessThan(SHORT_TRADE.stop);
    expect(b[b.length - 1][LO]).toBeLessThanOrEqual(SHORT_TRADE.target);
  });

  it("breaker: high, lower low, close above the high, retest holds, target reached", () => {
    const b = BREAKER;
    expect(b[3][LO]).toBeLessThan(b[0][LO]);
    expect(b[6][C]).toBeGreaterThan(b[1][H]);
    expect(b[BREAKER_TRADE.fillBar][LO]).toBeLessThanOrEqual(BREAKER_TRADE.entry);
    expect(b[BREAKER_TRADE.fillBar][LO]).toBeGreaterThan(BREAKER_TRADE.stop);
    expect(Math.max(...b.slice(BREAKER_TRADE.fillBar).map((x) => x[H]))).toBeGreaterThanOrEqual(BREAKER_TRADE.target);
  });

  it("dealing range: sellside taken first, then buyside", () => {
    const b = DEALING_RANGE;
    expect(b[6][LO]).toBeLessThan(97);
    expect(Math.max(...b.slice(5, 9).map((x) => x[H]))).toBeLessThan(104.2);
    expect(b[9][H]).toBeGreaterThan(104.2);
  });
});

describe("killzone clock", () => {
  it("converts New York hours to server and Indian time", () => {
    expect(fromNewYork(2, false)).toEqual({ ny: "02:00", server: "09:00", ist: "12:30" });
    expect(fromNewYork(2, true).ist).toBe("11:30");
    expect(fromNewYork(20, false)).toEqual({ ny: "20:00", server: "03:00", ist: "06:30" });
  });
});
