import { specFor } from "@/lib/mt5/specs";

// The playbook: the only setups these accounts trade, and the rules around
// them. Every number here comes from a backtest, not from opinion:
//
// - Setups: the strategy/market pairs that held up over 2 years (Nov 2024 to
//   Nov 2026; gold 11 months, silver 10) at prop-firm costs (crypto 0.06%,
//   metals 0.02%, forex 0.01% per side), with at least 20 trades, profit
//   factor 1.3 or more and a profit in both halves. Picked from about 174
//   strategy/market/timeframe pairs, so expect live results to be worse.
// - Re-test (Nov 2026): every setup was run again on the platform's own MT5
//   1h and 4h bars from May 2020 (gold from 2020 too, about 340 weeks) at its
//   measured costs. A setup stays only if it passes the rule above on the 4h
//   grid the scanner uses (UTC) and still makes PF 1.2 with both halves up on
//   MT5's server-time grid. 13 of the original setups failed and are retired
//   below; Gold SMC 4h passed and was added. EUR/USD Liquidity Sweep 15m was
//   dropped on 4 years of 15m bars (PF 1.17, first half lost 22R). On BTC and
//   ETH 5m and 15m bars since 2020 both 5m setups lost and no 15m strategy
//   passed. Silver SMC 1h lost too (PF 0.94), and no silver strategy passed
//   on 5m, 15m, 1h or 4h.
// - Rules: replaying those trades as one $5,000 account, at 0.5% risk and at
//   most 4 trades open, the worst drawdown was 6% and no Monday start in 100
//   touched the 4% daily or 12% total loss limit, even counting every open
//   trade as stopped out. At 1% risk with 4 open, half the starts hit the
//   daily limit, so the accounts below that risk more cap open trades at 2
//   and require that closed losses plus open risk stay inside the own daily
//   stop.
// - Grades (src/lib/plan/weeklyPlan.ts): A-grade trades made profit factor
//   2.10 against 1.44 for B-grade; on currency pairs B-grade lost (0.72).

export interface PlaybookRules {
  riskPctA: number; // % of the starting balance on an A-grade trade
  riskPctB: number | null; // B-grade or ungraded trades; null = take A-grade only
  maxOpen: number; // trades open at once
  dailyStopPct: number; // own daily stop, % of the starting balance: half the firm's limit
  maxLossesPerDay: number; // stop for the day after this many losing trades
  profitLockR: number; // stop for the day once this many R (A-grade risk) of profit is closed
  skipBOnForex: boolean; // B-grade currency trades lost money in the backtest
  riskTolerance: number; // rounding to a lot size may add up to 5%
  chaseR: number; // entering more than this many R from the signal is chasing
  rolloverMinutes: number; // either side of 00:00 platform time, spreads widen
}

export interface PlaybookAccount {
  id: string; // stored on each PlaybookTrade
  name: string;
  shortName: string; // for tabs and tight spaces
  size: number; // starting balance, $
  maxLossPct: number; // static: equity may never touch size × (1 − this)
  dailyLossPct: number; // of the day's opening balance
  targetPct: number; // profit target of the current phase
  timeZone: string; // the firm's day boundary (00:00 platform time)
  // P&L made on the platform before trades were logged here, so the balance
  // matches the platform's. Set per user from the page (User.playbookPriorPnls).
  priorPnl: number;
  rules: PlaybookRules;
  // The setups this account trades, each at a share of the account's risk.
  // Signals from every other playbook setup still show, at OTHER_SETUP_RISK_SCALE.
  setups: readonly AccountSetup[];
}

export interface AccountSetup {
  id: string; // PlaybookSetup id
  riskScale: number; // × the account's A/B risk
  why: string;
}

// Risk share for a playbook setup that isn't in the account's own list.
export const OTHER_SETUP_RISK_SCALE = 0.5;

// Trades a day across every account (20 Nov 2026: 2 losses on the Flex plus
// 1 on the Pro is at most 3 losing trades a day; 6 trades caps a winning day).
export const MAX_TRADES_PER_DAY = 6;

