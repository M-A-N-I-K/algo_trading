// The entry models and the exit-model lesson: the concepts chained into
// complete trades with entry, stop, targets, management and early exits.

import { Arrow, C, Dot, Level, Num, Position, Tag, VLine, Zone } from "./chart";
import {
  BREAKER, BREAKER_TRADE as BT, DAY, DAY_LEVELS as L, DAY_TRADE as T, PREMIUM_SHORT, SHORT_LEG, SHORT_TRADE as ST, retraceUp,
} from "./data";
import type { Lesson } from "./types";

const DAY_RANGE: [number, number] = [94.5, 120.5];
const S_OTE_LO = Math.round(retraceUp(SHORT_LEG, 0.62) * 100) / 100;
const S_OTE_HI = Math.round(retraceUp(SHORT_LEG, 0.79) * 100) / 100;

const sweepMssFvg: Lesson = {
  id: "model-sweep-mss-fvg",
  stage: "Entry models",
  name: "A · Sweep → MSS → FVG",
  tag: "Reversal after a liquidity grab",
  bullets: [
    "The core ICT model: price takes liquidity against your bias, shifts structure with displacement, and you buy the pullback into the gap it left.",
    "It chains five lessons in order: draw on liquidity → killzone → sweep (manipulation) → MSS with displacement → FVG entry.",
    "Every step must happen in that order. A gap without a sweep, or a sweep without an MSS, is not this setup.",
  ],
  howToSpot: [
    "Higher-timeframe draw above (for longs) and price in discount.",
    "Inside London open or New York AM.",
    "Sweep → close back inside → displacement through the last lower high → FVG.",
  ],
  mistake: "Entering on the sweep candle itself. Wait for the MSS: without it, the 'sweep' may just be the start of a breakdown.",
  why: "This is the model the course was building to. Learn it first; B and C are variations.",
  examples: [
    {
      title: "The long, step by step",
      bars: DAY,
      range: DAY_RANGE,
      recolor: { [L.sweepBar]: C.fees },
      steps: [
        {
          upTo: 9,
          caption: "1 · Bias. Price is ranging under an untouched old high at 118. On the higher timeframe that's the draw on liquidity: look for longs only.",
          draw: (g) => (
            <>
              <Level g={g} from={0} to={23.4} price={L.oldHigh} color={C.signal} dashed />
              <Tag g={g} bar={1} price={119.6} text="DRAW: BSL 118" color={C.signal} align="left" />
            </>
          ),
        },
        {
          upTo: 10,
          caption: "2 · Killzone + sweep. London opens and bar 10 sweeps the Asia equal lows (99) and closes back inside. That's the manipulation, against your bias, as expected.",
          draw: (g) => (
            <>
              <Level g={g} from={4} to={10.5} price={99} color={C.fees} dashed />
              <Num g={g} bar={10} price={95.2} n={1} color={C.fees} />
            </>
          ),
        },
        {
          upTo: 11,
          caption: "3 · MSS. Bar 11 displaces up and closes above the 105 lower high. Structure has shifted bullish.",
          draw: (g) => (
            <>
              <Level g={g} from={8} to={11.5} price={L.lowerHigh} color={C.signal} />
              <Num g={g} bar={11} price={108} n={2} color={C.signal} />
            </>
          ),
        },
        {
          upTo: 12,
          caption: "4 · Order. Bar 12 completes the FVG (101.8–104.4). Buy limit at its midpoint, 103.1. Stop 99, just under the displacement candle (risk 4.1). TP1 112 (internal swing high), TP2 118 (the draw).",
          draw: (g) => (
            <>
              <Zone g={g} from={10} to={15.5} lo={L.fvg.bottom} hi={L.fvg.top} color={C.funding} opacity={0.25} />
              <Position g={g} from={12.5} to={23.4} entry={T.entry} stop={T.stop} target={T.tp2} />
              <Level g={g} from={12.5} to={23.4} price={T.tp1} color={C.gain} dashed />
              <Tag g={g} bar={23.4} price={T.entry} text="BUY 103.1" color={C.paper} align="right" />
              <Tag g={g} bar={23.4} price={T.stop - 0.2} text="STOP 99" color={C.loss} align="right" />
              <Tag g={g} bar={12.3} price={T.tp1} text="TP1 112" color={C.gain} align="right" />
              <Tag g={g} bar={12.3} price={T.tp2} text="TP2 118" color={C.gain} align="right" />
            </>
          ),
        },
        {
          upTo: 15,
          caption: "5 · Fill. Bar 15 pulls back into the gap and fills the order at 103.1. Its low, 102.2, never threatens the stop.",
          draw: (g) => <Num g={g} bar={15} price={100.8} n={3} color={C.paper} />,
        },
        {
          upTo: 17,
          caption: "6 · TP1. Bar 17 trades through 112. Close half the position (+2.17R on that half) and move the stop on the rest to entry: the trade can no longer lose.",
          draw: (g) => <Num g={g} bar={17} price={115.2} n={4} color={C.gain} />,
        },
        {
          caption: "7 · TP2. Bar 20 runs the old high at 118: close the rest at the draw on liquidity (+3.63R on that half). Whole trade: +2.9R.",
          draw: (g) => <Num g={g} bar={20} price={120.2} n={5} color={C.gain} />,
        },
      ],
    },
  ],
  quiz: {
    q: "Price sweeps the Asia low inside the London killzone, but the bounce is slow and never closes above the last lower high. Do you take the FVG entry?",
    options: ["Yes: the sweep happened", "No: there's no MSS with displacement yet", "Yes, with a bigger size"],
    answer: 1,
    explain: "The sweep is only step 2. Without a close through the lower high made by displacement, the model has not triggered.",
  },
  model: {
    idea: "Liquidity is taken against your bias, structure shifts back with force, and you join the move on the pullback into the gap.",
    rules: [
      { label: "Bias", text: "Higher-timeframe (1h–4h) draw on liquidity. Longs only when the draw is above and price is in discount; shorts the reverse." },
      { label: "Time", text: "London open (02:00–05:00 NY) or New York AM (07:00–10:00 NY). No setups outside them." },
      { label: "Setup", text: "A sweep of an obvious pool against your bias (Asia low, equal lows, previous day's low) that closes back inside." },
      { label: "Trigger", text: "A displacement candle closes beyond the last lower high (MSS) and leaves a fair value gap." },
      { label: "Entry", text: "Limit order at the FVG's midpoint (CE). The top fills more often; the bottom gives a better price but misses more." },
      { label: "Stop", text: "Under the displacement candle's low (99 here). Wider and safer: under the sweep low (96.3 here: risk 6.8, so TP2 is only 2.2R). Size the position from the stop." },
      { label: "Targets", text: "TP1: the nearest internal swing high. TP2: the draw on liquidity. Skip the trade if TP2 is under 2R." },
      { label: "Manage", text: "At TP1 close half and move the stop to entry. Don't move it before TP1." },
      { label: "Cancel / exit early", text: "Cancel the order if a candle body closes below the FVG's bottom before it fills, or when the killzone ends. After the fill, exit if a body closes below the displacement low." },
      { label: "Skip when", text: "High-impact news within 30 minutes; the MSS was a slow grind (no displacement); the FVG sits in premium; you've hit your daily trade or loss limit." },
    ],
    trade: {
      direction: "long",
      entry: T.entry,
      stop: T.stop,
      exits: [
        { label: "TP1 · internal swing high", price: T.tp1, share: 0.5 },
        { label: "TP2 · draw on liquidity", price: T.tp2, share: 0.5 },
      ],
    },
    checklist: [
      "I know the higher-timeframe draw on liquidity and I'm trading toward it.",
      "It's London open or New York AM, and no high-impact news is due in 30 minutes.",
      "An obvious pool was swept and the candle closed back inside.",
      "A displacement closed through the last lower high (MSS) and left an FVG.",
      "The FVG is in discount (long) / premium (short).",
      "TP2 is at least 2R away. Stop and size are set before the order goes in.",
    ],
    tested: {
      rows: [
        { market: "XAUUSD", trades: 8, winPct: 25, pf: 2.34, totalR: 9.0 },
        { market: "XAGUSD", trades: 6, winPct: 17, pf: 0.13, totalR: -4.6 },
        { market: "BTCUSD", trades: 4, winPct: 0, pf: 0, totalR: -5.0 },
        { market: "ETHUSD", trades: 3, winPct: 33, pf: 0.27, totalR: -2.0 },
        { market: "NDX100", trades: 8, winPct: 25, pf: 0.14, totalR: -5.7 },
        { market: "SPX500", trades: 7, winPct: 57, pf: 1.68, totalR: 2.3 },
        { market: "EURUSD", trades: 9, winPct: 44, pf: 1.42, totalR: 2.6 },
        { market: "GBPUSD", trades: 8, winPct: 50, pf: 1.0, totalR: 0.0 },
      ],
      verdict:
        "Too rare to judge, and slightly negative. 53 trades in about three years across eight markets (0.3 a week in all): +0.15R a trade before costs, −0.06R after. Loosening the filters for more trades made it worse: without the displacement-size rule and with 1-bar swings, 112 trades at −0.19R each after costs.",
    },
    coded: [
      { key: "smc", note: "This exact chain on 15m: sweep, shift, FVG entry, 3R minimum." },
      { key: "liquidity-reversal", note: "Sweep of equal lows + structure shift, entry on the retest of demand." },
      { key: "ny-open-fvg", note: "The time-based version: 1m CHoCH and FVG in the first 90 minutes of New York." },
    ],
  },
};

