import { describe, expect, it } from "vitest";
import { dailyNet, daysTakeaway, extremes, gridTotals, holdSplit, rTakeaway, weekdayHourGrid, type JournalTrade } from "./metrics";

let n = 0;
const trade = (p: Partial<JournalTrade> & Pick<JournalTrade, "pnl" | "time">): JournalTrade => ({ id: `t${++n}`, symbol: "XAUUSD", side: "SHORT", quantity: 1, entryPrice: 100, ...p });

describe("dashboard takeaways", () => {
  it("cuts days in the firm's time zone", () => {
    // 22:30 UTC on the 26th is already the 27th in Athens (UTC+2).
    const ts = [trade({ time: "2026-11-26T21:30:00Z", pnl: -40 }), trade({ time: "2026-11-26T22:30:00Z", pnl: 100 }), trade({ time: "2026-11-27T10:00:00Z", pnl: -20 })];
    expect(dailyNet(ts, "Europe/Athens")).toEqual([
      { day: "2026-11-26", net: -40, count: 1 },
      { day: "2026-11-27", net: 80, count: 2 },
    ]);
    expect(dailyNet(ts, "UTC").map((d) => d.day)).toEqual(["2026-11-26", "2026-11-27"]);
  });

  it("counts green, red and days past the daily stop", () => {
    const days = [
      { day: "a", net: -104, count: 4 },
      { day: "b", net: 183, count: 4 },
      { day: "c", net: -100, count: 2 },
      { day: "d", net: 0, count: 1 },
    ];
    const t = daysTakeaway(days, { dailyStop: 100, profitLock: 150 });
    expect(t).toMatchObject({ green: 1, red: 2, overStop: 1 });
    expect(t.best?.day).toBe("b");
    expect(t.worst?.day).toBe("a");
    expect(daysTakeaway(days, { dailyStop: null, profitLock: null }).overStop).toBe(0);
  });

  it("totals the grid by weekday and hour and finds the extremes", () => {
    const at = (iso: string, pnl: number) => trade({ time: iso, openedAt: iso, pnl });
    const cells = weekdayHourGrid([at("2026-11-23T14:10:00", 50), at("2026-11-23T14:40:00", 30), at("2026-11-24T16:05:00", -40), at("2026-11-25T16:20:00", -10), at("2026-11-25T09:00:00", -500)]);
    const { byWeekday, byHour } = gridTotals(cells);
    expect(byWeekday[0]).toEqual({ key: 0, net: 80, count: 2 });
    expect(byHour[16]).toEqual({ key: 16, net: -50, count: 2 });
    // One trade isn't a pattern: the 09:00 −$500 needs a second trade to count.
    expect(extremes(byHour)).toEqual({ best: { key: 14, net: 80, count: 2 }, worst: { key: 16, net: -50, count: 2 } });
  });

  it("measures R: full losses, big wins and the break-even win rate", () => {
    const r = (pnl: number) => trade({ time: "2026-11-27T10:00:00Z", pnl, initialRiskAmount: 50 });
    const t = rTakeaway([r(-50), r(-59), r(150), r(100), r(-25), trade({ time: "2026-11-27T10:00:00Z", pnl: 5 })]);
    expect(t.count).toBe(5);
    expect(t.fullLosses).toBe(2);
    expect(t.bigWins).toBe(2);
    expect(t.avgWinR).toBeCloseTo(2.5);
    expect(t.avgLossR).toBeCloseTo((1 + 1.18 + 0.5) / 3);
    expect(t.breakevenWinRate).toBeCloseTo(t.avgLossR! / (2.5 + t.avgLossR!));
    expect(t.winRate).toBeCloseTo(0.4);
  });

  it("splits quick trades from held ones", () => {
    expect(holdSplit([{ minutes: 1, net: -33 }, { minutes: 14.9, net: -40 }, { minutes: 70, net: 103 }])).toEqual({
      cutoff: 15,
      quick: { count: 2, net: -73 },
      held: { count: 1, net: 103 },
    });
  });
});
