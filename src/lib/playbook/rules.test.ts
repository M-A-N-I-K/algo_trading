import { describe, expect, it, vi } from "vitest";

// The live playbook changes as setups are re-tested; the rules don't. Two
// retired setups are put back as active fixtures here so these tests keep
// covering strong, mid and low setups and crypto exposure.
vi.mock("./config", async (importOriginal) => {
  const real = await importOriginal<typeof import("./config")>();
  const revive = ["liquidity-reversal-mtf:ETHUSDT:5m", "liquidity-reversal-mtf:BTCUSDT:5m", "smc:XAGUSDT:1h"];
  const fixtures = real.RETIRED_SETUPS.filter((s) => revive.includes(s.id)).map((s) => ({ ...s, retired: undefined }));
  const PLAYBOOK_SETUPS = [...real.PLAYBOOK_SETUPS, ...fixtures];
  const RETIRED_SETUPS = real.RETIRED_SETUPS.filter((s) => !revive.includes(s.id));
  const activeSetupById = (id: string) => PLAYBOOK_SETUPS.find((s) => s.id === id);
  return {
    ...real,
    PLAYBOOK_SETUPS,
    RETIRED_SETUPS,
    PLAYBOOK_SETUP_IDS: new Set(PLAYBOOK_SETUPS.map((s) => s.id)),
    activeSetupById,
    setupById: (id: string) => activeSetupById(id) ?? RETIRED_SETUPS.find((s) => s.id === id) ?? real.customSetup(id),
    loggableSetupById: (id: string) => activeSetupById(id) ?? real.customSetup(id),
  };
});
import { accountById, customSetupId, loggableSetupById, lotUnits, MAX_TRADES_PER_DAY, PLAYBOOK_ACCOUNT, PLAYBOOK_ACCOUNTS, PLAYBOOK_SETUPS, setupById, type PlaybookAccount } from "./config";
import {
  accountStatus as accountStatusOn,
  adherence,
  dayLocks,
  exposureKeys,
  isLiveEntry,
  hardFailures,
  judgeSetup,
  minutesFromRollover,
  platformDay,
  pnlUsd,
  preTradeChecks as preTradeChecksOn,
  rankSignals as rankSignalsOn,
  riskBudget as riskBudgetOn,
  rStats,
  scorecard,
  sizePosition,
  type JournalEntry,
  type TradePlan,
} from "./rules";

// Most tests run on a fixed $5k account at 0.5% risk with 4 slots, so the
// numbers below don't move when the real accounts' sizes change. The real
// accounts have their own tests at the end.
const ACCOUNT: PlaybookAccount = {
  ...PLAYBOOK_ACCOUNT,
  id: "test",
  name: "Test $5k",
  size: 5000,
  maxLossPct: 12,
  dailyLossPct: 4,
  targetPct: 10,
  rules: { ...PLAYBOOK_ACCOUNT.rules, riskPctA: 0.5, riskPctB: 0.25, maxOpen: 4, dailyStopPct: 2, maxLossesPerDay: 99, maxTradesPerDay: MAX_TRADES_PER_DAY },
  // Every setup at full share, so the generic rules below aren't scaled.
  setups: PLAYBOOK_SETUPS.map((s) => ({ id: s.id, riskScale: 1, why: "test" })),
};
const accountStatus = (e: JournalEntry[], now: number, account = ACCOUNT) => accountStatusOn(e, now, account);
const preTradeChecks = (p: TradePlan, e: JournalEntry[], account = ACCOUNT, stopped: string[] = []) => preTradeChecksOn(p, e, account, stopped);
const rankSignals = (rows: Parameters<typeof rankSignalsOn>[0], e: JournalEntry[], now: number, account = ACCOUNT) => rankSignalsOn(rows, e, now, account);
const riskBudget = (symbol: string, grade: "A" | "B" | null, account = ACCOUNT) => riskBudgetOn(symbol, grade, account);

// Wed 11 Nov 2026 12:00 UTC = 14:00 platform time (UTC+2 in winter).
const NOON = Date.UTC(2026, 10, 11, 12, 0);
const ETH_MTF = "liquidity-reversal-mtf:ETHUSDT:5m"; // fixture, strong (avg R 0.6+)
const BTC_MTF = "liquidity-reversal-mtf:BTCUSDT:5m"; // fixture, low
const XAU_SMC = "smc:XAUUSDT:4h"; // mid
const NAS_MACD = "macd-200ema-sr:NAS100:4h"; // mid
const EUR_LR = "liquidity-reversal:EURUSD:1h"; // low
const XAG_SMC = "smc:XAGUSDT:1h"; // fixture, mid
const JPY_LR = "liquidity-reversal:USDJPY:1h"; // retired