const oteContinuation: Lesson = {
  id: "model-ote",
  stage: "Entry models",
  name: "B · OTE continuation",
  tag: "Join the trend on a pullback",
  bullets: [
    "No reversal needed: the trend is already clear. You wait for a pullback into premium (shorts) or discount (longs) and enter in the OTE.",
    "Best when the OTE overlaps an FVG or order block left by the leg.",
    "Target the liquidity at the end of the leg: the low the leg made (shorts) or its high (longs).",
  ],
  howToSpot: [
    "A strong leg that broke structure, with displacement.",
    "A pullback that reaches past 50% of the leg (into premium for shorts).",
    "An FVG or OB inside the 62–79% zone.",
  ],
  mistake: "Entering the pullback before it reaches premium. A retrace that stops at 38% gives a poor price and a far stop.",
  why: "Trend continuation is where most of the movement is. This model gets you in at a fair price with a logical stop.",
  examples: [
    {
      title: "Short from the OTE",
      bars: PREMIUM_SHORT,
      range: [95, 132],
      steps: [
        {
          upTo: 4,
          caption: "1 · Trend. A strong down leg from 130 to 99 with large red candles. Bias: short.",
          draw: (g) => (
            <>
              <Level g={g} from={0} to={11.4} price={SHORT_LEG.high} color={C.mist} dashed />
              <Level g={g} from={0} to={11.4} price={SHORT_LEG.low} color={C.mist} dashed />
              <Arrow g={g} from={[0.4, 128]} to={[3.8, 100.5]} color={C.loss} />
            </>
          ),
        },
        {
          upTo: 7,
          caption: `2 · Pullback. Price retraces up. Mark the OTE of the leg: ${S_OTE_LO}–${S_OTE_HI}. Don't sell until price reaches it.`,
          draw: (g) => (
            <>
              <Zone g={g} from={4} to={11.4} lo={S_OTE_LO} hi={S_OTE_HI} color={C.signal} opacity={0.26} />
              <Tag g={g} bar={4.4} price={125.6} text="OTE 62-79%" color={C.signal} align="left" />
            </>
          ),
        },
        {
          upTo: 7,
          caption: `3 · Order. Sell limit at the 70.5% level (${ST.entry}). Stop above the leg's high (${ST.stop}): risk ${(ST.stop - ST.entry).toFixed(2)}. Target: the sellside under the leg's low (${ST.target}).`,
          draw: (g) => (
            <>
              <Position g={g} from={7.5} to={11.4} entry={ST.entry} stop={ST.stop} target={ST.target} />
              <Tag g={g} bar={7.4} price={ST.entry} text={`SELL ${ST.entry}`} color={C.paper} align="right" />
              <Tag g={g} bar={7.4} price={ST.stop} text={`STOP ${ST.stop}`} color={C.loss} align="right" />
              <Tag g={g} bar={7.4} price={ST.target + 1.2} text={`TARGET ${ST.target}`} color={C.gain} align="right" />
            </>
          ),
        },
        {
          upTo: 8,
          caption: "4 · Fill. Bar 8 rallies to 123 and fills the short. It stays far from the stop.",
          draw: (g) => <Dot g={g} bar={8} price={123} color={C.paper} />,
        },
        {
          caption: "5 · Target. Bars 9–11 fall to 97 and sweep the 99 low: target hit for +2.27R.",
          draw: (g) => <Dot g={g} bar={11} price={97} color={C.gain} />,
        },
      ],
    },
  ],
  quiz: {
    q: "A bullish leg has broken structure. Price pulls back only 30%. What do you do?",
    options: ["Buy now before it runs", "Wait for discount / the OTE, or skip", "Short it"],
    answer: 1,
    explain: "Buying at 30% puts you in premium with a far stop. Wait for the OTE; if price never gets there, there's no trade.",
  },
  model: {
    idea: "A trend leg that broke structure, a pullback into the 62–79% zone of that leg, entry there, target the leg's end.",
    rules: [
      { label: "Bias", text: "The higher timeframe trend and the leg on your chart point the same way, and the leg broke structure with displacement." },
      { label: "Time", text: "Enter during a killzone. A pullback in quiet hours often keeps drifting." },
      { label: "Zone", text: "Fibonacci from the leg's high to its low (shorts) or low to high (longs). Only the 62–79% band counts." },
      { label: "Entry", text: "Limit at 70.5%, or at an FVG / OB that sits inside the band." },
      { label: "Stop", text: "Beyond the leg's extreme (the 100% level). If price gets back there, the leg is over." },
      { label: "Target", text: "The liquidity at the end of the leg: its low (shorts) or high (longs). Extensions beyond it are a bonus, not the plan." },
      { label: "Manage", text: "Once price makes a new low beyond the entry candle's (shorts), move the stop to just above the latest lower high." },
      { label: "Skip when", text: "The pullback breaks the 79% level with a body close, or reaches the OTE as a slow grind against a strong opposite trend." },
    ],
    trade: { direction: "short", entry: ST.entry, stop: ST.stop, exits: [{ label: "Target · the leg's low", price: ST.target, share: 1 }] },
    checklist: [
      "The leg broke structure with displacement.",
      "Price is in premium (short) / discount (long), inside 62–79%.",
      "There's an FVG or OB in the zone, or I'm using the 70.5% level.",
      "The stop is beyond the leg's extreme and the target is at least 2R.",
    ],
    tested: {
      rows: [
        { market: "XAUUSD", trades: 385, winPct: 33, pf: 0.96, totalR: -10.4 },
        { market: "XAGUSD", trades: 346, winPct: 34, pf: 0.72, totalR: -86.8 },
        { market: "BTCUSD", trades: 294, winPct: 32, pf: 0.76, totalR: -58.4 },
        { market: "ETHUSD", trades: 298, winPct: 33, pf: 0.73, totalR: -69.8 },
        { market: "NDX100", trades: 453, winPct: 32, pf: 1.0, totalR: -1.4 },
        { market: "SPX500", trades: 442, winPct: 33, pf: 0.93, totalR: -22.5 },
        { market: "EURUSD", trades: 431, winPct: 29, pf: 0.78, totalR: -75.5 },
        { market: "GBPUSD", trades: 472, winPct: 35, pf: 0.91, totalR: -35.7 },
      ],
      verdict:
        "Lost after costs: 3,121 trades, profit factor 0.85, −0.12R a trade (+0.05R before costs). On 1h entries with a 4h trend it roughly broke even (771 trades, profit factor 1.02; 1,681 trades and 1.05 without the displacement rule), but which markets and years made money changed with every setting. No reliable edge.",
    },
    coded: [{ key: "extreme-order-block", note: "Trend pullback to where the move started: the closest coded version of this model." }],
  },
};

