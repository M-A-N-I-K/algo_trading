import { describe, expect, it } from "vitest";
import { daysText, equityText, groupText, holdText, rText, timingText } from "./takeaways";

// Takeaways put a word joiner after a minus sign; compare without it.
const c = (s: string | null) => s?.replaceAll("⁠", "") ?? null;

describe("chart takeaways", () => {
  it("says where equity stands against its best", () => {
    expect(equityText([])).toBeNull();
    const s = [
      { time: 1, gross: 110, net: 100, drawdown: 0 },
      { time: 2, gross: 70, net: 55, drawdown: -45 },
    ];
    expect(c(equityText(s))).toBe("Net +$55.00 after 2 trades, $45.00 below your best of +$100.00. Fees and funding took $15.00.");
    expect(c(equityText([{ time: 1, gross: 10, net: 10, drawdown: 0 }]))).toBe("Net +$10.00 after 1 trade, at its high.");
  });

  it("counts days past the daily stop and names the extremes", () => {
    const t = { green: 2, red: 3, overStop: 1, best: { day: "2026-11-25", net: 185.6, count: 9 }, worst: { day: "2026-11-23", net: -239.45, count: 7 } };
    expect(c(daysText(t, { dailyStop: 100, profitLock: 150 }))).toBe(
      "2 green days, 3 red. One day closed past the $100 daily stop. Worst Mon 23 Nov, −$239.45. Best Wed 25 Nov, +$185.60.",
    );
    expect(c(daysText({ ...t, overStop: 0 }, { dailyStop: null, profitLock: null }))).toBe("2 green days, 3 red. Worst Mon 23 Nov, −$239.45. Best Wed 25 Nov, +$185.60.");
  });

  it("compares the win rate with the break-even one", () => {
    const r = { count: 10, fullLosses: 6, bigWins: 3, avgWinR: 2.3, avgLossR: 1.1, breakevenWinRate: 1.1 / 3.4, winRate: 0.3 };
    expect(c(rText(r))).toBe(
      "6 of 10 trades lost a full 1R or more; 3 made 2R or more. With wins of +2.3R and losses of −1.1R on average, you break even winning 32% of trades; you only win 30%.",
    );
    expect(rText({ ...r, winRate: 0.4 })).toContain("; you win 40%.");
  });

  it("names the worst hour and weekday", () => {
    const hours = Array.from({ length: 24 }, (_, key) => ({ key, net: key === 16 ? -50 : key === 14 ? 80 : 0, count: key === 16 || key === 14 ? 2 : 0 }));
    const days = Array.from({ length: 7 }, (_, key) => ({ key, net: key === 0 ? -239 : 0, count: key === 0 ? 7 : 0 }));
    expect(c(timingText(hours, days))).toBe("Worst hour 16:00, −$50.00 over 2 trades. Best 14:00, +$80.00 over 2 trades. Mondays cost you the most: −$239.00.");
  });

  it("never breaks a line between the minus and the amount", () => {
    expect(holdText({ cutoff: 15, quick: { count: 1, net: -5 }, held: { count: 1, net: 5 } })).toContain("−⁠$5.00");
  });

  it("splits quick and held trades, and names the best and worst group", () => {
    expect(c(holdText({ cutoff: 15, quick: { count: 3, net: -100 }, held: { count: 2, net: 250 } }))).toBe(
      "Closed within 15m: 3 trades, −$100.00. Held 15m or longer: 2 trades, +$250.00.",
    );
    const row = (key: string, net: number, count: number) => ({ key, net, count, wins: 0, winRate: 0, gross: net, fees: 0, funding: 0 });
    expect(c(groupText([row("NAS100", -115.7, 7), row("BTCUSD", 33.96, 4), row("XAUUSD", -65.78, 17)]))).toBe(
      "BTCUSD made the most: +$33.96 over 4 trades. NAS100 lost the most: −$115.70 over 7 trades.",
    );
  });
});