let n = 0;
function entry(over: Partial<JournalEntry>): JournalEntry {
  const setup = setupById(over.setupId ?? ETH_MTF)!;
  return {
    id: String(++n),
    accountId: "test",
    setupId: setup.id,
    symbol: setup.symbol,
    side: "LONG",
    grade: "A",
    status: "OPEN",
    entryTime: NOON - 3_600_000,
    entryPrice: 100,
    stopLoss: 95,
    takeProfit: 110,
    quantity: 5,
    lots: 5,
    riskAmount: 25,
    rulesFollowed: true,
    overrideReason: "",
    exitTime: null,
    exitPrice: null,
    pnl: null,
    commission: null,
    swap: null,
    rMultiple: null,
    exitReason: null,
    mistakes: [],
    notes: "",
    ...over,
  };
}
const closed = (pnl: number, exitTime = NOON - 1000, over: Partial<JournalEntry> = {}) =>
  entry({ status: "CLOSED", pnl, rMultiple: pnl / 25, exitTime, exitPrice: pnl < 0 ? 95 : pnl > 0 ? 110 : 100, ...over });

const plan = (over: Partial<TradePlan> = {}): TradePlan => ({
  setupId: ETH_MTF,
  side: "LONG",
  grade: "A",
  entry: 3000,
  stop: 2950,
  target: 3150,
  riskAmount: 25,
  time: NOON,
  ...over,
});
const check = (checks: ReturnType<typeof preTradeChecks>, id: string) => checks.find((c) => c.id === id);
const status = (checks: ReturnType<typeof preTradeChecks>, id: string) => check(checks, id)?.status;

describe("playbook config", () => {
  it("has 11 unique setups, and keeps retired ones apart, each with a reason", async () => {
    const real = await vi.importActual<typeof import("./config")>("./config");
    expect(real.PLAYBOOK_SETUPS).toHaveLength(11);
    expect(new Set(real.PLAYBOOK_SETUPS.map((s) => s.id)).size).toBe(11);
    for (const s of real.PLAYBOOK_SETUPS) expect(s.id).toBe(`${s.strategy}:${s.symbol}:${s.interval}`);
    const active = new Set(real.PLAYBOOK_SETUPS.map((s) => s.id));
    for (const s of real.RETIRED_SETUPS) {
      expect(active.has(s.id)).toBe(false);
      expect(s.retired).toBeTruthy();
      expect(real.setupById(s.id)).toBe(s);
      expect(real.activeSetupById(s.id)).toBeUndefined();
    }
    expect(real.PLAYBOOK_SETUPS.every((s) => !s.retired)).toBe(true);
  });
});

describe("the firm's clock", () => {
  it("uses platform time (UTC+2 in winter, UTC+3 in summer) for the day", () => {
    expect(platformDay(Date.UTC(2026, 10, 11, 21, 59))).toBe("2026-11-11");
    expect(platformDay(Date.UTC(2026, 10, 11, 22, 1))).toBe("2026-11-12");
    expect(platformDay(Date.UTC(2026, 6, 1, 21, 1))).toBe("2026-07-02");
  });
  it("measures the distance to rollover either side of midnight", () => {
    expect(minutesFromRollover(Date.UTC(2026, 10, 11, 21, 50))).toBe(10);
    expect(minutesFromRollover(Date.UTC(2026, 10, 11, 22, 20))).toBe(20);
    expect(minutesFromRollover(NOON)).toBe(600);
  });
});

describe("sizing", () => {
  it("risks half as much on B-grade and skips B-grade currency trades", () => {
    expect(riskBudget("ETHUSDT", "A").amount).toBe(25);
    expect(riskBudget("ETHUSDT", "B").amount).toBe(12.5);
    expect(riskBudget("ETHUSDT", null).amount).toBe(12.5);
    expect(riskBudget("EURUSD", "B").skip).toMatch(/0\.72/);
    expect(riskBudget("EURUSD", "A").skip).toBeNull();
  });
  it("sizes gold in 100-ounce lots", () => {
    // $25 over a $10 stop = 2.5 oz = 0.025 lot → 0.02 lot, $20 at risk.
    const s = sizePosition("XAUUSDT", 4000, 3990, 25)!;
    expect(s.units).toBeCloseTo(2.5);
    expect(s.lots).toBe(0.02);
    expect(s.riskAtLots).toBeCloseTo(20);
    expect(s.belowMinLot).toBe(false);
  });
  it("converts yen pairs to dollars", () => {
    // 50 pips on USD/JPY at 150: $25 / (0.5 / 150) = 7,500 USD.
    const s = sizePosition("USDJPY", 150.5, 150, 25)!;
    expect(s.units).toBeCloseTo(7500);
    expect(s.lots).toBe(0.07);
    expect(pnlUsd("USDJPY", "LONG", 7500, 150.5, 150)).toBeCloseTo(-25, 0);
  });
  it("flags a stop too tight for the smallest lot", () => {
    const s = sizePosition("XAGUSDT", 50, 49, 25)!; // 0.01 lot = 50 oz = $50 at risk
    expect(s.belowMinLot).toBe(true);
    expect(s.riskAtLots).toBeCloseTo(50);
  });
  it("counts commission and spread inside the risk", () => {
    // $25 over a $10 stop plus $0.35/oz costs = 2.415 oz → 0.02 lot, $20.70 lost at the stop.
    const s = sizePosition("XAUUSDT", 4000, 3990, 25, 0.35)!;
    expect(s.units).toBeCloseTo(25 / 10.35);
    expect(s.lots).toBe(0.02);
    expect(s.riskAtLots).toBeCloseTo(20.7);
    expect(s.costAtLots).toBeCloseTo(0.7);
  });
  it("rejects a zero stop distance", () => {
    expect(sizePosition("ETHUSDT", 100, 100, 25)).toBeNull();
  });
});