const breakerModel: Lesson = {
  id: "model-breaker",
  stage: "Entry models",
  name: "C · Breaker entry",
  tag: "Support that used to be resistance",
  bullets: [
    "After a sweep of a low and a close above the last swing high, the up-close candle at that high becomes a bullish breaker.",
    "You buy the first pullback into the breaker, with the stop under it.",
    "It's the same reversal as model A but the entry zone is the failed order block, not the FVG.",
  ],
  howToSpot: [
    "High → lower low that takes liquidity → close above the high.",
    "The breaker zone = the last up-close candle at that high.",
    "First pullback into the zone only.",
  ],
  mistake: "Taking a second or third retest. Each touch uses up the orders sitting there.",
  why: "Useful when the displacement leaves no clean FVG but the structure is obvious.",
  examples: [
    {
      title: "Long from the breaker",
      bars: BREAKER,
      range: [87.5, 108],
      steps: [
        {
          upTo: 4,
          caption: "1 · Liquidity. The swing high at 101, then a drop through the 97 low to 90: sellside taken.",
          draw: (g) => (
            <>
              <Level g={g} from={0} to={3.4} price={97} color={C.loss} dashed />
              <Tag g={g} bar={3} price={88.6} text="SSL TAKEN" color={C.loss} />
            </>
          ),
        },
        {
          upTo: 6,
          caption: "2 · Break. Bar 6 closes at 104 above the 101 high. The up-close candle at that high (bar 1, 98–101) is now a bullish breaker.",
          draw: (g) => (
            <>
              <Zone g={g} from={0.6} to={9.5} lo={BT.zone.bottom} hi={BT.zone.top} color={C.signal} opacity={0.18} />
              <Tag g={g} bar={0.6} price={102.6} text="BREAKER" color={C.signal} align="left" />
            </>
          ),
        },
        {
          upTo: 6,
          caption: `3 · Order. Buy limit at the zone's midpoint (${BT.entry}). Stop under the zone (${BT.stop}): risk ${BT.entry - BT.stop}. Target: the high the break made (${BT.target}).`,
          draw: (g) => (
            <>
              <Position g={g} from={6.5} to={9.5} entry={BT.entry} stop={BT.stop} target={BT.target} />
              <Tag g={g} bar={9.5} price={BT.stop - 0.6} text={`STOP ${BT.stop}`} color={C.loss} align="right" />
              <Tag g={g} bar={6.4} price={BT.target + 1.2} text={`TARGET ${BT.target}`} color={C.gain} align="right" />
            </>
          ),
        },
        {
          upTo: 7,
          caption: "4 · Fill. Bar 7 dips to 98, fills the order and holds above the stop.",
          draw: (g) => <Dot g={g} bar={7} price={98} color={C.paper} />,
        },
        {
          caption: "5 · Target. Bar 9 reaches 106: target hit for +2.75R.",
          draw: (g) => <Dot g={g} bar={9} price={106} color={C.gain} />,
        },
      ],
    },
  ],
  quiz: {
    q: "Where does the stop go on a bullish breaker entry?",
    options: ["Under the breaker zone", "Under the FVG", "At the entry price"],
    answer: 0,
    explain: "If price closes back below the breaker, the 'old resistance is new support' idea has failed.",
  },
  model: {
    idea: "A swing high fails after liquidity is taken below; the candle at that high flips to support and you buy its first retest.",
    rules: [
      { label: "Bias", text: "Higher-timeframe draw on liquidity in your direction." },
      { label: "Setup", text: "Swing high → lower low that sweeps an older low → body close above the swing high." },
      { label: "Zone", text: "The last up-close candle at the swing high, low to high." },
      { label: "Entry", text: "Limit at the zone's midpoint on the first pullback." },
      { label: "Stop", text: "Under the zone, with a small buffer." },
      { label: "Target", text: "The high made by the break, then the draw on liquidity." },
      { label: "Skip when", text: "It's a second retest, or the pullback closes below the zone's midpoint before reaching your order." },
    ],
    trade: { direction: "long", entry: BT.entry, stop: BT.stop, exits: [{ label: "Target · the break's high", price: BT.target, share: 1 }] },
    checklist: [
      "Liquidity was taken below before the break.",
      "A body closed above the swing high.",
      "This is the first pullback into the breaker.",
      "Target at least 2R away.",
    ],
    tested: {
      rows: [
        { market: "XAUUSD", trades: 637, winPct: 20, pf: 0.8, totalR: -124.3 },
        { market: "XAGUSD", trades: 641, winPct: 18, pf: 0.42, totalR: -553.4 },
        { market: "BTCUSD", trades: 589, winPct: 20, pf: 0.56, totalR: -323.5 },
        { market: "ETHUSD", trades: 532, winPct: 19, pf: 0.46, totalR: -397.6 },
        { market: "NDX100", trades: 605, winPct: 17, pf: 0.68, totalR: -188.4 },
        { market: "SPX500", trades: 642, winPct: 16, pf: 0.68, totalR: -218.4 },
        { market: "EURUSD", trades: 622, winPct: 19, pf: 0.58, totalR: -317.2 },
        { market: "GBPUSD", trades: 601, winPct: 18, pf: 0.54, totalR: -341.0 },
      ],
      verdict:
        "Lost clearly: 4,869 trades, profit factor 0.58, −0.51R a trade after costs and slightly negative even before them. The stop is one 15m candle wide, so costs take about 0.44R a trade. On 1h entries it still lost (1,383 trades, profit factor 0.78).",
    },
    coded: null,
  },
};