const SHARED_RULES = {
  maxOpen: 2,
  maxLossesPerDay: 2,
  // 3R: above either account's daily stop (Flex 2R, Pro one loss), so a good
  // day can outgrow a bad one, and one 2R winner doesn't end the day.
  profitLockR: 3,
  skipBOnForex: true,
  riskTolerance: 1.05,
  chaseR: 0.25,
  rolloverMinutes: 30,
};

// Platform time is UTC+2 in winter and UTC+3 in summer, the EU switch dates.
const PLATFORM_TZ = "Europe/Athens";

// Limits as the firm's dashboard shows them (10 Nov 2026). Risk sizes
// from a Monte Carlo of the setups' baselines: by 30 Nov, Flex at 1% passes
// about 46% of the time and Pro at 0.75% about 57%, each with a breach
// chance of 5% or less (half that pass rate if live trading earns half the
// backtest's edge). The Pro's static loss is only 8R, so it skips B-grade.
/** $ of closed profit that ends the day: profitLockR times the A-grade risk. */
export const profitLockUsd = (a: { size: number; rules: Pick<PlaybookRules, "riskPctA" | "profitLockR"> }) =>
  ((a.size * a.rules.riskPctA) / 100) * a.rules.profitLockR;

export const PLAYBOOK_ACCOUNTS: readonly PlaybookAccount[] = [
  {
    id: "flex-10k",
    name: "$10k 2-Step Flex",
    shortName: "Flex $10k",
    size: 10_000,
    maxLossPct: 12,
    dailyLossPct: 4,
    targetPct: 10,
    timeZone: PLATFORM_TZ,
    priorPnl: 0,
    // 0.5% from 23 Nov 2026 (was 1%): at $9,570 only $770 was left above the
    // floor, 7.7 losses at 1%, less than the best setup's 7.8R tester
    // drawdown. Back to 0.75% above $10,000 after 10 clean days, 1% above $10,300.
    rules: { ...SHARED_RULES, riskPctA: 0.5, riskPctB: 0.25, dailyStopPct: 1 },
    // The more frequent setups (MT5 Strategy Tester, Nov 2026, 1% risk):
    // deeper drawdowns that 12% of room can carry.
    setups: [
      { id: "sr-sweep-trendline:NAS100:1h", riskScale: 1, why: "Best tester result: PF 2.26, +48.8R, worst drawdown 7.8R" },
      { id: "smc:XAUUSDT:4h", riskScale: 1, why: "Tester PF 1.50, but 8 losses in a row in the backtest: too deep for the Pro" },
      { id: "liquidity-reversal:GBPUSD:1h", riskScale: 0.5, why: "Tester PF 1.37 with a 12.6R drawdown, the whole max loss at full risk: half size" },
      // The 8/33 EMA basket (gold 1h, ETH 1h, NAS100 5m): about 5 trades a week
      // between them, but a 38.3R drawdown as a basket in the tester, so a
      // quarter size (about 9.6% of the account).
      { id: "ema833-zones:XAUUSDT:1h", riskScale: 0.25, why: "8/33 EMA basket: tester PF 1.33 on gold, but 9 losses in a row and found by trying many versions: quarter size" },
      { id: "ema833-zones:NAS100:5m", riskScale: 0.25, why: "8/33 EMA on NAS100 5m: tester PF 1.17 over 1,573 trades (app 1.18), about 4 a week, only 2023 lost; 5m lost on the other seven markets, so it may be luck: quarter size" },
      { id: "ema833-zones:ETHUSDT:1h", riskScale: 0.25, why: "8/33 EMA basket: PF 1.17 on the app's 1h bars, 16 losses in a row: quarter size" },
    ],
  },
  {
    id: "pro-5k",
    name: "$5k 2-Step Pro, Phase 2",
    shortName: "Pro $5k",
    size: 5_000,
    maxLossPct: 6,
    dailyLossPct: 3,
    targetPct: 6,
    timeZone: PLATFORM_TZ,
    priorPnl: 0,
    // Phase 1 passed 27 Nov 2026 at $5,305.72; Phase 2 is a new MT5 login that
    // starts again at $5,000 (the user's prior P&L offsets Phase 1's trades).
    // Same limits: $300 to the target, $300 to the floor. Kept at 0.5% ($25)
    // and one loss a day, which is how Phase 1 was passed: 12 losses of room.
    rules: { ...SHARED_RULES, riskPctA: 0.5, riskPctB: null, dailyStopPct: 1.5, maxLossesPerDay: 1 },
    // 6% of room is 8R at 0.75%: only setups whose tester drawdown stayed
    // near 4–6R and whose worst losing streak was 4 or fewer.
    setups: [
      { id: "macd-200ema-sr:NAS100:4h", riskScale: 1, why: "Tester PF 2.03, worst drawdown about 4R, longest losing streak 3" },
      { id: "liquidity-reversal:SPX500:4h", riskScale: 1, why: "Tester PF 1.49, worst drawdown about 3.7R, longest losing streak 3" },
      { id: "smc:FTSE100:4h", riskScale: 1, why: "Tester PF 2.84, worst drawdown about 5.7R; only 26 trades since 2023" },
      { id: "sr-sweep-trendline:ETHUSDT:4h", riskScale: 1, why: "Backtest PF 2.83 at 1.5R, worst drawdown 4.2R; tester run at 1.5R still to do" },
    ],
  },
];