describe("correlation", () => {
  it("treats BTC and ETH, gold and silver, and USD pairs by dollar direction as one bet", () => {
    expect(exposureKeys("BTCUSDT", "LONG")).toEqual(exposureKeys("ETHUSDT", "LONG"));
    expect(exposureKeys("XAUUSDT", "SHORT")).toEqual(exposureKeys("XAGUSDT", "SHORT"));
    expect(exposureKeys("EURUSD", "LONG")).toEqual(exposureKeys("USDJPY", "SHORT"));
    expect(exposureKeys("EURUSD", "LONG")).not.toEqual(exposureKeys("USDJPY", "LONG"));
  });
});

describe("account status", () => {
  it("counts today's P&L in platform time and the static floor", () => {
    const yesterday = Date.UTC(2026, 10, 10, 12);
    const s = accountStatus([closed(100, yesterday), closed(-30), entry({ riskAmount: 25 })], NOON);
    expect(s.balance).toBe(5070);
    expect(s.todayPnl).toBe(-30);
    expect(s.dayOpenBalance).toBe(5100);
    expect(s.firmDailyLimit).toBeCloseTo(204);
    expect(s.floor).toBe(4400);
    expect(s.openRisk).toBe(25);
    expect(s.roomToFloor).toBe(645);
    expect(s.dailyStopHit).toBe(false);
  });
  it("starts from the platform balance when there was P&L before the playbook", () => {
    // $4,850 on the platform after a $150 loss: the floor stays at $4,400.
    const account = { ...ACCOUNT, priorPnl: -150 };
    const s = accountStatus([entry({ riskAmount: 25 })], NOON, account);
    expect(s.balance).toBe(4850);
    expect(s.floor).toBe(4400);
    expect(s.roomToFloor).toBe(425);
    expect(s.toTarget).toBe(650);
    expect(s.firmDailyLimit).toBeCloseTo(194);
    // A loss that touches $4,400 now is $450 away, not $600.
    expect(status(preTradeChecks(plan({ riskAmount: 25 }), [closed(-425, Date.UTC(2026, 10, 2))], account), "floor")).toBe("fail");
    expect(status(preTradeChecks(plan({ riskAmount: 25 }), [closed(-425, Date.UTC(2026, 10, 2))]), "floor")).toBe("pass");
  });
  it("stops the day at −2% and flags the target", () => {
    expect(accountStatus([closed(-100)], NOON).dailyStopHit).toBe(true);
    expect(accountStatus([closed(500, Date.UTC(2026, 10, 1))], NOON).targetReached).toBe(true);
  });
});

