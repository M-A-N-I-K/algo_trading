// Candles and key levels for the ICT Concepts lessons. Every level an
// annotation draws is named here and derived from the candles where possible,
// so src/components/ict/data.test.ts can check that what a label says (a
// sweep, a close beyond a level, a gap, a fill) is true of the candles.

export type OHLC = [number, number, number, number]; // open, high, low, close

/**
 * One bullish day, built so every concept appears in order: an old high
 * (buyside liquidity), a decline into an Asia range with equal lows, a London
 * sweep of those lows, a displacement leg that shifts structure and leaves a
 * fair value gap, a pullback into the gap / OTE, a break of structure, a run
 * on the old high, then a bearish change of character.
 */
export const DAY: OHLC[] = [
  [116, 118, 114.5, 115], //  0 old high 118 (BSL)
  [115, 115.8, 110.5, 111], //  1
  [111, 112, 106, 106.8], //  2
  [106.8, 107.5, 101, 102], //  3
  [102, 104.5, 99, 103.8], //  4 equal low #1
  [103.8, 106.2, 102.6, 105.5], //  5 range high
  [105.5, 106, 101.2, 101.8], //  6
  [101.8, 103.6, 99.05, 102.8], //  7 equal low #2
  [102.8, 105, 101.9, 104.5], //  8 lower high (the MSS level)
  [104.5, 104.8, 100.8, 101.4], //  9
  [101.4, 101.8, 96.6, 99.6], // 10 sweep of the equal lows, closes back inside: bullish OB
  [99.6, 106.4, 99.4, 106], // 11 displacement, closes above 105: market structure shift
  [106, 110.2, 104.4, 109.8], // 12 third candle of the FVG
  [109.8, 112, 108.6, 111], // 13 swing high 112
  [111, 111.4, 107, 107.6], // 14
  [107.6, 108.2, 102.2, 104.6], // 15 pullback into the FVG and OTE: entry fills
  [104.6, 110.8, 104.2, 110.6], // 16
  [110.6, 113.4, 110.5, 113], // 17 closes above 112: break of structure
  [113, 113.6, 110.4, 111], // 18 higher low 110.4
  [111, 115.6, 110.8, 115.2], // 19
  [115.2, 118.7, 114.6, 116.2], // 20 runs the old high 118
  [116.2, 117, 112.6, 113.2], // 21
  [113.2, 113.8, 109.4, 109.8], // 22 closes below 110.4: bearish CHoCH
  [109.8, 111.2, 108.2, 110.6], // 23
];

export const DAY_LEVELS = {
  oldHigh: 118, // bar 0
  equalLows: [99, 99.05] as const, // bars 4, 7
  rangeHigh: 106.2, // bar 5
  lowerHigh: 105, // bar 8
  sweepBar: 10,
  sweepLow: 96.6,
  mssBar: 11,
  fvg: { first: 10, third: 12, bottom: 101.8, top: 104.4 },
  obBar: 10, // last down-close candle before the displacement
  swingHigh: 112, // bar 13
  fillBar: 15,
  bosBar: 17,
  higherLow: 110.4, // bar 18
  bslRunBar: 20,
  chochBar: 22,
} as const;

export const fvgCE = (DAY_LEVELS.fvg.bottom + DAY_LEVELS.fvg.top) / 2; // 103.1

/** The displacement leg the pullback is measured on: sweep low to swing high. */
export const DAY_LEG = { low: DAY_LEVELS.sweepLow, high: DAY_LEVELS.swingHigh };

/** Retracement price for a bullish leg: 0 = the high, 1 = the low. */
export function retrace(leg: { low: number; high: number }, f: number) {
  return leg.high - (leg.high - leg.low) * f;
}

/** The worked long trade the entry and exit models use. */
export const DAY_TRADE = {
  entry: fvgCE, // limit order at the FVG's midpoint (consequent encroachment)
  stop: 99, // just under the displacement candle's low (99.4)
  wideStop: 96.3, // the alternative: under the sweep low (96.6)
  tp1: DAY_LEVELS.swingHigh, // internal liquidity
  tp2: DAY_LEVELS.oldHigh, // external liquidity, the draw
  trailExit: 110.2, // a structure trail under the 110.4 higher low, hit on the CHoCH
} as const;

export const MARKET_STRUCTURE: OHLC[] = [
  [120, 121, 115, 116], [116, 117, 111, 112], [112, 113, 107, 108], [108, 113, 107.5, 112],
  [112, 115, 111, 114], [114, 114.5, 108, 109], [109, 110, 101, 102], [102, 107, 101.5, 106],
  [106, 109, 105, 108], [108, 108.5, 102, 103], [103, 104, 93, 94], [94, 99, 93.5, 98],
  [98, 104, 97, 103], [103, 110, 102, 109], [109, 113, 108, 112], [112, 116, 111, 115],
];

export const EQUAL_HIGHS: OHLC[] = [
  [100, 102, 99, 101], [101, 103, 100, 102], [102, 104, 101, 101.5], [101.5, 103, 100.5, 102],
  [102, 104.2, 101, 101.8], [101.8, 103, 100, 100.5], [100.5, 107, 100, 101], [101, 101.5, 96, 97],
  [97, 98, 93, 94], [94, 95, 90, 91],
];

export const BEARISH_OB: OHLC[] = [
  [95, 97, 94, 96], [96, 98, 95, 97.5], [97.5, 99, 96.5, 98.7], [98.7, 99, 90, 91],
  [91, 92, 86, 87], [87, 88, 83, 84], [84, 90, 83.5, 89], [89, 95, 88, 94],
  [94, 98.5, 93, 97], [97, 97.5, 90, 91],
];