export const PLAYBOOK_ACCOUNT = PLAYBOOK_ACCOUNTS[0];
export const accountById = (id: string | null | undefined) => PLAYBOOK_ACCOUNTS.find((a) => a.id === id);

/** The account's own entry for a setup, or undefined when it's one of the other setups. */
export const accountSetup = (account: PlaybookAccount, setupId: string) => account.setups.find((s) => s.id === setupId);

export interface SetupBaseline {
  trades: number;
  winRatePct: number;
  avgR: number; // net of costs
  profitFactor: number; // on R
  perWeek: number;
  maxDrawdownR: number; // worst peak-to-trough, in R
  maxLossStreak: number;
  weeks: number; // how much history the numbers cover
}

export interface PlaybookSetup {
  id: string; // `${strategy}:${symbol}:${interval}`, as on the Signals page
  symbol: string; // data symbol in this app
  platformSymbol: string; // what the prop firm calls it
  strategy: string; // key in src/strategies/registry.ts
  strategyName: string;
  interval: string;
  baseline: SetupBaseline;
  // Fixed target in R, replacing the strategy's own (src/strategies/fixedTarget.ts).
  // Picked by testing 1, 1.5, 2, 2.5, 3 and 4R on MT5 bars since 2020.
  rr?: number;
  retired?: string; // why it no longer trades
  // Take ungraded signals at full (A) risk. Only for a setup whose own replay
  // took every trade at full risk; others size ungraded trades as B.
  ungradedFullRisk?: boolean;
  // Share of the account's risk when the setup isn't in the account's own
  // list, instead of OTHER_SETUP_RISK_SCALE: for weaker setups traded small.
  riskScale?: number;
}

const setup = (symbol: string, platformSymbol: string, strategy: string, strategyName: string, interval: string, baseline: SetupBaseline, rr?: number): PlaybookSetup => ({
  id: `${strategy}:${symbol}:${interval}`,
  symbol,
  platformSymbol,
  strategy,
  strategyName,
  interval,
  baseline,
  ...(rr !== undefined && { rr }),
});