describe("pre-trade checks", () => {
  it("passes a clean A-grade playbook trade", () => {
    const checks = preTradeChecks(plan({ signalEntry: 3000 }), []);
    expect(hardFailures(checks)).toEqual([]);
    expect(checks.filter((c) => c.status !== "pass")).toEqual([]);
  });
  it("fails a setup that isn't in the playbook", () => {
    expect(status(preTradeChecks(plan({ setupId: "vwap:ETHUSDT:5m" }), []), "setup")).toBe("fail");
  });
  it("allows your own trade: a warning, not a rule break, and it still counts on the account", () => {
    const id = customSetupId("BTCUSDT");
    expect(loggableSetupById(id)?.platformSymbol).toBe("BTCUSD");
    expect(setupById(id)?.strategyName).toBe("Custom trade");
    expect(loggableSetupById("custom:NOPE")).toBeUndefined();
    const checks = preTradeChecks(plan({ setupId: id, side: "SHORT", entry: 73000, stop: 73500, target: 72000 }), []);
    expect(status(checks, "setup")).toBe("warn");
    expect(hardFailures(checks)).toEqual([]);
    // Ungraded, it gets the account's full risk, even on the A-grade-only Pro.
    const pro = PLAYBOOK_ACCOUNTS.find((a) => a.id === "pro-5k")!;
    expect(hardFailures(preTradeChecks(plan({ setupId: id, grade: null, riskAmount: 25 }), [], pro))).toEqual([]);
    expect(status(preTradeChecks(plan({ setupId: id, grade: null, riskAmount: 40 }), [], pro), "risk")).toBe("fail");
    // Its market still counts for doubling up: an open ETH short is the same crypto bet.
    expect(status(preTradeChecks(plan({ setupId: id, side: "SHORT", entry: 73000, stop: 73500 }), [entry({ side: "SHORT" })]), "overlap")).toBe("fail");
  });
  it("fails a stop on the wrong side and oversized risk", () => {
    const checks = preTradeChecks(plan({ stop: 3050, riskAmount: 40 }), []);
    expect(status(checks, "stop")).toBe("fail");
    expect(status(checks, "risk")).toBe("fail");
  });
  it("allows half size on B-grade but not full size", () => {
    expect(status(preTradeChecks(plan({ grade: "B", riskAmount: 12.5 }), []), "risk")).toBe("pass");
    expect(status(preTradeChecks(plan({ grade: "B", riskAmount: 25 }), []), "risk")).toBe("fail");
  });
  it("fails B-grade currency trades", () => {
    expect(status(preTradeChecks(plan({ setupId: EUR_LR, grade: "B", entry: 1.1, stop: 1.09, target: 1.13, riskAmount: 12.5 }), []), "grade")).toBe("fail");
  });
  it("fails when all slots are full", () => {
    const open = [entry({ setupId: XAU_SMC }), entry({ setupId: JPY_LR }), entry({ setupId: EUR_LR, side: "SHORT" }), entry({ setupId: BTC_MTF, side: "SHORT" })];
    expect(status(preTradeChecks(plan(), open), "slots")).toBe("fail");
  });
  it("fails a second crypto long, and a USD double-up", () => {
    expect(status(preTradeChecks(plan(), [entry({ setupId: BTC_MTF })]), "overlap")).toBe("fail");
    expect(status(preTradeChecks(plan(), [entry({ setupId: BTC_MTF, side: "SHORT" })]), "overlap")).toBe("pass");
    // Long USD/JPY (a trade logged before that setup was retired) is long the dollar, like short EUR/USD.
    const longJpy = entry({ setupId: JPY_LR, side: "LONG" });
    expect(status(preTradeChecks(plan({ setupId: EUR_LR, side: "SHORT", entry: 1.1, stop: 1.102, target: 1.094 }), [longJpy]), "overlap")).toBe("fail");
  });
  it("sees an MT5-spelled trade as the same market", () => {
    const check = preTradeChecks(plan({ setupId: BTC_MTF, entry: 73000, stop: 72500, target: 74000 }), [entry({ setupId: BTC_MTF, symbol: "BTCUSD" })]).find((c) => c.id === "overlap");
    expect(check?.status).toBe("fail");
    expect(check?.detail).toBe("Already long BTCUSD.");
  });
  it("fails after the daily stop and when the worst case would breach the firm's limits", () => {
    expect(status(preTradeChecks(plan(), [closed(-100)]), "daily-stop")).toBe("fail");
    // −$90 closed today and $100 open at risk: one more $25 loss reaches −$215, past the $200 limit.
    const open = [entry({ setupId: XAU_SMC, riskAmount: 50 }), entry({ setupId: JPY_LR, riskAmount: 50 })];
    expect(status(preTradeChecks(plan(), [closed(-90), ...open]), "firm-daily")).toBe("fail");
    // $575 lost overall: one more $25 loss touches the $4,400 floor.
    expect(status(preTradeChecks(plan(), [closed(-575, Date.UTC(2026, 10, 2))]), "floor")).toBe("fail");
  });
  it("warns, without breaking a rule, on chasing and rollover", () => {
    const checks = preTradeChecks(plan({ entry: 3020, signalEntry: 3000, time: Date.UTC(2026, 10, 11, 22, 10) }), []);
    expect(status(checks, "chase")).toBe("warn");
    expect(status(checks, "rollover")).toBe("warn");
    expect(hardFailures(checks)).toEqual([]);
  });
});

