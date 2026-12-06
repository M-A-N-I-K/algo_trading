// The concept lessons, in learning order. Every annotation is drawn from the
// named levels in ./data, which data.test.ts checks against the candles.

import { Arrow, Band, C, Dot, Level, Tag, TopTag, Zone, type Example } from "./chart";
import {
  BEARISH_DISPLACEMENT, BEARISH_FVG, BEARISH_OB, BREAKER, DAY, DAY_LEG, DAY_LEVELS as L, DEALING_RANGE, EQUAL_HIGHS,
  INDUCEMENT, MARKET_STRUCTURE, POWER_OF_THREE, PREMIUM_SHORT, SHORT_LEG, fvgCE, retrace, retraceUp,
} from "./data";
import type { Lesson } from "./types";

const EQ = Math.round(retrace(DAY_LEG, 0.5) * 100) / 100; // 104.3
const OTE_TOP = Math.round(retrace(DAY_LEG, 0.62) * 100) / 100; // 102.45
const OTE_BOT = Math.round(retrace(DAY_LEG, 0.79) * 100) / 100; // 99.83
const S_EQ = retraceUp(SHORT_LEG, 0.5); // 114.5
const S_OTE_LO = Math.round(retraceUp(SHORT_LEG, 0.62) * 100) / 100; // 118.22
const S_OTE_HI = Math.round(retraceUp(SHORT_LEG, 0.79) * 100) / 100; // 123.49
const DAY_RANGE: [number, number] = [94.5, 120.5];

const structureExamples: Example[] = [
  {
    title: "Downtrend that turns",
    bars: MARKET_STRUCTURE,
    range: [89, 120],
    steps: [
      {
        upTo: 5,
        caption: "A swing low is a candle whose low is lower than the candles on both sides; a swing high is the reverse. Bar 2 is a swing low at 107, bar 4 a swing high at 115. You only know a swing is confirmed once the next candle has closed.",
        draw: (g) => (
          <>
            <Dot g={g} bar={2} price={107} color={C.signal} />
            <Tag g={g} bar={2} price={104.6} text="SWING LOW 107" color={C.signal} />
            <Dot g={g} bar={4} price={115} color={C.signal} />
            <Tag g={g} bar={4} price={117.6} text="SWING HIGH 115" color={C.signal} />
          </>
        ),
      },
      {
        upTo: 6,
        caption: "Bar 6 closes at 102, below the 107 swing low. A close beyond a swing point in the trend's direction is a break of structure (BOS): the downtrend continues.",
        draw: (g) => (
          <>
            <Level g={g} from={2} to={6.4} price={107} color={C.signal} />
            <Tag g={g} bar={6} price={98.4} text="BOS" color={C.signal} />
          </>
        ),
      },
      {
        upTo: 10,
        caption: "Price bounces to a lower high at 109 (bar 8), then bar 10 closes at 94, under the 101 low: a second BOS. Lower highs and lower lows: a downtrend.",
        draw: (g) => (
          <>
            <Dot g={g} bar={8} price={109} color={C.signal} />
            <Tag g={g} bar={8} price={111.6} text="LOWER HIGH" color={C.signal} />
            <Level g={g} from={6} to={10.4} price={101} color={C.signal} />
            <Tag g={g} bar={10} price={90.6} text="BOS" color={C.signal} />
          </>
        ),
      },
      {
        upTo: 14,
        caption: "Bar 13 only reaches the 109 lower high; bar 14 closes above it at 112. A close through a swing point against the trend is a change of character (CHoCH): the first warning the downtrend is ending.",
        draw: (g) => (
          <>
            <Level g={g} from={8} to={14.4} price={109} color={C.fees} />
            <Tag g={g} bar={11.6} price={111.4} text="CHoCH" color={C.fees} />
          </>
        ),
      },
      {
        caption: "One CHoCH is not an uptrend yet. Wait for a higher low and a BOS above the CHoCH high before you treat the trend as up.",
        draw: (g) => <Tag g={g} bar={15.4} price={118.6} text="NEXT: HIGHER LOW + BOS" color={C.mist} align="right" />,
      },
    ],
  },
  {
    title: "On a full day",
    bars: DAY,
    range: DAY_RANGE,
    steps: [
      {
        upTo: 9,
        caption: "After the fall from 118, price goes sideways. The swing that matters is the lower high at 105 (bar 8): a close above it would shift structure up.",
        draw: (g) => (
          <>
            <Level g={g} from={8} to={11.5} price={L.lowerHigh} color={C.signal} dashed />
            <Tag g={g} bar={8} price={107.4} text="LOWER HIGH 105" color={C.signal} />
          </>
        ),
      },
      {
        upTo: 11,
        caption: "Bar 11 closes at 106, above 105, straight after a sweep of the lows. That close is a market structure shift (MSS): a CHoCH made with force.",
        draw: (g) => <Tag g={g} bar={12.2} price={97.4} text="MSS" color={C.signal} />,
      },
      {
        upTo: 17,
        caption: "The pullback holds above the sweep low, and bar 17 closes above the 112 swing high: a BOS. The new uptrend is confirmed.",
        draw: (g) => (
          <>
            <Level g={g} from={13} to={17.4} price={L.swingHigh} color={C.signal} />
            <Tag g={g} bar={17} price={115.5} text="BOS" color={C.signal} />
          </>
        ),
      },
      {
        caption: "After running the old high, bar 22 closes under the 110.4 higher low: a bearish CHoCH. The up-move is over for now.",
        draw: (g) => (
          <>
            <Dot g={g} bar={18} price={L.higherLow} color={C.fees} />
            <Level g={g} from={18} to={22.4} price={L.higherLow} color={C.fees} />
            <Tag g={g} bar={22} price={107.2} text="CHoCH" color={C.fees} />
          </>
        ),
      },
    ],
  },
];