// Ordered by average R, best first: when two signals compete for the last
// slot at the same grade, take the one higher up.
export const PLAYBOOK_SETUPS: PlaybookSetup[] = [
  // MT5 6.5y, 4h candles on the UTC grid the scanner uses, with a 2R target
  // instead of the strategy's 1.5R (Nov 2026 target sweep). At 1.5R it made PF
  // 2.02 but only 1.44 on MT5's server-time 4h grid with a losing half; at 2R
  // it holds on that grid (PF 1.79) and on 4h candles starting 1, 2 and 3
  // hours later (PF 2.33, 2.35, 1.43). 2.5R was as good. Rare: one signal
  // every 2 months.
  setup("NAS100", "NDX100", "macd-200ema-sr", "MACD + 200 EMA + S/R", "4h", { trades: 38, winRatePct: 50, avgR: 0.5, profitFactor: 1.98, perWeek: 0.11, maxDrawdownR: 4.1, maxLossStreak: 3, weeks: 358 }, 2),
  // MT5 6.5y (gold since 2020), UTC 4h grid. Most of the profit came in the
  // first half (+19.5R, then +1.2R) and 2026 so far lost 7.3R; on the MT5
  // server-time grid it made PF 1.44 with both halves up (+11.4R, +7.1R).
  setup("XAUUSDT", "XAUUSD", "smc", "Smart Money Concepts", "4h", { trades: 56, winRatePct: 33.9, avgR: 0.37, profitFactor: 1.56, perWeek: 0.16, maxDrawdownR: 7.3, maxLossStreak: 8, weeks: 358 }),
  // MT5 6.5y, SPX500 4h (bars built from MT5's 1m export), 2R target. Every
  // target from 1.5R to 4R passed; 4h candles starting 1, 2 and 3 hours
  // later made PF 1.45, 1.51, 1.30 with both halves up. MT5 gave no H4 export
  // for SPX500, so the server-time grid is only approximated by the 2-hour
  // shift. Only 34 trades. Trades with NAS100's setups: often the same bet.
  setup("SPX500", "SPX500", "liquidity-reversal", "Liquidity Reversal", "4h", { trades: 34, winRatePct: 47.1, avgR: 0.4, profitFactor: 1.73, perWeek: 0.1, maxDrawdownR: 3.2, maxLossStreak: 3, weeks: 358 }, 2),
  // MT5 6.5y, NAS100 1h (Nov 2026, from a YouTube gold method that failed on
  // gold). Picked from 216 rule variants, so it was checked out of sample:
  // the best rules on 2020-23 alone still made +42R from 2023 on. Hourly
  // candles rebuilt to start at :15, :30 and :45 gave PF 1.35, 1.46 and 1.20
  // with both halves up, so the real edge is nearer PF 1.3 than 2.6; ranked
  // below the two 4h setups for that reason.
  setup("NAS100", "NDX100", "sr-sweep-trendline", "S/R Sweep + Trend-Line Break", "1h", { trades: 84, winRatePct: 46.4, avgR: 0.85, profitFactor: 2.57, perWeek: 0.23, maxDrawdownR: 7.1, maxLossStreak: 7, weeks: 358 }),
  // MT5 only: FTSE 100 CFD bars from Jul 2023 (3.3 years), 4h on the UTC grid,
  // at the measured 1.2-point round trip. PF 3.03 with both halves up
  // (+18.5R, +8.4R); on MT5's server-time 4h grid PF 2.20, and all 9
  // neighbouring rule settings made money on both grids. But only 27 trades,
  // short of the 30-plus the other setups have, so the true edge is far less
  // certain than the numbers say: ranked below the longer-tested setups.
  // Scanned only while the MT5 PB_BarFeed expert runs (no web source has
  // this CFD); sized from the terminal's own contract spec.
  setup("FTSE100", "FTSE100", "smc", "Smart Money Concepts", "4h", { trades: 27, winRatePct: 51.9, avgR: 1.0, profitFactor: 3.03, perWeek: 0.16, maxDrawdownR: 4.1, maxLossStreak: 4, weeks: 174 }),
  // MT5 6.5y, ETH 4h, 1.5R target. PF 2.83 with both halves up (+3.7R,
  // +15.3R), 2.10 on MT5's server-time grid, and 4h candles starting 1 and 2
  // hours later held (PF 1.79, 1.88; 3 hours later the first half lost). Only
  // 30 trades in 6.5 years, and most of the profit came after 2023.
  setup("ETHUSDT", "ETHUSD", "sr-sweep-trendline", "S/R Sweep + Trend-Line Break", "4h", { trades: 30, winRatePct: 66.7, avgR: 0.63, profitFactor: 2.83, perWeek: 0.08, maxDrawdownR: 4.2, maxLossStreak: 4, weeks: 358 }, 1.5),
  // MT5 6.5y, GBP/USD 1h, 2R target: PF 1.38 over 134 trades, both halves up
  // (+13.6R, +17.1R). Hourly candles starting at :15 and :45 held (PF 1.34,
  // 1.40), :30 made PF 1.31 with the first half up. Its own 3R target failed
  // (two losing years in seven). A dollar bet like EUR/USD below.
  setup("GBPUSD", "GBPUSD", "liquidity-reversal", "Liquidity Reversal", "1h", { trades: 134, winRatePct: 42.5, avgR: 0.23, profitFactor: 1.38, perWeek: 0.37, maxDrawdownR: 13.5, maxLossStreak: 7, weeks: 358 }, 2),
  // MT5 6.5y: profit factor fell from 1.58 (2 years of Yahoo data) to 1.24 on
  // the platform's bars since 2020. Profitable in both halves and 6 of 7
  // years, so it stays, ranked lowest.
  setup("EURUSD", "EURUSD", "liquidity-reversal", "Liquidity Reversal", "1h", { trades: 124, winRatePct: 30.6, avgR: 0.17, profitFactor: 1.23, perWeek: 0.36, maxDrawdownR: 14.6, maxLossStreak: 10, weeks: 341 }),
  // 8/33 EMA + swing zones (a Hindi YouTube method, Nov 2026), London or New
  // York hours, stop stepped up from 3R. MT5 1h bars since 2020 through the
  // app's engine at the platform's costs. The video's own 5m version lost on
  // every market; these rules were found by testing about 15 versions on
  // eight markets and keeping the three that did best, so expect less live.
  // As one basket in MT5's Strategy Tester (gold and ETH 1h, NAS100 5m; ETH
  // run on all hours): PF 1.20, +274R over 1,890 trades, 5.3 a week, worst
  // drawdown 38.3R, 2023 lost 15R. So it trades at a quarter of the account's
  // risk (38.3R = 9.6% of the Flex), in the Flex's plan only: on the Pro that
  // drawdown is past the 6% limit (the tester's Pro breach: 24% at half edge).
  ...[
    setup("XAUUSDT", "XAUUSD", "ema833-zones", "8/33 EMA + Swing Zones", "1h", { trades: 135, winRatePct: 30.4, avgR: 0.37, profitFactor: 1.51, perWeek: 0.39, maxDrawdownR: 10.8, maxLossStreak: 9, weeks: 350 }),
    // NAS100 on 5m (1h: PF 1.23 in the app, 1.10 in the tester). 5m and 15m lost on
    // the other seven markets, gold and ETH included; NAS100 5m made money every
    // year since 2020 and held at double costs, but it is one pick out of 16.
    setup("NAS100", "NDX100", "ema833-zones", "8/33 EMA + Swing Zones", "5m", { trades: 1539, winRatePct: 28.6, avgR: 0.14, profitFactor: 1.18, perWeek: 4.3, maxDrawdownR: 28.7, maxLossStreak: 16, weeks: 358 }),
    // Weaker on the app's 1h bars than on 1m (PF 1.30) or the MT5 tester (1.33, all hours).
    setup("ETHUSDT", "ETHUSD", "ema833-zones", "8/33 EMA + Swing Zones", "1h", { trades: 165, winRatePct: 29.7, avgR: 0.13, profitFactor: 1.17, perWeek: 0.46, maxDrawdownR: 19.5, maxLossStreak: 16, weeks: 357 }),
  ].map((s): PlaybookSetup => ({ ...s, riskScale: 0.25, ungradedFullRisk: true })),
];