export const BEARISH_FVG: OHLC[] = [
  [109, 109.5, 107, 108], [108, 108.5, 95, 96], [96, 100, 94, 99],
  [99, 101, 97, 98], [98, 103, 97, 102], [102, 103, 95, 96],
];

/** A down leg 130 → 99, a retrace into premium / OTE, then the drop. */
export const PREMIUM_SHORT: OHLC[] = [
  [128, 130, 126, 129], [129, 129.5, 120, 121], [121, 122, 110, 111], [111, 112, 103, 104],
  [104, 105, 99, 100], [100, 106, 99.5, 105], [105, 112, 104, 111], [111, 119, 110, 118],
  [118, 123, 117, 122], [122, 123, 112, 113], [113, 114, 104, 105], [105, 106, 97, 98],
];
export const SHORT_LEG = { high: 130, low: 99 };
/** Retracement price for a bearish leg: 0 = the low, 1 = the high. */
export function retraceUp(leg: { low: number; high: number }, f: number) {
  return leg.low + (leg.high - leg.low) * f;
}
export const SHORT_TRADE = {
  entry: Math.round(retraceUp(SHORT_LEG, 0.705) * 100) / 100, // 120.86, the OTE "sweet spot"
  stop: 130.5, // above the leg's high
  target: SHORT_LEG.low, // the sellside liquidity under the leg's low
  fillBar: 8,
} as const;

export const POWER_OF_THREE: OHLC[] = [
  [100, 102, 99, 101], [101, 102, 99.5, 100.5], [100.5, 102, 99, 101.5], [101.5, 102.5, 99.5, 100],
  [100, 102, 99, 101], [101, 106, 100.5, 105], [105, 105.5, 98, 99], [99, 99.5, 92, 93],
  [93, 94, 86, 87], [87, 88, 80, 81],
];

export const INDUCEMENT: OHLC[] = [
  [100, 102, 90, 91], [91, 96, 90.5, 95], [95, 99, 94, 98], [98, 103, 97, 102],
  [102, 106, 101, 105], [105, 106, 99, 100], [100, 103, 99.5, 102], [102, 103, 96, 97],
  [97, 98, 89, 90], [90, 97, 89.5, 96], [96, 101, 95, 100],
];

export const BEARISH_DISPLACEMENT: OHLC[] = [
  [110, 111, 108, 109], [109, 110, 107, 108], [108, 109, 106, 107], [107, 107.5, 98, 99],
  [99, 100, 92, 93], [93, 94, 88, 89], [89, 91, 86, 90], [90, 92, 87, 88],
];

export const BREAKER: OHLC[] = [
  [98, 100, 97, 99], [99, 101, 98, 100.5], [100.5, 101, 93, 94], [94, 95, 90, 91],
  [91, 96, 90.5, 95], [95, 102, 94, 101], [101, 105, 100, 104], [104, 105, 98, 99],
  [99, 103, 98.5, 102], [102, 106, 101, 105],
];
export const BREAKER_TRADE = {
  zone: { bottom: 98, top: 101 }, // bar 1, the up-close candle at the swing high
  entry: 99.5, // the zone's midpoint
  stop: 97.5, // under the zone
  target: 105, // the high the break made (bar 6)
  fillBar: 7,
} as const;

export const DEALING_RANGE: OHLC[] = [
  [100, 104, 99, 103], [103, 104.2, 100, 101], [101, 102, 97, 98], [98, 101, 97.5, 100],
  [100, 103.8, 99, 102], [102, 103, 98, 99], [99, 100, 95, 96], [96, 99, 95.5, 98],
  [98, 101, 97, 100], [100, 106, 99, 105], [105, 106, 100, 101], [101, 102, 96, 97],
];

/** R multiple of a long (stop below entry) or short (stop above) exit. */
export function rMultiple(entry: number, stop: number, exit: number) {
  const risk = Math.abs(entry - stop);
  return (stop < entry ? exit - entry : entry - exit) / risk;
}

/** ICT killzones in New York time (24h, start inclusive, end exclusive). */
export const KILLZONES = [
  { name: "Asia", ny: [20, 24], use: "Builds the range. Its high and low are the liquidity London and New York hunt." },
  { name: "London open", ny: [2, 5], use: "Often makes the high or low of the day, frequently with a sweep of Asia's range." },
  { name: "New York AM", ny: [7, 10], use: "Second wave: continues London's move or reverses it after a sweep." },
  { name: "Silver Bullet", ny: [10, 11], use: "A one-hour window for an FVG entry toward the nearest liquidity." },
  { name: "London close", ny: [10, 12], use: "Profit-taking: reversals and retraces of the day's move." },
] as const;

/**
 * A New York hour shown as broker-server (Athens) time and Indian time.
 * Server time is New York + 7h (+6h in the weeks of March and Oct/Nov when the
 * US and Europe change clocks on different dates). India has no daylight
 * saving: New York + 10:30 in winter (EST), + 9:30 in summer (EDT).
 */
export function fromNewYork(nyHour: number, summer: boolean) {
  const fmt = (mins: number) => {
    const m = ((mins % 1440) + 1440) % 1440;
    return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  };
  return {
    ny: fmt(nyHour * 60),
    server: fmt((nyHour + 7) * 60),
    ist: fmt(nyHour * 60 + (summer ? 570 : 630)),
  };
}