export const CONCEPT_LESSONS: Lesson[] = [
  {
    id: "structure",
    stage: "Foundations",
    name: "Market Structure",
    tag: "Swings, BOS & CHoCH",
    bullets: [
      "Swing high: a candle with a lower high on each side. Swing low: a lower low than the candles on each side. Every other concept is measured from these points.",
      "Break of structure (BOS): a candle body closes beyond the last swing in the trend's direction. The trend continues.",
      "Change of character (CHoCH): a close beyond the last swing against the trend. A market structure shift (MSS) is a CHoCH made by a strong, fast move.",
    ],
    howToSpot: [
      "Mark the latest confirmed swing high and swing low before anything else.",
      "Count only a candle close beyond the level. A wick through it is a sweep (next lesson), not a break.",
      "After a CHoCH, wait for a BOS in the new direction before trusting it.",
    ],
    mistake: "Calling every small wiggle a CHoCH. Use the swings that are obvious on your chart, not every 1-candle pivot.",
    why: "Structure tells you the trend. Every entry model in this course trades with the structure on the entry chart.",
    examples: structureExamples,
    quiz: {
      q: "In an uptrend, a candle wicks below the last swing low but closes back above it. What is it?",
      options: ["A CHoCH: the trend has turned down", "A sweep of the low, not a break: no close beyond it", "A BOS: the uptrend continues"],
      answer: 1,
      explain: "Structure breaks need a close beyond the level. A wick through and a close back inside is a liquidity sweep, which is often the start of a move the other way.",
    },
  },
  {
    id: "liquidity",
    stage: "Foundations",
    name: "Liquidity",
    tag: "Resting stops, BSL, SSL & sweeps",
    bullets: [
      "Stop-losses and breakout orders cluster just beyond obvious highs and lows. That pool of resting orders is liquidity.",
      "Buyside liquidity (BSL): buy-stops above highs. Sellside liquidity (SSL): sell-stops below lows. Equal highs or equal lows hold the most.",
      "A sweep (stop hunt): price trades through the level, fills the stops, then closes back inside. Large players use those stops to fill their own orders.",
    ],
    howToSpot: [
      "Find equal highs / equal lows and old untouched highs and lows near price.",
      "A sweep shows as a wick beyond the level with the candle closing back inside.",
      "The edge is in the reaction after the sweep, not in guessing the exact wick.",
    ],
    mistake: "Putting your own stop exactly at the obvious level, where everyone else's is. Put it beyond the level and size the trade down to fit.",
    why: "It explains why your stop gets hit just before price goes your way, and it gives every trade a target: the next pool.",
    examples: [
      {
        title: "Both pools on one day",
        bars: DAY,
        range: DAY_RANGE,
        recolor: { [L.sweepBar]: C.fees },
        steps: [
          {
            upTo: 3,
            caption: "Every old high has buy-stops above it: shorts' stop-losses and breakout traders' buy orders. This pool above 118 is buyside liquidity (BSL).",
            draw: (g) => (
              <>
                <Level g={g} from={0} to={23.4} price={L.oldHigh} color={C.signal} dashed />
                <Tag g={g} bar={1} price={119.6} text="BSL 118" color={C.signal} align="left" />
              </>
            ),
          },
          {
            upTo: 9,
            caption: "Two lows at nearly the same price (99 and 99.05): equal lows. Longs' sell-stops pile up under them: sellside liquidity (SSL). The more obvious the level, the more stops.",
            draw: (g) => (
              <>
                <Level g={g} from={4} to={10.5} price={99} color={C.fees} dashed />
                <Dot g={g} bar={4} price={99} color={C.fees} />
                <Dot g={g} bar={7} price={99.05} color={C.fees} />
                <Tag g={g} bar={5.5} price={97.3} text="EQUAL LOWS = SSL" color={C.fees} />
              </>
            ),
          },
          {
            upTo: 10,
            caption: "Bar 10 dips to 96.6, triggers those stops, then closes back above 99. That is a sweep: the stops were the orders big buyers needed.",
            draw: (g) => (
              <>
                <Dot g={g} bar={10} price={L.sweepLow} color={C.fees} />
                <Tag g={g} bar={11} price={95.6} text="SWEEP" color={C.fees} align="left" />
              </>
            ),
          },
          {
            caption: "Bar 20 runs above 118 and closes back under it: the buyside pool is taken too. Price moves from one pool of liquidity to the next.",
            draw: (g) => (
              <>
                <Dot g={g} bar={20} price={118.7} color={C.signal} />
                <Tag g={g} bar={19.6} price={120.2} text="BSL TAKEN" color={C.signal} align="right" />
              </>
            ),
          },
        ],
      },
      {
        title: "Sweep of equal highs",
        bars: EQUAL_HIGHS,
        range: [89, 109],
        recolor: { 6: C.fees },
        steps: [
          {
            upTo: 5,
            caption: "Highs at 104 and 104.2: equal highs. Buy-stops sit just above them.",
            draw: (g) => (
              <>
                <Level g={g} from={1.6} to={6.4} price={104.1} color={C.fees} dashed />
                <Tag g={g} bar={3} price={105.8} text="EQUAL HIGHS" color={C.fees} />
              </>
            ),
          },
          {
            upTo: 6,
            caption: "Bar 6 spikes to 107 and closes at 101, back inside: the buy-stops are taken and price is rejected.",
            draw: (g) => (
              <>
                <Dot g={g} bar={6} price={107} color={C.fees} />
                <Tag g={g} bar={6} price={108.5} text="SWEEP" color={C.fees} />
              </>
            ),
          },
          {
            caption: "Then the real move, down. A sweep of highs often comes before a drop; a sweep of lows before a rally.",
            draw: (g) => <Arrow g={g} from={[6.6, 100.5]} to={[9, 92]} color={C.loss} />,
          },
        ],
      },
    ],
    quiz: {
      q: "Where does sellside liquidity rest?",
      options: ["Above old highs", "Below old lows and equal lows", "Inside fair value gaps"],
      answer: 1,
      explain: "Sell-stops (longs' stop-losses) sit below lows. Buyside liquidity sits above highs.",
    },
  },
  {
    id: "displacement",
    stage: "Foundations",
    name: "Displacement",
    tag: "The move that proves it's real",
    bullets: [
      "Displacement is a fast, strong move: several candles in one direction, large bodies, little overlap.",
      "It shows real orders hitting the market. Zones (order blocks, FVGs) only count if a displacement left them.",
      "Real displacement breaks structure and usually leaves a fair value gap behind.",
    ],
    howToSpot: [
      "2–3 same-direction candles, each clearly larger than the candles before them.",
      "Bodies, not wicks: the closes are near the candles' extremes.",
      "It closes through a swing point (BOS or MSS) and leaves a gap.",
    ],
    mistake: "Treating one long wick as displacement. Displacement is in the closes of several candles, not in a single spike.",
    why: "It's the filter that separates zones worth trading from zones price will ignore.",
    examples: [
      {
        title: "Bullish displacement",
        bars: DAY,
        range: DAY_RANGE,
        steps: [
          {
            upTo: 10,
            caption: "Before the move: small candles that overlap each other. That's normal two-way trading, noise.",
            draw: (g) => (
              <>
                <Zone g={g} from={2.6} to={9.4} lo={99} hi={106.2} color={C.mist} opacity={0.12} />
                <Tag g={g} bar={6.3} price={108.3} text="OVERLAP = NOISE" color={C.mist} />
              </>
            ),
          },
          {
            upTo: 13,
            caption: "Bars 11–13: three big candles up, each closing near its high, much larger than the range candles. That's displacement.",
            draw: (g) => (
              <>
                <Zone g={g} from={10.6} to={13.4} lo={99.4} hi={112} color={C.signal} opacity={0.1} />
                <Tag g={g} bar={12} price={114} text="DISPLACEMENT" color={C.signal} />
              </>
            ),
          },
          {
            upTo: 13,
            caption: "Proof it's real: it closed above the 105 lower high (a structure shift) and left a fair value gap between bars 10 and 12 (next lesson).",
            draw: (g) => (
              <>
                <Zone g={g} from={10} to={12.4} lo={L.fvg.bottom} hi={L.fvg.top} color={C.funding} opacity={0.32} />
                <Tag g={g} bar={12.7} price={102.4} text="FVG" color={C.funding} align="left" />
              </>
            ),
          },
        ],
      },
      {
        title: "Bearish displacement",
        bars: BEARISH_DISPLACEMENT,
        range: [84, 113],
        steps: [
          { upTo: 2, caption: "Three small candles drifting lower: no conviction yet." },
          {
            upTo: 5,
            caption: "Bars 3–5: three large red candles, closing near their lows. Sellers took control.",
            draw: (g) => (
              <>
                <Zone g={g} from={2.6} to={5.4} lo={88} hi={107.5} color={C.signal} opacity={0.1} />
                <Tag g={g} bar={4} price={109.6} text="DISPLACEMENT" color={C.signal} />
              </>
            ),
          },
          {
            caption: "It left two fair value gaps, 100–106 and 94–98: prices that traded only one way and that price often revisits.",
            draw: (g) => (
              <>
                <Zone g={g} from={2} to={6.4} lo={100} hi={106} color={C.funding} opacity={0.28} />
                <Zone g={g} from={3} to={6.4} lo={94} hi={98} color={C.funding} opacity={0.28} />
                <Tag g={g} bar={6.6} price={103} text="FVG" color={C.funding} align="left" />
                <Tag g={g} bar={6.6} price={96} text="FVG" color={C.funding} align="left" />
              </>
            ),
          },
        ],
      },
    ],
    quiz: {
      q: "Which of these is displacement?",
      options: ["One candle with a long wick up", "Three large candles closing near their highs, breaking a swing high", "Ten small candles drifting up"],
      answer: 1,
      explain: "Displacement is several strong closes in one direction that break structure. A wick is rejection, and a slow drift is not urgent buying.",
    },
  },
  {
    id: "fvg",
    stage: "Zones",
    name: "Fair Value Gaps",
    tag: "The 3-candle imbalance",
    bullets: [
      "Fair value gap (FVG): in three candles, candle 1's wick and candle 3's wick don't overlap. Only candle 2 traded those prices.",
      "Bullish FVG: candle 1's high is below candle 3's low. Bearish FVG: candle 1's low is above candle 3's high.",
      "The midpoint is called consequent encroachment (CE). Price often returns to the gap, and a gap that holds acts as support (bullish) or resistance (bearish).",
    ],
    howToSpot: [
      "Look only inside displacement legs: gaps in slow, choppy price are noise.",
      "Draw the gap from candle 1's wick to candle 3's wick and extend it right.",
      "A gap that also sits in discount (longs) or premium (shorts) is stronger.",
    ],
    mistake: "Expecting every gap to fill completely. Many only reach the top or the CE. And a candle body closing through the far side means the gap failed.",
    why: "It's the most precise entry zone in the models: tight, objective, and left by the move you want to join.",
    examples: [
      {
        title: "Bullish FVG",
        bars: DAY,
        range: DAY_RANGE,
        steps: [
          {
            upTo: 12,
            caption: "Look at bars 10, 11 and 12. Candle 1's high is 101.8; candle 3's low is 104.4. Between them only candle 2 traded: a one-way gap.",
            draw: (g) => (
              <>
                <Dot g={g} bar={10} price={L.fvg.bottom} color={C.funding} />
                <Dot g={g} bar={12} price={L.fvg.top} color={C.funding} />
                <Level g={g} from={10} to={17} price={L.fvg.bottom} color={C.funding} dashed />
                <Level g={g} from={12} to={17} price={L.fvg.top} color={C.funding} dashed />
                <Tag g={g} bar={17.3} price={L.fvg.top + 0.3} text="C3 LOW 104.4" color={C.funding} align="left" />
                <Tag g={g} bar={17.3} price={L.fvg.bottom - 0.3} text="C1 HIGH 101.8" color={C.funding} align="left" />
              </>
            ),
          },
          {
            upTo: 12,
            caption: "That gap is a bullish fair value gap. Shade it and extend it to the right: it's where price may come back to.",
            draw: (g) => (
              <>
                <Zone g={g} from={10} to={17} lo={L.fvg.bottom} hi={L.fvg.top} color={C.funding} opacity={0.3} />
                <Tag g={g} bar={11.6} price={97.9} text="FVG" color={C.funding} />
              </>
            ),
          },
          {
            upTo: 15,
            caption: "Bar 15 returns, trades through the midpoint (103.1, the CE) and closes at 104.6, back above the gap. Buyers defended it.",
            draw: (g) => (
              <>
                <Level g={g} from={10} to={17} price={fvgCE} color={C.paper} dashed />
                <Tag g={g} bar={23.4} price={fvgCE} text="CE 103.1" color={C.paper} align="right" />
                <Dot g={g} bar={15} price={102.2} color={C.paper} />
              </>
            ),
          },
          {
            caption: "From there price runs to 118. Had a candle body closed below 101.8 (the gap's bottom), the gap would have failed and the long idea with it.",
            draw: (g) => <Arrow g={g} from={[15.6, 105.5]} to={[19.8, 117.6]} color={C.gain} />,
          },
        ],
      },
      {
        title: "Bearish FVG",
        bars: BEARISH_FVG,
        range: [93, 111],
        steps: [
          {
            upTo: 2,
            caption: "Candle 1's low (107) is above candle 3's high (100): a 7-point bearish gap price fell through.",
            draw: (g) => (
              <>
                <Zone g={g} from={0} to={5.4} lo={100} hi={107} color={C.funding} opacity={0.3} />
                <Tag g={g} bar={4} price={108.6} text="BEARISH FVG" color={C.funding} />
              </>
            ),
          },
          {
            upTo: 4,
            caption: "Bar 4 rallies to 103, into the gap but short of its midpoint (103.5), and fails.",
            draw: (g) => (
              <>
                <Level g={g} from={0} to={5.4} price={103.5} color={C.paper} dashed />
                <Tag g={g} bar={5.4} price={105.2} text="CE 103.5" color={C.paper} align="right" />
                <Dot g={g} bar={4} price={103} color={C.paper} />
              </>
            ),
          },
          {
            caption: "Bar 5 drops: the gap acted as resistance. Shorts sell into bearish gaps; longs buy into bullish ones.",
            draw: (g) => <Arrow g={g} from={[4.6, 101]} to={[5.3, 95.8]} color={C.loss} />,
          },
        ],
      },
    ],
    quiz: {
      q: "Candle 1 high = 50, candle 2 is a big green candle, candle 3 low = 53. What is the bullish FVG?",
      options: ["50 to 53", "Candle 2's whole range", "There is no gap"],
      answer: 0,
      explain: "A bullish FVG runs from candle 1's high to candle 3's low, here 50–53. Its midpoint (CE) is 51.5.",
    },
  },
  {
    id: "order-blocks",
    stage: "Zones",
    name: "Order Blocks",
    tag: "Where the move started",
    bullets: [
      "Bullish order block (OB): the last down-close candle before a displacement up. Bearish OB: the last up-close candle before a displacement down.",
      "The zone runs from that candle's open to its extreme wick (low for bullish, high for bearish). Its midpoint is the mean threshold.",
      "Price often returns to it. A bullish OB should not see a candle close below its mean threshold.",
    ],
    howToSpot: [
      "Find the displacement first, then walk back to the last opposite-colour candle.",
      "The best OBs swept liquidity, caused a BOS/MSS, and left an FVG.",
      "Only the first return to it is the high-probability one.",
    ],
    mistake: "Marking every red candle as an order block. Only the one directly before a real displacement counts.",
    why: "It marks where big orders entered. Its low (or high) is a natural, logical stop location.",
    examples: [
      {
        title: "Bullish OB",
        bars: DAY,
        range: DAY_RANGE,
        steps: [
          {
            upTo: 13,
            caption: "Start from the displacement (bars 11–13), then walk back to the last down-close candle before it: bar 10, the sweep candle.",
            draw: (g) => (
              <>
                <Zone g={g} from={10.6} to={13.4} lo={99.4} hi={112} color={C.signal} opacity={0.08} />
                <Tag g={g} bar={10} price={95.1} text="LAST DOWN CANDLE" color={C.fees} />
              </>
            ),
          },
          {
            upTo: 13,
            caption: "The OB runs from its open (101.4) to its low (96.6). The midpoint, 99, is the mean threshold.",
            draw: (g) => (
              <>
                <Zone g={g} from={9.6} to={23.4} lo={L.sweepLow} hi={101.4} color={C.fees} opacity={0.16} />
                <Level g={g} from={9.6} to={23.4} price={99} color={C.fees} dashed />
                <Tag g={g} bar={19.5} price={100.3} text="BULLISH OB" color={C.fees} />
                <Tag g={g} bar={19.5} price={97.6} text="MEAN THRESHOLD 99" color={C.fees} />
              </>
            ),
          },
          {
            upTo: 15,
            caption: "A strong OB: it swept the equal lows, caused the MSS and left an FVG. Price returned to the FVG just above it and never needed the OB itself. Its low became the line in the sand for longs.",
            draw: (g) => (
              <>
                <Zone g={g} from={10} to={16} lo={L.fvg.bottom} hi={L.fvg.top} color={C.funding} opacity={0.22} />
                <Dot g={g} bar={15} price={102.2} color={C.paper} />
              </>
            ),
          },
        ],
      },
      {
        title: "Bearish OB retest",
        bars: BEARISH_OB,
        range: [82, 101],
        steps: [
          {
            upTo: 3,
            caption: "Bar 2 is the last up-close candle before the drop: the bearish OB. Zone: its open (97.5) to its high (99).",
            draw: (g) => (
              <>
                <Zone g={g} from={1.6} to={9.5} lo={97.5} hi={99} color={C.fees} opacity={0.22} />
                <Tag g={g} bar={0} price={100.4} text="BEARISH OB" color={C.fees} align="left" />
              </>
            ),
          },
          {
            upTo: 8,
            caption: "Six bars later price rallies back into the zone (high 98.5) and stalls.",
            draw: (g) => (
              <>
                <Dot g={g} bar={8} price={98.5} color={C.fees} />
                <Tag g={g} bar={6.5} price={100.4} text="RETEST" color={C.fees} />
              </>
            ),
          },
          {
            caption: "And it is rejected: sellers defend the level where the drop began.",
            draw: (g) => <Arrow g={g} from={[8.6, 96.5]} to={[9.3, 91]} color={C.loss} />,
          },
        ],
      },
    ],
    quiz: {
      q: "Price displaces down hard. Which candle is the bearish order block?",
      options: ["The first big red candle of the drop", "The last green (up-close) candle before the drop", "The lowest candle of the drop"],
      answer: 1,
      explain: "A bearish OB is the last up-close candle before the bearish displacement. Its open-to-high is the zone.",
    },
  },
  {
    id: "breakers",
    stage: "Zones",
    name: "Breaker Blocks",
    tag: "A failed order block that flips",
    bullets: [
      "A breaker is an order block that failed: price closed straight through it after taking liquidity on the other side.",
      "Bullish breaker: a swing high, a lower low that sweeps an old low, then a close above the swing high. The up-close candle at that swing high becomes support.",
      "Old resistance becomes new support (and the reverse for a bearish breaker).",
    ],
    howToSpot: [
      "Sequence: high → lower low (liquidity taken) → close above the high.",
      "The breaker is the last up-close candle at that high (for a bullish breaker).",
      "Enter on the first pullback into it, stop under it.",
    ],
    mistake: "Trading the broken zone as the original order block (short from it) after it has already failed.",
    why: "It's the cleanest way to read 'support became resistance' with a rule for which candle and why.",
    examples: [
      {
        title: "Bullish breaker",
        bars: BREAKER,
        range: [87.5, 108],
        steps: [
          {
            upTo: 2,
            caption: "Bar 1 is the last up-close candle at a swing high (101). Normally that's a bearish order block.",
            draw: (g) => (
              <>
                <Zone g={g} from={0.6} to={9.5} lo={98} hi={101} color={C.fees} opacity={0.15} />
                <Tag g={g} bar={0.6} price={102.6} text="BEARISH OB" color={C.fees} align="left" />
              </>
            ),
          },
          {
            upTo: 4,
            caption: "Price drops through the old low (97) to 90: the sellside is taken.",
            draw: (g) => (
              <>
                <Level g={g} from={0} to={3.4} price={97} color={C.loss} dashed />
                <Dot g={g} bar={3} price={90} color={C.loss} />
                <Tag g={g} bar={3} price={88.6} text="SSL TAKEN" color={C.loss} />
              </>
            ),
          },
          {
            upTo: 6,
            caption: "Bar 6 closes at 104, above the order block's high. The OB failed: it's now a bullish breaker. Old resistance, new support.",
            draw: (g) => <Tag g={g} bar={6} price={106.8} text="OB FAILED = BREAKER" color={C.signal} />,
          },
          {
            upTo: 7,
            caption: "Bar 7 pulls back into the breaker (low 98) and holds. That's the long entry.",
            draw: (g) => (
              <>
                <Dot g={g} bar={7} price={98} color={C.gain} />
                <Tag g={g} bar={7} price={96.3} text="RETEST HOLDS" color={C.gain} />
              </>
            ),
          },
          { caption: "Price rallies to new highs.", draw: (g) => <Arrow g={g} from={[7.6, 101]} to={[9, 105.6]} color={C.gain} /> },
        ],
      },
    ],
    quiz: {
      q: "What must happen before a bearish order block becomes a bullish breaker?",
      options: ["Price touches it twice", "Price sweeps a low, then closes above the OB", "Price forms an FVG inside it"],
      answer: 1,
      explain: "The OB has to fail: liquidity is taken on the other side, then a close through the OB. Only then does it flip.",
    },
  },
  {
    id: "premium-discount",
    stage: "Zones",
    name: "Premium, Discount & OTE",
    tag: "Buy cheap, sell expensive",
    bullets: [
      "Draw a Fibonacci from the leg's low to its high. Above 50% (equilibrium) is premium, below is discount.",
      "In an uptrend, buy only in discount. In a downtrend, sell only in premium.",
      "Optimal Trade Entry (OTE): the 62%–79% retracement, with 70.5% as the 'sweet spot'.",
    ],
    howToSpot: [
      "Use the leg that broke structure: for a long, from the sweep low to the high that made the BOS.",
      "Keep the anchors fixed until the leg is invalidated.",
      "Look for an FVG or OB inside the OTE: that overlap is your entry zone.",
    ],
    mistake: "Re-drawing the Fibonacci every few candles until it fits. Anchor once, on the leg you're trading.",
    why: "It stops you buying the top of a move. The exact Fib numbers are the weakest part of ICT: use the zone, not the decimal.",
    examples: [
      {
        title: "Long from discount",
        bars: DAY,
        range: DAY_RANGE,
        steps: [
          {
            upTo: 13,
            caption: "Measure the leg that shifted structure: from the sweep low (96.6) to the swing high (112).",
            draw: (g) => (
              <>
                <Level g={g} from={10} to={23.4} price={DAY_LEG.high} color={C.mist} dashed />
                <Level g={g} from={10} to={23.4} price={DAY_LEG.low} color={C.mist} dashed />
                <Tag g={g} bar={13.6} price={113.3} text="HIGH 112" color={C.mist} align="left" />
                <Tag g={g} bar={11} price={95.2} text="LOW 96.6" color={C.mist} align="left" />
              </>
            ),
          },
          {
            upTo: 13,
            caption: `Halfway is equilibrium (${EQ}). Above it is premium, expensive: no longs there. Below it is discount, cheap: where you look to buy in an uptrend.`,
            draw: (g) => (
              <>
                <Zone g={g} from={10} to={23.4} lo={EQ} hi={DAY_LEG.high} color={C.loss} opacity={0.07} />
                <Zone g={g} from={10} to={23.4} lo={DAY_LEG.low} hi={EQ} color={C.gain} opacity={0.07} />
                <Tag g={g} bar={23.4} price={106.4} text="PREMIUM" color={C.loss} align="right" />
                <Tag g={g} bar={23.4} price={104.3} text={`EQ ${EQ}`} color={C.mist} align="right" />
                <Tag g={g} bar={23.4} price={102.2} text="DISCOUNT" color={C.gain} align="right" />
              </>
            ),
          },
          {
            upTo: 13,
            caption: `Inside discount, the 62%–79% retracement is the OTE: ${OTE_TOP} down to ${OTE_BOT}.`,
            draw: (g) => (
              <>
                <Zone g={g} from={10} to={18} lo={OTE_BOT} hi={OTE_TOP} color={C.signal} opacity={0.26} />
                <Tag g={g} bar={13.4} price={100.9} text="OTE 62-79%" color={C.signal} align="left" />
              </>
            ),
          },
          {
            upTo: 15,
            caption: "Bar 15 dips to 102.2, inside both the OTE and the FVG, and closes back up. Two reasons to buy at the same price: confluence.",
            draw: (g) => <Dot g={g} bar={15} price={102.2} color={C.paper} />,
          },
        ],
      },
      {
        title: "Short from premium",
        bars: PREMIUM_SHORT,
        range: [95, 132],
        steps: [
          {
            upTo: 4,
            caption: "A down leg from 130 to 99. For shorts, measure it from the high to the low.",
            draw: (g) => (
              <>
                <Level g={g} from={0} to={11.4} price={SHORT_LEG.high} color={C.mist} dashed />
                <Level g={g} from={0} to={11.4} price={SHORT_LEG.low} color={C.mist} dashed />
              </>
            ),
          },
          {
            upTo: 6,
            caption: "Equilibrium is 114.5. Above it is premium: the only place to sell in this downtrend.",
            draw: (g) => (
              <>
                <Zone g={g} from={0} to={11.4} lo={S_EQ} hi={SHORT_LEG.high} color={C.loss} opacity={0.07} />
                <Zone g={g} from={0} to={11.4} lo={SHORT_LEG.low} hi={S_EQ} color={C.gain} opacity={0.07} />
                <Tag g={g} bar={11.4} price={127} text="PREMIUM" color={C.loss} align="right" />
                <Tag g={g} bar={2.4} price={100.6} text="DISCOUNT" color={C.gain} />
              </>
            ),
          },
          {
            upTo: 8,
            caption: `The OTE for a short is ${S_OTE_LO}–${S_OTE_HI}. Bar 8 rallies to 123, into it, and the next candles fall to 97.`,
            draw: (g) => (
              <>
                <Zone g={g} from={4} to={11.4} lo={S_OTE_LO} hi={S_OTE_HI} color={C.signal} opacity={0.28} />
                <Tag g={g} bar={11.4} price={120.9} text="OTE" color={C.signal} align="right" />
                <Dot g={g} bar={8} price={123} color={C.paper} />
              </>
            ),
          },
          { caption: "The drop reaches the leg's low and sweeps it. The full trade with stop and target is entry model B.", draw: (g) => <Arrow g={g} from={[8.6, 121]} to={[11, 98]} color={C.loss} /> },
        ],
      },
    ],
    quiz: {
      q: "A bullish leg runs from 100 to 120. Where is the OTE?",
      options: ["110–115", "104.2–107.6", "120–124"],
      answer: 1,
      explain: "62% retracement = 120 − 0.62 × 20 = 107.6; 79% = 120 − 0.79 × 20 = 104.2. Equilibrium is 110.",
    },
  },
  {
    id: "inducement",
    stage: "Context",
    name: "Inducement",
    tag: "The trap before the real sweep",
    bullets: [
      "Inducement (IDM): a small, recent swing that sits in front of the real liquidity. It baits early entries.",
      "Price often takes the inducement first (early traders stopped out), then sweeps the real, older pool before reversing.",
      "Spotting it keeps you from entering one sweep too early.",
    ],
    howToSpot: [
      "A minor swing low (or high) just in front of a bigger, older, more obvious one.",
      "If price breaks the minor level without any reaction, it was inducement.",
      "Treat an entry as valid only once the real pool is taken.",
    ],
    mistake: "Buying the first sweep. If a bigger pool sits just below, the first sweep is usually the trap.",
    why: "It explains why 'perfect' sweep setups sometimes fail at once: there was a second, bigger pool below.",
    examples: [
      {
        title: "Two-stage sweep",
        bars: INDUCEMENT,
        range: [87, 108],
        recolor: { 7: C.fees, 8: C.fees },
        steps: [
          {
            upTo: 4,
            caption: "The real liquidity: the old, obvious low at 90 (bar 0).",
            draw: (g) => (
              <>
                <Level g={g} from={0} to={10.4} price={90} color={C.loss} />
                <Tag g={g} bar={1.4} price={88.3} text="SSL 90 (REAL)" color={C.loss} align="left" />
              </>
            ),
          },
          {
            upTo: 6,
            caption: "Price rallies and leaves a small swing low at 99 (bar 5). Early buyers put their stops under it: that's inducement, bait in front of the real pool.",
            draw: (g) => (
              <>
                <Level g={g} from={5} to={7.4} price={99} color={C.fees} dashed />
                <Dot g={g} bar={5} price={99} color={C.fees} />
                <Tag g={g} bar={4.6} price={97.4} text="IDM 99" color={C.fees} align="right" />
              </>
            ),
          },
          {
            upTo: 7,
            caption: "Bar 7 takes the inducement low. Early buyers are stopped out. It looks like a breakdown but it's only the first trap.",
            draw: (g) => <Dot g={g} bar={7} price={96} color={C.fees} />,
          },
          {
            upTo: 9,
            caption: "Bar 8 sweeps the real low (89, under 90) and bar 9 closes back at 96. Both pools are taken: now a long becomes valid.",
            draw: (g) => (
              <>
                <Dot g={g} bar={8} price={89} color={C.loss} />
                <Tag g={g} bar={9.4} price={88.3} text="REAL SWEEP" color={C.loss} align="left" />
              </>
            ),
          },
          { caption: "Price reverses up.", draw: (g) => <Arrow g={g} from={[9.5, 97]} to={[10.4, 101.5]} color={C.gain} /> },
        ],
      },
    ],
    quiz: {
      q: "Price sweeps a small recent low, but an old, obvious low sits 0.5% below. What do you do?",
      options: ["Buy now: the sweep happened", "Wait: the small low may be inducement before the real sweep", "Sell: the trend is down"],
      answer: 1,
      explain: "The bigger, older pool is the more likely target. Wait for it to be taken and for a structure shift before buying.",
    },
  },
  {
    id: "dol",
    stage: "Context",
    name: "Draw on Liquidity",
    tag: "Where price is headed next",
    bullets: [
      "The draw on liquidity (DOL) is the pool price is most likely heading to next: the nearest obvious BSL or SSL.",
      "Between a BSL pool above and an SSL pool below sits a dealing range. Price usually takes one side, then the other.",
      "The DOL gives you a bias (direction) and a target before you look for any entry.",
    ],
    howToSpot: [
      "Mark the nearest untouched highs and lows on your higher timeframe (1h–4h).",
      "The most obvious one (equal highs/lows, old and untouched) is usually the draw.",
      "Once one side is taken, the draw often flips to the other side.",
    ],
    mistake: "Looking for entries before deciding the draw. Without a DOL you're guessing direction and target.",
    why: "It ties structure, liquidity and premium/discount together into one question: where is price going?",
    examples: [
      {
        title: "Dealing range",
        bars: DEALING_RANGE,
        range: [93, 108],
        steps: [
          {
            upTo: 5,
            caption: "Mark the pools around price: equal highs near 104 (BSL) and equal lows near 97 (SSL). Price is in a dealing range between them.",
            draw: (g) => (
              <>
                <Level g={g} from={0} to={11.4} price={104.2} color={C.signal} dashed />
                <Level g={g} from={2} to={11.4} price={97} color={C.fees} dashed />
                <Tag g={g} bar={5.6} price={105.5} text="BSL 104" color={C.signal} />
                <Tag g={g} bar={4.2} price={95.8} text="SSL 97" color={C.fees} />
              </>
            ),
          },
          {
            upTo: 6,
            caption: "Bar 6 drops to 95: the sellside pool is taken first.",
            draw: (g) => <Dot g={g} bar={6} price={95} color={C.fees} />,
          },
          {
            upTo: 8,
            caption: "With sellside gone, the obvious untouched pool is the buyside above. That's the new draw on liquidity: favour longs, target 104.",
            draw: (g) => (
              <>
                <Arrow g={g} from={[7.6, 99.2]} to={[8.8, 103.7]} color={C.gain} />
                <Tag g={g} bar={7.1} price={101.6} text="DOL" color={C.gain} />
              </>
            ),
          },
          {
            caption: "Bar 9 runs the equal highs to 106, and price turns down at bar 10. Both sides are taken: wait for a new range and a new draw.",
            draw: (g) => (
              <>
                <Dot g={g} bar={9} price={106} color={C.signal} />
                <Tag g={g} bar={9.4} price={107.4} text="BSL TAKEN" color={C.signal} />
              </>
            ),
          },
        ],
      },
    ],
    quiz: {
      q: "Sellside liquidity below was just swept and price closed back inside the range. Where is the draw now most likely?",
      options: ["Further down", "The untouched buyside liquidity above", "Nowhere: wait for news"],
      answer: 1,
      explain: "Once one side's pool is taken, the opposite untouched pool becomes the likely draw.",
    },
  },
  {
    id: "killzones",
    stage: "Context",
    name: "Killzones",
    tag: "When to trade",
    bullets: [
      "Killzones are the hours when the big sessions open and volume floods in: London open and New York AM above all.",
      "Asia usually builds a range. London often sweeps one side of it and sets the day's high or low. New York continues or reverses that move.",
      "ICT times are in New York time. The table below converts them to your MT5 server clock and to India time.",
    ],
    howToSpot: [
      "Know the clock before you open the chart.",
      "Mark Asia's high and low: London's first sweep usually targets one of them.",
      "Outside killzones, price often chops. No setup is normal.",
    ],
    mistake: "Trading the same setup at any hour. A sweep at 03:00 server time in dead Asia hours is not the same trade as one at the London open.",
    why: "Timing is the most solid part of ICT: it matches when institutional volume actually arrives.",
    examples: [
      {
        title: "A day by session",
        bars: DAY,
        range: DAY_RANGE,
        steps: [
          {
            upTo: 9,
            caption: "Asia: price settles into a range (each candle here stands for roughly an hour). Its equal lows are the liquidity London will hunt.",
            draw: (g) => (
              <>
                <Band g={g} from={2.5} to={9.5} color={C.funding} />
                <TopTag g={g} bar={6} text="ASIA" color={C.funding} />
              </>
            ),
          },
          {
            upTo: 15,
            caption: "London open: the first move sweeps Asia's lows (the Judas swing), then displaces up. The low of the day is in.",
            draw: (g) => (
              <>
                <Band g={g} from={9.5} to={15.5} color={C.fees} />
                <TopTag g={g} bar={12.5} text="LONDON" color={C.fees} />
              </>
            ),
          },
          {
            caption: "New York AM: continues London's move and runs the old high at 118, then the day's move stalls.",
            draw: (g) => (
              <>
                <Band g={g} from={16.5} to={21.5} color={C.gain} />
                <TopTag g={g} bar={19} text="NEW YORK" color={C.gain} />
              </>
            ),
          },
        ],
      },
    ],
    extra: "killzones",
    quiz: {
      q: "It's winter. What MT5 server time is the London open killzone (02:00–05:00 New York)?",
      options: ["02:00–05:00", "09:00–12:00", "12:30–15:30"],
      answer: 1,
      explain: "Server time is New York + 7 hours: 09:00–12:00. 12:30–15:30 is the same window in India time.",
    },
  },
  {
    id: "power-of-three",
    stage: "Context",
    name: "Power of Three",
    tag: "Accumulation, manipulation, distribution",
    bullets: [
      "A session often moves in three phases: accumulation (a range), manipulation (a fake move that sweeps one side, the 'Judas swing'), distribution (the real move).",
      "The manipulation is built to look like the real move, which is why it traps people.",
      "On a bullish day the open is near the low: price first drops below the open, then rallies. On a bearish day the reverse.",
    ],
    howToSpot: [
      "Accumulation: overlapping candles, no direction.",
      "Manipulation: a sharp push beyond the range, usually at a session open, that quickly reverses.",
      "Distribution: the largest, cleanest leg of the session, toward the draw on liquidity.",
    ],
    mistake: "Chasing the manipulation leg because it looks like the breakout. It's often the fake move.",
    why: "It's the story every entry model follows: wait for the manipulation, join the distribution.",
    examples: [
      {
        title: "Bullish day",
        bars: DAY,
        range: DAY_RANGE,
        steps: [
          {
            upTo: 9,
            caption: "Accumulation: a tight, overlapping range from bar 3 to bar 9.",
            draw: (g) => (
              <>
                <Zone g={g} from={2.6} to={9.4} lo={99} hi={106.2} color={C.mist} opacity={0.16} />
                <Tag g={g} bar={6.2} price={108.4} text="ACCUMULATION" color={C.mist} />
              </>
            ),
          },
          {
            upTo: 10,
            caption: "Manipulation: bar 10 breaks the range down, stops trigger, shorts pile in, and it closes back inside. That's the Judas swing.",
            draw: (g) => (
              <>
                <Zone g={g} from={9.6} to={10.4} lo={L.sweepLow} hi={101.8} color={C.fees} opacity={0.3} />
                <Tag g={g} bar={10} price={95} text="MANIPULATION" color={C.fees} />
              </>
            ),
          },
          {
            caption: "Distribution: the real move, from 96.6 to the 118 draw on liquidity.",
            draw: (g) => (
              <>
                <Zone g={g} from={10.6} to={20.4} lo={99.4} hi={118.7} color={C.gain} opacity={0.07} />
                <Tag g={g} bar={15} price={119.6} text="DISTRIBUTION" color={C.gain} />
              </>
            ),
          },
        ],
      },
      {
        title: "Bearish day",
        bars: POWER_OF_THREE,
        range: [78, 109],
        steps: [
          {
            upTo: 4,
            caption: "Accumulation: a tight range between 99 and 102.5.",
            draw: (g) => (
              <>
                <Zone g={g} from={-0.4} to={4.4} lo={99} hi={102.5} color={C.mist} opacity={0.16} />
                <Tag g={g} bar={2} price={104.6} text="ACCUMULATION" color={C.mist} />
              </>
            ),
          },
          {
            upTo: 6,
            caption: "Manipulation: bar 5 breaks out up to 106, buyers chase, and bar 6 erases it. The Judas swing.",
            draw: (g) => (
              <>
                <Dot g={g} bar={5} price={106} color={C.fees} />
                <Tag g={g} bar={5} price={107.8} text="JUDAS SWING" color={C.fees} />
              </>
            ),
          },
          {
            caption: "Distribution: the real move down, to 80.",
            draw: (g) => (
              <>
                <Zone g={g} from={5.6} to={9.4} lo={80} hi={99} color={C.loss} opacity={0.1} />
                <Tag g={g} bar={9.4} price={97} text="DISTRIBUTION" color={C.loss} align="right" />
              </>
            ),
          },
        ],
      },
    ],
    quiz: {
      q: "London opens and price breaks above Asia's high, then closes back inside. Your bias was bearish. What is that move likely to be?",
      options: ["The real breakout: buy it", "Manipulation: a Judas swing before the real move down", "Accumulation"],
      answer: 1,
      explain: "A sweep against your bias at a session open, closing back inside, is the classic manipulation phase.",
    },
  },
];