const retire = (s: PlaybookSetup, retired: string): PlaybookSetup => ({ ...s, retired });

// Setups that failed the re-test on the platform's MT5 bars since 2020. No
// signals, no new trades; kept so trades already logged on them still show
// their setup and scorecard history. Baselines are the original ones.
export const RETIRED_SETUPS: PlaybookSetup[] = [
  // NY Inside Bar (Nov 2026): its stop orders were tested with "a candle that
  // reaches both the trigger and the cancel level is cancelled". MT5's
  // Strategy Tester showed those orders fill (the trigger usually trades
  // first) and 210 of 230 such trades lost. With the engine counting them as
  // fills: NAS100 PF 0.90 over 1,877 trades since 2020 (MT5 tester 1.06 with
  // its own spread), SPX500 PF 0.78.
  retire(setup("NAS100", "NDX100", "ny-inside-bar", "NY Inside Bar", "15m", { trades: 1512, winRatePct: 58.3, avgR: 0.13, profitFactor: 1.31, perWeek: 4.25, maxDrawdownR: 17.6, maxLossStreak: 8, weeks: 358 }), "PF 0.90 once candles that reach both the trigger and the cancel level count as fills (MT5 tester: 1.06)"),
  retire(setup("SPX500", "SPX500", "ny-inside-bar", "NY Inside Bar", "15m", { trades: 1615, winRatePct: 58.2, avgR: 0.09, profitFactor: 1.21, perWeek: 4.52, maxDrawdownR: 11.4, maxLossStreak: 7, weeks: 358 }), "PF 0.78 once candles that reach both the trigger and the cancel level count as fills"),
  retire(setup("ETHUSDT", "ETHUSD", "liquidity-sweep", "Liquidity Sweep", "1h", { trades: 26, winRatePct: 50, avgR: 1.26, profitFactor: 3.33, perWeek: 0.26, maxDrawdownR: 5.5, maxLossStreak: 5, weeks: 99 }), "PF 0.90 on MT5 bars since 2020"),
  retire(setup("XAUUSDT", "XAUUSD", "liquidity-reversal", "Liquidity Reversal", "1h", { trades: 23, winRatePct: 39.1, avgR: 0.78, profitFactor: 2.14, perWeek: 0.54, maxDrawdownR: 4.4, maxLossStreak: 4, weeks: 42 }), "PF 0.64, lost 30.7R on MT5 bars since 2020"),
  retire(setup("BTCUSDT", "BTCUSD", "smc", "Smart Money Concepts", "4h", { trades: 29, winRatePct: 37.9, avgR: 0.75, profitFactor: 2.14, perWeek: 0.29, maxDrawdownR: 5.3, maxLossStreak: 5, weeks: 100 }), "PF 0.76 on MT5 bars since 2020"),
  retire(setup("USDJPY", "USDJPY", "liquidity-reversal", "Liquidity Reversal", "1h", { trades: 39, winRatePct: 43.6, avgR: 0.67, profitFactor: 2.07, perWeek: 0.39, maxDrawdownR: 6.6, maxLossStreak: 6, weeks: 101 }), "PF 0.82 on MT5 bars since 2020"),
  retire(setup("NAS100", "NDX100", "perfect-entry", "Perfect Entry", "1h", { trades: 79, winRatePct: 20.3, avgR: 0.6, profitFactor: 1.74, perWeek: 0.23, maxDrawdownR: 13.6, maxLossStreak: 10, weeks: 340 }), "PF 1.74 on UTC hours but 0.98 on MT5 server hours: too fragile"),
  retire(setup("BTCUSDT", "BTCUSD", "liquidity-reversal", "Liquidity Reversal", "1h", { trades: 45, winRatePct: 37.8, avgR: 0.29, profitFactor: 1.42, perWeek: 0.45, maxDrawdownR: 6.7, maxLossStreak: 6, weeks: 99 }), "PF 1.01 on MT5 bars since 2020"),
  retire(setup("BTCUSDT", "BTCUSD", "session-london-bos", "Session London BOS", "1h", { trades: 84, winRatePct: 44, avgR: 0.27, profitFactor: 1.46, perWeek: 0.81, maxDrawdownR: 5.4, maxLossStreak: 5, weeks: 104 }), "PF 1.08 on MT5 bars since 2020, first half lost"),
  retire(setup("GBPUSD", "GBPUSD", "smc", "Smart Money Concepts", "1h", { trades: 52, winRatePct: 30.8, avgR: 0.21, profitFactor: 1.29, perWeek: 0.54, maxDrawdownR: 7.4, maxLossStreak: 7, weeks: 97 }), "PF 1.01 on MT5 bars since 2020, second half lost"),
  retire(setup("ETHUSDT", "ETHUSD", "liquidity-reversal", "Liquidity Reversal", "1h", { trades: 46, winRatePct: 34.8, avgR: 0.17, profitFactor: 1.25, perWeek: 0.45, maxDrawdownR: 5.4, maxLossStreak: 5, weeks: 103 }), "PF 0.88 on MT5 bars since 2020"),
  retire(setup("XAGUSDT", "XAGUSD", "smc", "Smart Money Concepts", "1h", { trades: 41, winRatePct: 36.6, avgR: 0.52, profitFactor: 1.78, perWeek: 1.0, maxDrawdownR: 5.2, maxLossStreak: 5, weeks: 41 }), "PF 0.94 over 223 trades on MT5 bars since 2020"),
  retire(setup("ETHUSDT", "ETHUSD", "liquidity-reversal-mtf", "Liquidity Reversal MTF", "5m", { trades: 21, winRatePct: 52.4, avgR: 0.87, profitFactor: 2.68, perWeek: 0.22, maxDrawdownR: 3.3, maxLossStreak: 3, weeks: 93 }), "PF 0.88 on MT5 5m bars since 2020"),
  retire(setup("BTCUSDT", "BTCUSD", "liquidity-reversal-mtf", "Liquidity Reversal MTF", "5m", { trades: 25, winRatePct: 40, avgR: 0.28, profitFactor: 1.41, perWeek: 0.26, maxDrawdownR: 3.5, maxLossStreak: 3, weeks: 98 }), "PF 0.81 on MT5 5m bars since 2020"),
  retire(setup("XAUUSDT", "XAUUSD", "macd-200ema-sr", "MACD + 200 EMA + S/R", "1h", { trades: 28, winRatePct: 46.4, avgR: 0.12, profitFactor: 1.21, perWeek: 0.64, maxDrawdownR: 4.9, maxLossStreak: 3, weeks: 44 }), "PF 1.18 on MT5 bars since 2020, first half lost"),
];