describe("signal ranking", () => {
  const sig = (id: string, grade: "A" | "B", side: "LONG" | "SHORT" = "LONG", statusName: "new" | "open" = "new") => ({
    id,
    lastClose: 100,
    lastCloseTime: NOON,
    signal: { status: statusName, side, signalTime: NOON, entry: 100, stop: side === "LONG" ? 98 : 102, target: side === "LONG" ? 106 : 94, rr: 3, exitPrice: null, exitTime: null, rMultiple: null, grade },
  });
  // EUR/USD at a real price, so the smallest lot fits the risk budget.
  const fx = (id: string, grade: "A" | "B") => {
    const x = sig(id, grade);
    return { ...x, lastClose: 1.1, signal: { ...x.signal, entry: 1.1, stop: 1.098, target: 1.106 } };
  };
  // Silver at a real price, for the same reason.
  const ag = (id: string, grade: "A" | "B", statusName: "new" | "open" = "new") => {
    const x = sig(id, grade, "LONG", statusName);
    return { ...x, lastClose: 30, signal: { ...x.signal, entry: 30, stop: 29.9, target: 30.3 } };
  };
  it("orders by tier, new before running, then setup average R, and drops non-playbook and retired rows", () => {
    const ranked = rankSignals([sig(XAU_SMC, "B"), sig(BTC_MTF, "A", "SHORT"), ag(XAG_SMC, "A", "open"), sig(NAS_MACD, "A"), sig(JPY_LR, "A"), sig("vwap:ETHUSDT:5m", "A")], [], NOON);
    expect(ranked.map((r) => r.setup.id)).toEqual([NAS_MACD, XAG_SMC, BTC_MTF, XAU_SMC]);
    expect(ranked.map((r) => r.tier)).toEqual(["A+", "A+", "A", "B"]);
  });
  it("tiers A-grade signals by setup strength", () => {
    const ranked = rankSignals([sig(BTC_MTF, "A"), ag(XAG_SMC, "A"), sig(ETH_MTF, "A")], [], NOON);
    expect(ranked.map((r) => [r.setup.id, r.tier])).toEqual([[ETH_MTF, "S"], [XAG_SMC, "A+"], [BTC_MTF, "A"]]);
    expect(ranked.every((r) => r.riskPct === ACCOUNT.rules.riskPctA)).toBe(true);
  });
  it("makes B-grade forex, B on an A-only account, and chasing a C with no risk", () => {
    expect(rankSignals([fx(EUR_LR, "B")], [], NOON)[0]).toMatchObject({ tier: "C", riskPct: 0 });
    expect(rankSignals([sig(XAU_SMC, "B")], [], NOON)[0]).toMatchObject({ tier: "B", riskPct: ACCOUNT.rules.riskPctB });
    const pro = accountById("pro-5k")!;
    expect(rankSignalsOn([sig(XAU_SMC, "B")], [], NOON, pro)[0].tier).toBe("C");
    const late = { ...sig(BTC_MTF, "A", "SHORT", "open"), lastClose: 99 }; // 0.5R past the entry
    expect(rankSignals([late], [], NOON)[0].tier).toBe("C");
  });
  it("puts signals you can take ahead of blocked ones of a higher tier", () => {
    const ranked = rankSignals([sig(ETH_MTF, "A"), ag(XAG_SMC, "A")], [entry({ setupId: ETH_MTF })], NOON);
    expect(ranked.map((r) => [r.setup.id, r.tier, r.takeable])).toEqual([[XAG_SMC, "A+", true], [ETH_MTF, "S", false]]);
  });
  it("sizes each signal from its grade and marks blocked ones", () => {
    const ranked = rankSignals([sig(ETH_MTF, "A")], [entry({ setupId: BTC_MTF })], NOON);
    expect(ranked[0].plan?.riskAmount).toBeLessThanOrEqual(25);
    expect(ranked[0].takeable).toBe(false);
  });
});

describe("scorecard", () => {
  const setup = setupById(ETH_MTF)!;
  it("computes R statistics", () => {
    const s = rStats([2, -1, -1, 3, -1]);
    expect(s.trades).toBe(5);
    expect(s.winRatePct).toBe(40);
    expect(s.sumR).toBe(2);
    expect(s.profitFactor).toBeCloseTo(5 / 3);
    expect(s.maxDrawdownR).toBe(2);
    expect(s.lossStreak).toBe(1);
  });
  it("waits for enough trades, watches long streaks and pauses losing setups", () => {
    expect(judgeSetup(setup, rStats([])).verdict).toBe("no-trades");
    expect(judgeSetup(setup, rStats([1, -1, 2])).verdict).toBe("collecting");
    expect(judgeSetup(setup, rStats(Array(8).fill(-1))).verdict).toBe("watch");
    const losing = Array.from({ length: 26 }, (_, i) => (i % 3 === 0 ? 1.5 : -1));
    expect(judgeSetup(setup, rStats(losing)).verdict).toBe("pause");
    const fine = Array.from({ length: 12 }, (_, i) => (i % 2 === 0 ? 2 : -1));
    expect(judgeSetup(setup, rStats(fine)).verdict).toBe("on-track");
  });
  it("lists a retired setup only when trades were logged on it, marked retired", () => {
    const ids = (e: JournalEntry[]) => scorecard(e).map((r) => r.setup.id);
    expect(ids([])).toEqual(PLAYBOOK_SETUPS.map((s) => s.id));
    const card = scorecard([closed(-25, NOON - 1000, { setupId: JPY_LR, symbol: "USDJPY" })]);
    const jpy = card.find((r) => r.setup.id === JPY_LR)!;
    expect(card).toHaveLength(PLAYBOOK_SETUPS.length + 1);
    expect(jpy.verdict).toBe("retired");
    expect(jpy.live.trades).toBe(1);
  });
  it("blocks new trades on a retired setup", () => {
    const checks = preTradeChecks(plan({ setupId: JPY_LR, entry: 150, stop: 151, target: 147, side: "SHORT" }), []);
    expect(status(checks, "setup")).toBe("fail");
    expect(checks.find((c) => c.id === "setup")?.detail).toMatch(/^Retired/);
  });
  it("splits results by whether the rules were followed and ranks mistakes by cost", () => {
    const a = adherence([
      closed(50),
      closed(-25, NOON, { rulesFollowed: false }),
      closed(-50, NOON, { mistakes: ["moved-stop"] }),
      closed(-25, NOON, { mistakes: ["late-entry"] }),
      entry({}),
    ]);
    expect(a.followed.trades).toBe(1);
    expect(a.broken.trades).toBe(3);
    expect(a.mistakes.map((m) => m.id)).toEqual(["moved-stop", "late-entry"]);
  });
});