const exitModels: Lesson = {
  id: "exits",
  stage: "Exit models",
  name: "Exits & management",
  tag: "Where to take profit, when to get out",
  bullets: [
    "Plan the exit before the entry. Targets go at liquidity, because that's where price is drawn and where orders to close into are waiting.",
    "Internal liquidity (swing highs/lows inside the current range) makes the first target; external liquidity (the range's high/low, the draw) the final one.",
    "Three ways to manage what's left: partial + breakeven, trail behind structure, or exit early when the idea is invalidated.",
  ],
  howToSpot: [
    "TP1: the nearest swing high (longs) / low (shorts) price must clear.",
    "TP2: the draw on liquidity you used for the bias.",
    "Invalidation: a body close beyond the zone you entered from, or a CHoCH against you.",
  ],
  mistake: "Moving the stop to breakeven too early. Pullbacks into the entry zone are normal; give the trade until TP1 or a new BOS.",
  why: "The same entry can return −1R or +3.6R depending only on the exit. The comparison below uses the model A trade.",
  examples: [
    {
      title: "1 · Liquidity targets",
      bars: DAY,
      range: DAY_RANGE,
      steps: [
        {
          upTo: 15,
          caption: "You're long at 103.1 with the stop at 99 (risk 4.1). Where do you take profit? At liquidity, not at a round number.",
          draw: (g) => (
            <>
              <Position g={g} from={15} to={23.4} entry={T.entry} stop={T.stop} target={T.tp2} />
              <Tag g={g} bar={23.4} price={T.entry} text="ENTRY 103.1" color={C.paper} align="right" />
              <Tag g={g} bar={23.4} price={T.stop - 0.2} text="STOP 99" color={C.loss} align="right" />
            </>
          ),
        },
        {
          upTo: 15,
          caption: "TP1 = internal liquidity: the 112 swing high inside the range, where shorts' stops sit. +2.17R.",
          draw: (g) => (
            <>
              <Level g={g} from={12.5} to={23.4} price={T.tp1} color={C.gain} dashed />
              <Tag g={g} bar={12.3} price={T.tp1} text="TP1 112 · +2.17R" color={C.gain} align="right" />
            </>
          ),
        },
        {
          caption: "TP2 = external liquidity: the old high at 118, the draw on liquidity. +3.63R. Both are reached (bars 17 and 20).",
          draw: (g) => (
            <>
              <Level g={g} from={0} to={23.4} price={T.tp2} color={C.gain} dashed />
              <Tag g={g} bar={12.3} price={T.tp2} text="TP2 118 · +3.63R" color={C.gain} align="right" />
            </>
          ),
        },
      ],
    },
    {
      title: "2 · Partial + breakeven",
      bars: DAY,
      range: DAY_RANGE,
      steps: [
        {
          upTo: 17,
          caption: "At TP1 (bar 17), close half and move the stop on the rest to entry. From here the worst case is +1.09R: the half already banked.",
          draw: (g) => (
            <>
              <Position g={g} from={15} to={17} entry={T.entry} stop={T.stop} target={T.tp1} />
              <Level g={g} from={17} to={23.4} price={T.entry} color={C.paper} dashed />
              <Tag g={g} bar={23.4} price={T.entry} text="STOP → ENTRY" color={C.paper} align="right" />
              <Dot g={g} bar={17} price={T.tp1} color={C.gain} />
              <Tag g={g} bar={16.6} price={114.4} text="HALF OFF" color={C.gain} align="right" />
            </>
          ),
        },
        {
          caption: "The rest runs to TP2 at 118. Total: (2.17 + 3.63) ÷ 2 = +2.9R. The cost: if price had stopped at 112 and reversed, the runner would have earned 0.",
          draw: (g) => (
            <>
              <Dot g={g} bar={20} price={T.tp2} color={C.gain} />
              <Tag g={g} bar={19.6} price={120} text="REST AT TP2" color={C.gain} align="right" />
            </>
          ),
        },
      ],
    },
    {
      title: "3 · Trail behind structure",
      bars: DAY,
      range: DAY_RANGE,
      steps: [
        {
          upTo: 17,
          caption: "No fixed target. After each BOS, move the stop under the latest higher low. After bar 17's BOS, that's under bar 15's low (102.2).",
          draw: (g) => (
            <>
              <Level g={g} from={15} to={17} price={T.stop} color={C.loss} />
              <Level g={g} from={17} to={19} price={102} color={C.loss} />
              <Tag g={g} bar={17.2} price={100.6} text="STOP 102" color={C.loss} align="left" />
            </>
          ),
        },
        {
          upTo: 19,
          caption: "Bar 18 makes a higher low at 110.4 and bar 19 breaks above bar 18's high. Trail the stop to 110.2, just under it.",
          draw: (g) => (
            <>
              <Dot g={g} bar={18} price={L.higherLow} color={C.paper} />
              <Level g={g} from={19} to={23.4} price={T.trailExit} color={C.loss} />
              <Tag g={g} bar={23.4} price={107.8} text="STOP 110.2" color={C.loss} align="right" />
            </>
          ),
        },
        {
          caption: "Bar 22's CHoCH hits 110.2: out at +1.73R. Trailing gave back more than a target at the draw here, but it's the method that catches the trend that never stops.",
          draw: (g) => <Dot g={g} bar={22} price={T.trailExit} color={C.loss} />,
        },
      ],
    },
    {
      title: "4 · Get out early",
      bars: DAY,
      range: DAY_RANGE,
      steps: [
        {
          upTo: 14,
          caption: "Before the fill: if a candle body closes below the FVG's bottom (101.8), the gap failed. Cancel the order; don't wait for price to come to you.",
          draw: (g) => (
            <>
              <Zone g={g} from={10} to={15.4} lo={L.fvg.bottom} hi={L.fvg.top} color={C.funding} opacity={0.25} />
              <Level g={g} from={10} to={23.4} price={L.fvg.bottom} color={C.loss} dashed />
              <Tag g={g} bar={23.4} price={L.fvg.bottom + 0.3} text="CANCEL: BODY < 101.8" color={C.loss} align="right" />
            </>
          ),
        },
        {
          upTo: 16,
          caption: "After the fill: if a body closes below the displacement candle's low (99.4), the move that justified the trade has been undone. Close at market instead of waiting for the stop.",
          draw: (g) => (
            <>
              <Level g={g} from={11} to={23.4} price={99.4} color={C.loss} dashed />
              <Tag g={g} bar={23.4} price={98.2} text="EXIT: BODY < 99.4" color={C.loss} align="right" />
            </>
          ),
        },
        {
          caption: "Time stop: if TP1 isn't reached by the end of the killzone, close or cut the position. Setups that work tend to work quickly; ones that drift tend to fail. Be flat or protected before high-impact news.",
          draw: (g) => (
            <>
              <VLine g={g} at={21.5} color={C.mist} />
              <Tag g={g} bar={21.4} price={106} text="KILLZONE ENDS" color={C.mist} align="right" />
            </>
          ),
        },
      ],
    },
  ],
  extra: "exits",
  quiz: {
    q: "You're long. Price reaches halfway to TP1, then pulls back into your FVG without closing below it. What do you do?",
    options: ["Move the stop to breakeven now", "Nothing: the idea is intact until a body closes below the gap or TP1 is hit", "Close the trade"],
    answer: 1,
    explain: "A pullback into the entry zone is normal. Breakeven before TP1 turns many winners into scratches.",
  },
};

export const MODEL_LESSONS: Lesson[] = [sweepMssFvg, oteContinuation, breakerModel, exitModels];