/** Signals a week across every setup, from the baselines. */
export const PLAYBOOK_SIGNALS_PER_WEEK = PLAYBOOK_SETUPS.reduce((a, s) => a + s.baseline.perWeek, 0);

export const PLAYBOOK_SETUP_IDS: ReadonlySet<string> = new Set(PLAYBOOK_SETUPS.map((s) => s.id));
// Markets a custom trade (one that isn't a playbook setup) can be logged on:
// every market the accounts trade. App data symbol, then the platform's name.
export const CUSTOM_MARKETS: readonly { symbol: string; platformSymbol: string }[] = [
  ["XAUUSDT", "XAUUSD"], ["XAGUSDT", "XAGUSD"], ["BTCUSDT", "BTCUSD"], ["ETHUSDT", "ETHUSD"],
  ["NAS100", "NDX100"], ["SPX500", "SPX500"], ["FTSE100", "FTSE100"], ["UKOIL", "UKOIL"], ["USOIL", "USOIL"],
  ["EURUSD", "EURUSD"], ["GBPUSD", "GBPUSD"], ["USDJPY", "USDJPY"], ["AUDUSD", "AUDUSD"], ["USDCAD", "USDCAD"],
  ["USDCHF", "USDCHF"], ["NZDUSD", "NZDUSD"], ["EURJPY", "EURJPY"], ["GBPAUD", "GBPAUD"],
].map(([symbol, platformSymbol]) => ({ symbol, platformSymbol }));