describe("the two prop accounts", () => {
  const flex = accountById("flex-10k")!;
  const pro = accountById("pro-5k")!;
  const FLEX_NAS = "sr-sweep-trendline:NAS100:1h"; // Flex's own
  const nas = { entry: 25_000, stop: 24_950, target: 25_150 };
  const flexPlan = (over: Partial<TradePlan> = {}) => plan({ setupId: FLEX_NAS, ...nas, riskAmount: 30, ...over });
  const proPlan = (over: Partial<TradePlan> = {}) => plan({ setupId: NAS_MACD, ...nas, riskAmount: 25, ...over });
  const lossOn = (account: PlaybookAccount, pnl: number, over: Partial<JournalEntry> = {}) => closed(pnl, NOON - 1000, { accountId: account.id, riskAmount: Math.abs(pnl), ...over });

  it("matches the limits on the firm's dashboards", () => {
    expect(PLAYBOOK_ACCOUNTS.map((a) => a.id)).toEqual(["flex-10k", "pro-5k"]);
    const f = accountStatusOn([], NOON, flex);
    expect([f.floor, f.firmDailyLimit, f.targetBalance, f.ownDailyStop]).toEqual([8800, 400, 11000, 100]);
    const p = accountStatusOn([], NOON, pro);
    expect([p.floor, p.firmDailyLimit, p.targetBalance, p.ownDailyStop]).toEqual([4700, 150, 5300, 75]);
  });
  it("risks $30/$15 on the Flex (0.3%) and $25 A-grade only on the Pro (0.5%)", () => {
    expect(riskBudgetOn("ETHUSDT", "A", flex).amount).toBe(30);
    expect(riskBudgetOn("ETHUSDT", "B", flex).amount).toBe(15);
    expect(riskBudgetOn("EURUSD", "B", flex).skip).toMatch(/0\.72/);
    expect(riskBudgetOn("ETHUSDT", "A", pro).amount).toBe(25);
    expect(riskBudgetOn("ETHUSDT", "B", pro).skip).toMatch(/A-grade trades only/);
    expect(riskBudgetOn("ETHUSDT", null, pro).skip).toMatch(/A-grade trades only/);
    expect(status(preTradeChecksOn(proPlan({ grade: "B", riskAmount: 12.5 }), [], pro), "grade")).toBe("fail");
    expect(hardFailures(preTradeChecksOn(flexPlan(), [], flex))).toEqual([]);
    expect(hardFailures(preTradeChecksOn(proPlan(), [], pro))).toEqual([]);
  });
  it("takes an ungradedFullRisk setup at full risk though it has no grade", () => {
    const onFlex = { ...setupById(FLEX_NAS)!, ungradedFullRisk: true };
    const onPro = { ...setupById(NAS_MACD)!, ungradedFullRisk: true };
    expect(riskBudgetOn("NAS100", null, flex, onFlex).amount).toBe(30);
    expect(riskBudgetOn("NAS100", null, pro, onPro)).toMatchObject({ amount: 25, skip: null });
    // Other ungraded setups keep the B-grade rule.
    expect(riskBudgetOn("NAS100", null, pro).skip).toMatch(/A-grade trades only/);
  });
  it("allows 2 open trades", () => {
    const open = [entry({ accountId: flex.id, setupId: XAU_SMC, riskAmount: 50 })];
    expect(status(preTradeChecksOn(flexPlan(), open, flex), "slots")).toBe("pass");
    open.push(entry({ accountId: flex.id, setupId: JPY_LR, riskAmount: 50 }));
    expect(status(preTradeChecksOn(flexPlan(), open, flex), "slots")).toBe("fail");
  });
  it("stops the Flex after 2 losses, not counting breakeven exits", () => {
    expect(accountStatusOn([lossOn(flex, -40)], NOON, flex).dailyStopHit).toBe(false);
    expect(accountStatusOn([lossOn(flex, -40), lossOn(flex, -2, { exitReason: "breakeven" })], NOON, flex).dailyStopHit).toBe(false);
    // A stop trailed to entry, logged as "stop": closed at entry on price, down only on costs.
    const trailed = lossOn(flex, -3, { exitReason: "stop" });
    expect(accountStatusOn([lossOn(flex, -40), { ...trailed, exitPrice: trailed.entryPrice }], NOON, flex).lossesToday).toBe(1);
    const s = accountStatusOn([lossOn(flex, -40), lossOn(flex, -40)], NOON, flex);
    expect(s.lossesToday).toBe(2);
    expect(s.dailyStopHit).toBe(true);
    expect(check(preTradeChecksOn(flexPlan(), [lossOn(flex, -40), lossOn(flex, -40)], flex), "daily-stop")).toMatchObject({ status: "fail", detail: "2 losing trades today; you stop after 2" });
  });
  it("caps the Flex at 1 trade a day; the Pro has no cap of its own", () => {
    const one = [closed(1, NOON - 1000, { accountId: flex.id, entryTime: NOON - 2000 })];
    expect(status(preTradeChecksOn(flexPlan(), [], flex), "account-trades")).toBe("pass");
    expect(check(preTradeChecksOn(flexPlan(), one, flex), "account-trades")).toMatchObject({ status: "fail", detail: "1 of 1 trades taken today on this account" });
    expect(preTradeChecksOn(proPlan(), [], pro).some((c) => c.id === "account-trades")).toBe(false);
  });
  it("takes no new trades from 18:00 platform time", () => {
    // 15:59 UTC = 17:59 platform time in winter; 16:00 UTC = 18:00.
    expect(status(preTradeChecksOn(proPlan({ time: Date.UTC(2026, 10, 11, 15, 59) }), [], pro), "late-entry")).toBe("pass");
    expect(status(preTradeChecksOn(proPlan({ time: Date.UTC(2026, 10, 11, 16, 0) }), [], pro), "late-entry")).toBe("fail");
  });
  it("locks the day only on the rules that end it, and only for a trade entered now", () => {
    const stopped = preTradeChecksOn(proPlan(), [lossOn(pro, -25)], pro);
    expect(dayLocks(stopped).map((c) => c.id)).toEqual(["daily-stop"]);
    // Oversized is a rule break, but not one that ends the day.
    expect(dayLocks(preTradeChecksOn(proPlan({ riskAmount: 40 }), [], pro))).toEqual([]);
    expect(isLiveEntry(NOON, NOON + 5 * 60_000)).toBe(true);
    expect(isLiveEntry(NOON, NOON + 60 * 60_000)).toBe(false);
  });
  it("judges a trade logged afterwards as things stood at its entry", () => {
    const later = [lossOn(flex, -40, { exitTime: NOON + 1000 }), lossOn(flex, -40, { exitTime: NOON + 2000 })];
    expect(accountStatusOn(later, NOON, flex).dailyStopHit).toBe(false);
    expect(accountStatusOn(later, NOON + 3000, flex).dailyStopHit).toBe(true);
    // A trade closed after `now` was still open then.
    expect(accountStatusOn([lossOn(flex, -40, { exitTime: NOON + 1000 })], NOON, flex).openCount).toBe(1);
  });
  it("stops the Pro after one loss, at the profit lock, and at 6 trades across accounts", () => {
    expect(accountStatusOn([lossOn(pro, -25)], NOON, pro).dailyStopHit).toBe(true);
    expect(status(preTradeChecksOn(flexPlan(), [closed(90, NOON - 1000, { accountId: flex.id })], flex), "profit-lock")).toBe("fail"); // 3R at 0.3%
    expect(status(preTradeChecksOn(flexPlan(), [closed(89, NOON - 1000, { accountId: flex.id })], flex), "profit-lock")).toBe("pass");
    expect(status(preTradeChecksOn(proPlan(), [closed(75, NOON - 1000, { accountId: pro.id })], pro), "profit-lock")).toBe("fail"); // 3R at 0.5%
    expect(status(preTradeChecksOn(proPlan(), [closed(74, NOON - 1000, { accountId: pro.id })], pro), "profit-lock")).toBe("pass");
    const three = [1, 2, 3].map((i) => closed(1, NOON - i * 1000, { accountId: flex.id, entryTime: NOON - i * 2000 }));
    expect(status(preTradeChecksOn(flexPlan(), three, flex, [], 2), "day-trades")).toBe("pass");
    expect(status(preTradeChecksOn(flexPlan(), three, flex, [], 3), "day-trades")).toBe("fail");
  });
  it("keeps closed losses plus open risk inside the own daily stop", () => {
    // −$50 today and $50 open: another $50 could reach −$150, past the $100 stop.
    const entries = [lossOn(flex, -50), entry({ accountId: flex.id, setupId: XAU_SMC, riskAmount: 50 })];
    expect(status(preTradeChecksOn(flexPlan(), entries, flex), "own-daily")).toBe("fail");
    // Two fresh trades fit exactly: −$100 worst case, with room for lot rounding.
    expect(status(preTradeChecksOn(flexPlan({ riskAmount: 51.5 }), [entry({ accountId: flex.id, setupId: XAU_SMC, riskAmount: 50 })], flex), "own-daily")).toBe("pass");
    // Pro: $37.50 open plus $25 new fits inside its $75 stop.
    expect(status(preTradeChecksOn(proPlan(), [entry({ accountId: pro.id, setupId: XAU_SMC, riskAmount: 37.5 })], pro), "own-daily")).toBe("pass");
    expect(status(preTradeChecksOn(proPlan(), [lossOn(pro, -37.5), entry({ accountId: pro.id, setupId: XAU_SMC, riskAmount: 37.5 })], pro), "own-daily")).toBe("fail");
  });
  it("warns, without blocking, when another account hit its daily stop", () => {
    const checks = preTradeChecksOn(flexPlan(), [], flex, [pro.name]);
    expect(status(checks, "linked-stop")).toBe("warn");
    expect(hardFailures(checks).some((c) => c.id === "linked-stop")).toBe(false);
    expect(checks.find((c) => c.id === "linked-stop")?.detail).toContain(pro.name);
    expect(preTradeChecksOn(flexPlan(), [], flex).some((c) => c.id === "linked-stop")).toBe(false);
  });
  it("uses the Pro's 6% floor", () => {
    // $250 lost overall: one more $25 loss would leave $4,725, still above $4,700; $280 lost would not.
    expect(status(preTradeChecksOn(proPlan(), [closed(-250, Date.UTC(2026, 10, 2), { accountId: pro.id })], pro), "floor")).toBe("pass");
    const checks = preTradeChecksOn(proPlan(), [closed(-280, Date.UTC(2026, 10, 2), { accountId: pro.id })], pro);
    expect(status(checks, "floor")).toBe("fail");
    expect(checks.find((c) => c.id === "floor")?.label).toContain("6%");
  });
  it("gives each account its own setups, none shared, at their risk share", () => {
    const ids = new Set(PLAYBOOK_SETUPS.map((s) => s.id));
    for (const a of PLAYBOOK_ACCOUNTS) for (const x of a.setups) expect(ids.has(x.id), x.id).toBe(true);
    const [f, p] = PLAYBOOK_ACCOUNTS.map((a) => a.setups.map((x) => x.id));
    expect(f.filter((id) => p.includes(id))).toEqual([]);
    const gbp = setupById("liquidity-reversal:GBPUSD:1h")!;
    expect(riskBudgetOn("GBPUSD", "A", flex, gbp).amount).toBe(15);
  });
  it("sizes the other setups at half risk, with a warning that breaks no rule", () => {
    expect(riskBudgetOn("NAS100", "A", flex, setupById(NAS_MACD)!).amount).toBe(15);
    expect(riskBudgetOn("NAS100", "A", pro, setupById(FLEX_NAS)!).amount).toBe(12.5);
    const checks = preTradeChecksOn(flexPlan({ setupId: NAS_MACD, riskAmount: 15 }), [], flex);
    expect(checks.find((c) => c.id === "account-plan")).toMatchObject({ status: "warn", hard: false });
    expect(hardFailures(checks)).toEqual([]);
    // Full risk on an other setup is oversized.
    expect(status(preTradeChecksOn(flexPlan({ setupId: NAS_MACD, riskAmount: 30 }), [], flex), "risk")).toBe("fail");
    expect(status(preTradeChecksOn(flexPlan(), [], flex), "account-plan")).toBe("pass");
  });
  it("ranks the account's own setups ahead of the others, and marks which is which", () => {
    const row = (id: string) => ({ id, lastClose: 25_000, lastCloseTime: NOON, signal: { status: "new" as const, side: "LONG" as const, signalTime: NOON, entry: 25_000, stop: 24_950, target: 25_150, rr: 3, exitPrice: null, exitTime: null, rMultiple: null, grade: "A" as const } });
    const ranked = rankSignalsOn([row(NAS_MACD), row(FLEX_NAS)], [], NOON, flex);
    expect(ranked.map((r) => [r.setup.id, r.inPlan, r.riskPct])).toEqual([[FLEX_NAS, true, 0.3], [NAS_MACD, false, 0.15]]);
    expect(ranked[1].tierReason).toMatch(/Not one of this account's setups/);
  });
});

describe("index lot sizes", () => {
  it("sizes NAS100 as the platform's 20-unit lot, not a currency lot", () => {
    expect(lotUnits("NAS100")).toBe(20);
    expect(lotUnits("NDX100")).toBe(20);
    expect(lotUnits("USOIL")).toBe(1000);
    // 1% of $10k on a 50-point stop: $100 / (50 × 20) = 0.1 lot
    expect(sizePosition("NAS100", 25_000, 24_950, 100)?.lots).toBeCloseTo(0.1, 5);
  });
});
