import { StrategyGuide } from "./types";
import { BACKTEST_SETTINGS } from "./shared";

// Matches src/strategies/openingRangeBreakout.ts with its defaults: the
// opening range is 09:30–10:00 New York time (America/New_York, so it
// follows US daylight saving), direction = where the range's last candle
// closes against the 09:30 open (unchanged = no trade), entry at the 10:00
// candle's open, stop at the far end of the range, target 10R, otherwise out
// at 16:00 New York. One trade a day. Tested on 5m candles.
export const openingRangeBreakoutGuide: StrategyGuide = {
  key: "opening-range-breakout",
  name: "Opening Range Breakout (NY Open, 30m Range)",
  tagline: "Let the first 30 minutes of the US stock market pick the day's direction, trade that way at 10:00 New York, and hold until the close.",
  difficulty: "Beginner",
  style: "Intraday momentum at the session open, one trade a day",
  timeframes: "One chart: 5m (15m or 1m work too, as long as the first 30 minutes are whole candles)",
  markets: "NAS100 (NDX100 on MT5). Also tested on SPX500 and gold, where it was weaker or lost",
  frequency: "One trade every US trading day, about 250 a year",
  holdTime: "From 10:00 to 16:00 New York at most; about half the trades hit the stop first",
  direction: "Both: long when the first 30 minutes close up, short when they close down",

  summary: [
    "The idea comes from a well-known research paper on day trading the Nasdaq 100 (Zarattini & Aziz, 2023). When the US stock market opens at 09:30 New York time, a flood of orders arrives. The direction the first minutes move in tends to carry on for the rest of the day a little more often than chance.",
    "So you do nothing for the first 30 minutes and just watch. At 10:00, if price is higher than it was at 09:30, you buy; if lower, you sell. The stop goes at the other end of those 30 minutes. You hold until 16:00, the market close, unless the stop or a far 10R target is hit first.",
    "It wins only about 38% of the time. It works, when it works, because the winners run all afternoon and average almost 2R, while losers are capped at 1R. Read the backtest before trading it: over almost 7 years on NAS100 it made money in six of seven years, but it lost over the last 6 months, and the edge is small (about +0.1R a trade).",
  ],

  terms: [
    { term: "New York open", meaning: "09:30 in New York, when US stocks start trading. That's 20:00 IST from November to mid-March (US winter time) and 19:00 IST the rest of the year." },
    { term: "Opening range", meaning: "Everything price does from 09:30 to 10:00 New York: its highest high, its lowest low, where it opened at 09:30 and where it closed at 10:00." },
    { term: "Range high / range low", meaning: "The highest and lowest prices traded between 09:30 and 10:00. One of them becomes your stop." },
    { term: "Breakout direction", meaning: "Up if the 09:55 candle closes above the 09:30 candle's open, down if it closes below. If they are exactly equal there's no trade that day." },
    { term: "NAS100 / NDX100", meaning: "The Nasdaq 100 index CFD, the 100 biggest non-financial US tech-heavy companies. FundingPips' MT5 calls it NDX100. One lot moves $20 per point." },
    { term: "Market order", meaning: "An order to buy or sell right now at the current price. This strategy enters with one at 10:00." },
    { term: "R", meaning: "Your risk on the trade: the distance from entry to stop. A trade closed 2R in profit made twice what the stop would have lost." },
    { term: "Time exit", meaning: "Closing the trade at a set time (16:00 New York) whatever the price, instead of at a stop or target." },
  ],

  chartSetup: [
    { title: "Open a 5-minute NAS100 chart", detail: "On MT5 the symbol is NDX100. Any timeframe that splits 09:30–10:00 into whole candles works (1m, 5m, 15m); 5m is what was tested." },
    { title: "Know New York time", detail: "MT5 server time is New York + 7 hours, so 09:30 New York is 16:30 on the MT5 clock all year. In India it's 20:00 IST in winter, 19:00 IST in summer." },
    { title: "Mark the three times", detail: "Vertical lines at 09:30 (open), 10:00 (entry) and 16:00 New York (exit). On MT5: 16:30, 17:00 and 23:00 server time." },
    { title: "No indicators", detail: "You only need the 09:30 open price, the high and low until 10:00, and the price at 10:00." },
  ],

  long: [
    { title: "Watch 09:30–10:00 New York, don't trade", detail: "Note the open price of the 09:30 candle. Let six 5m candles form (09:30, 09:35 … 09:55)." },
    { title: "Read the range when the 09:55 candle closes", detail: "Range high = the highest high of those six candles. Range low = the lowest low. Is the 09:55 candle's close above the 09:30 open? Then the day is a long." },
    { title: "Buy at 10:00", detail: "Place a market buy as the 10:00 candle opens. Your entry is the price you get." },
    { title: "Stop at the range low", detail: "Put the stop exactly at the range low (the lowest price of 09:30–10:00). Risk = entry − range low." },
    { title: "Target 10R", detail: "Take-profit at entry + 10 × risk. It's rarely reached (about 1 trade in 100); it is there to lock in an unusually big day." },
    { title: "Close at 16:00 New York", detail: "If neither stop nor target has been hit, close the trade at 16:00 New York (23:00 MT5, 02:30 IST in winter) at whatever the price is." },
  ],

  short: [
    { title: "Watch 09:30–10:00 New York", detail: "Same six 5m candles. Note the 09:30 open, the range high and the range low." },
    { title: "The 09:55 candle closes below the 09:30 open", detail: "The day is a short." },
    { title: "Sell at 10:00, stop at the range high", detail: "Market sell as the 10:00 candle opens. Stop exactly at the range high. Risk = range high − entry." },
    { title: "Target 10R, otherwise out at 16:00", detail: "Take-profit at entry − 10 × risk; close at 16:00 New York if neither level is hit." },
  ],

  entry: "A market order as the 10:00 New York candle opens (17:00 on the MT5 clock), in the direction the 09:30–10:00 range closed: buy if the 09:55 candle closed above the 09:30 open, sell if below.",
  stop: "The far end of the opening range: the range low for a long, the range high for a short. On NAS100 that's usually around 70 points, about 0.4% of price.",
  target: "10 times the risk, which is rarely reached. Most winners are closed by the 16:00 New York time exit and average about 1.8R.",

  manage: [
    { title: "Don't touch the stop", detail: "No breakeven, no trailing. The tested rule holds the full stop until 16:00; moving it cuts the big afternoon winners the strategy depends on." },
    { title: "Close at 16:00 New York", detail: "This is part of the edge, not a convenience. In India that's 02:30 IST in winter (01:30 in summer). If you can't be awake, use an EA or another tool that closes the trade at that time, or don't take the trade." },
    { title: "Size small", detail: "Losing runs of 11 in a row and drawdowns of 36R happened in the test. At 0.2% risk a trade that is about a 7% drawdown, which fits a prop account's limits. At 1% it wouldn't." },
    { title: "One trade a day", detail: "Whether it wins or loses, there's no second trade until tomorrow's open." },
  ],

  skip: [
    "The 09:55 candle closed exactly at the 09:30 open: no direction, no trade.",
    "You missed 10:00. The test always enters at the 10:00 open; entering later at a worse price changes the risk.",
    "A half-day session (the day after Thanksgiving, Christmas Eve): the market closes at 13:00, so there's no 16:00 exit. Close at the early close or skip.",
    "You can't close the trade at 16:00 New York and have no tool to do it for you.",
    "You've already traded today, or your account's daily loss limit is used up.",
  ],

  mistakes: [
    "Entering before 10:00 because the move looks obvious. The range isn't finished, so neither the direction nor the stop is known.",
    "Taking profit early at 1R or 2R. A 2R target was tested on NAS100: the profit over 7 years fell from +174R to +67R, and on SPX500 it turned into a loss. The winners have to be allowed to run until 16:00.",
    "Moving the stop to breakeven after a small move. Most winners dip back towards entry before the afternoon move.",
    "Stopping after three or four losses in a row. Runs of 11 losses are normal for a 38% win rate; the year's profit often comes from a few big days.",
    "Risking too much. With an average gain of about 0.1R a trade, the edge only shows over hundreds of trades. Sized at 1% a trade, the normal losing runs would break a prop account first.",
    "Trading it on gold, SPX500 or other markets because it worked on NAS100. Gold lost over 7 years and SPX500 barely broke even.",
  ],

  example: {
    title: "A NAS100 long on a $10,000 prop account (round numbers)",
    steps: [
      "The 09:30 New York candle (16:30 MT5, 20:00 IST in winter) opens at 21,000.",
      "By the close of the 09:55 candle, the highest price since 09:30 was 21,060 and the lowest 20,980. The 09:55 candle closes at 21,045, above the 21,000 open: a long day.",
      "At 10:00 you buy at the market and get 21,046. Stop at the range low, 20,980. Risk = 66 points.",
      "Target = 21,046 + 10 × 66 = 21,706 (it won't be reached on most days).",
      "Sizing at 0.25% risk ($25): one lot is $20 a point, so 66 points is $1,320 a lot. $25 ÷ $1,320 = 0.019 lot, rounded down to 0.01 lot: $13.20 at risk. The spread (about 1.6 points) costs $0.32, about 0.02R; there's no commission on indices.",
      "Price dips to 21,010 around 11:00 (the stop holds), then climbs through the afternoon. At 16:00 New York (23:00 MT5) you close at 21,170: +124 points = +1.9R = +$24.80.",
      "On a losing day price falls through 20,980 and the stop closes the trade for −1R (−$13.20). Expect more losing days than winning ones.",
    ],
  },

  diagram: {
    caption: "A long day on the 5m chart. A short is the same picture upside down.",
    price: [[2, 40], [5, 31], [11, 37], [15, 47], [18, 45], [21, 56], [26, 52], [34, 58], [42, 50], [50, 62], [60, 57], [70, 70], [78, 66], [88, 80]],
    zones: [{ x1: 2, x2: 26, y1: 31, y2: 56, label: "Opening range", tone: "signal" }],
    levels: [
      { y: 31, x1: 2, x2: 100, label: "Stop: range low", tone: "loss" },
      { y: 40, x1: 0, x2: 26, label: "09:30 open", tone: "muted", labelAt: "start" },
      { y: 95, x1: 26, x2: 100, label: "Target 10R (rarely hit)", tone: "gain", labelAt: "start" },
    ],
    verticals: [{ x: 26, label: "10:00 entry" }, { x: 88, label: "16:00 exit" }],
    marks: [
      { x: 26, y: 52, label: "Closed above the open: buy", tone: "signal", anchor: "start", below: true },
      { x: 88, y: 80, label: "Close at 16:00", tone: "gain", anchor: "end" },
    ],
  },

  checklist: [
    "It's a normal US trading day (not a half day) and I haven't traded today.",
    "I waited for the 09:55 New York candle to close and wrote down the 09:30 open, the range high and the range low.",
    "The 09:55 close is above the 09:30 open (long) or below it (short), not equal.",
    "I'm entering at the 10:00 open with the stop at the far end of the range and the target at 10R.",
    "My size risks 0.25% or less of the account, counting the spread.",
    "I (or an EA) will close the trade at 16:00 New York if it's still open.",
  ],

  backtest: {
    period: "5 May – 3 Nov 2026 (6 months), broker MT5 5m bars",
    settings: BACKTEST_SETTINGS,
    rows: [
      { symbol: "NAS100", timeframe: "5m (30m range)", trades: 131, winRatePct: 31.3, profitFactor: 0.56, returnPct: -16.4, maxDrawdownPct: 18.9 },
      { symbol: "SPX500", timeframe: "5m (30m range)", trades: 131, winRatePct: 23.7, profitFactor: 0.38, returnPct: -16.1, maxDrawdownPct: 16.7 },
      { symbol: "XAUUSD", timeframe: "5m (30m range)", trades: 131, winRatePct: 29.0, profitFactor: 0.57, returnPct: -14.6, maxDrawdownPct: 16.6 },
    ],
    verdict:
      "It lost money over these 6 months on all three markets. Part of that is the guides' 0.04% fee per side: the stop is only about 0.3–0.4% of price, so the fee alone costs about 0.2R a trade. But it lost at the broker's real costs too: NAS100 −26R over the 131 trades (profit factor 0.66), SPX500 −32R, gold −13R. The long test is the reason it's here. On MT5 bars from Jan 2020 to Nov 2026 at the broker's measured costs (spread only on indices, about 0.04R a trade), NAS100 made 1,762 trades, won 38%, profit factor 1.17, +0.10R a trade, +174R in total, up in six of seven years (2020 +58R, 2021 +42R, 2022 +17R, 2023 +7R, 2024 +73R, 2025 +1R, 2026 −24R so far). The worst drawdown was 36R and the longest losing run 11 trades. SPX500 only just broke even (1,753 trades, profit factor 1.03, +38R) and gold lost (profit factor 0.91, −115R). Those figures fill the stop at exactly the stop price; 0.05R of slippage on each stop would cut the NAS100 total by about a quarter. The edge is real over 7 years but small, and it has faded since 2025. It is not in the Playbook: forward-test it on a demo, or with MT5's Strategy Tester, before risking prop money, and only on NAS100.",
  },
};