const MARKET_ALIASES: Record<string, string> = { US100: "NAS100", USTEC: "NAS100", NDX100: "NAS100", US500: "SPX500", UK100: "FTSE100", BRENT: "UKOIL", WTI: "USOIL", XTIUSD: "USOIL", USOUSD: "USOIL" };
/** The market behind a symbol as typed in the journal (BTCUSD, XAUUSD, NDX100, ETHUSDT…). */
export function marketForSymbol(raw: string): { symbol: string; platformSymbol: string } | undefined {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const key = MARKET_ALIASES[s] ?? s;
  return CUSTOM_MARKETS.find((m) => m.symbol === key || m.platformSymbol === key || m.symbol === `${key}T`);
}

/** The name a prop account's platform shows for a market: XAUUSDT and XAUUSD are both "XAUUSD". Unknown symbols are kept as typed. */
export const platformSymbolOf = (raw: string) => marketForSymbol(raw)?.platformSymbol ?? raw;

export const CUSTOM_PREFIX = "custom:";
export const customSetupId = (symbol: string) => `${CUSTOM_PREFIX}${symbol}`;
export const isCustomSetupId = (id: string) => id.startsWith(CUSTOM_PREFIX);

/**
 * A custom trade as a setup, so it's logged, sized and counted against the
 * account like any other. It has no backtest and no signals; taking one
 * breaks the "playbook setup" rule, so it needs a reason.
 */
export function customSetup(id: string): PlaybookSetup | undefined {
  if (!isCustomSetupId(id)) return undefined;
  const m = CUSTOM_MARKETS.find((x) => x.symbol === id.slice(CUSTOM_PREFIX.length));
  if (!m) return undefined;
  return {
    id,
    symbol: m.symbol,
    platformSymbol: m.platformSymbol,
    strategy: "custom",
    strategyName: "Custom trade",
    interval: "",
    ungradedFullRisk: true, // your own trade: the account's full risk unless graded B
    baseline: { trades: 0, winRatePct: 0, avgR: 0, profitFactor: 0, perWeek: 0, maxDrawdownR: 0, maxLossStreak: 0, weeks: 0 },
  };
}


/** Any setup, retired and custom ones included: for showing logged trades. */
export const setupById = (id: string) => PLAYBOOK_SETUPS.find((s) => s.id === id) ?? RETIRED_SETUPS.find((s) => s.id === id) ?? customSetup(id);
/** What a new trade can be logged on: a playbook setup or a custom trade. */
export const loggableSetupById = (id: string) => activeSetupById(id) ?? customSetup(id);
/** Only setups that still trade: for signals and new trades. */
export const activeSetupById = (id: string) => PLAYBOOK_SETUPS.find((s) => s.id === id);

// Contract size of one lot on the platform, in units of the base asset.
// Standard MT5 specs; check your platform's symbol specification.
export function lotUnits(symbol: string): number {
  const s = symbol.toUpperCase();
  // Index CFDs, measured from the MT5 report's P&L: 0.01 lot of NDX100 lost
  // $14.59 on a 72.93-point move, 0.01 of SPX500 $4.52 on 9.03 points.
  if (s === "NAS100" || s === "NDX100" || s === "US100" || s === "USTEC") return 20;
  if (s === "SPX500" || s === "US500") return 50;
  // WTI crude, measured from the MT5 history: 0.10 lot made $68.00 on a
  // 0.680 move (2026-11-23), so a lot is 1,000 barrels.
  if (s === "USOIL") return 1000;
  if (symbol.startsWith("XAU")) return 100; // ounces
  if (symbol.startsWith("XAG")) return 5000; // ounces
  if (symbol.startsWith("BTC") || symbol.startsWith("ETH")) return 1; // coins
  // FTSE 100 and Brent: no measured size, so from the MT5 terminal's own
  // symbol spec (PB_BarFeed sends it). Unknown until it has.
  if (s === "FTSE100" || s === "UKOIL") return specFor(s)?.contract ?? NaN;
  return 100_000; // currency pairs
}

// Mistakes a closed trade can be tagged with, so the scorecard can say which
// habit costs the most.
export const MISTAKES = [
  { id: "moved-stop", label: "Moved or removed the stop" },
  { id: "closed-early", label: "Closed before stop or target" },
  { id: "late-entry", label: "Entered late or chased" },
  { id: "oversized", label: "Risked more than the plan" },
  { id: "revenge", label: "Revenge or boredom trade" },
  { id: "news", label: "Traded into news" },
] as const;

// Checks the trader ticks by hand: the app can't see these.
export const MANUAL_CHECKS = [
  { id: "news", label: "No high-impact news on this market in the next 30 minutes" },
  { id: "stop-placed", label: "Stop loss is placed on the platform, not just planned" },
  { id: "size-matches", label: "Position size on the platform matches the size here" },
  { id: "calm", label: "Not taking it to win back a loss" },
] as const;
