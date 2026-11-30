import { describe, expect, it } from "vitest";
import { market, marketKey, platformName, sameMarket } from "./market";

describe("market identity", () => {
  it("resolves every spelling of a market to one key and platform name", () => {
    for (const s of ["XAUUSDT", "XAUUSD", "xauusd", "XAU/USD"]) expect(market(s)).toMatchObject({ key: "XAUUSDT", platform: "XAUUSD", kind: "metal" });
    for (const s of ["NAS100", "NDX100", "US100", "USTEC"]) expect(market(s)?.key).toBe("NAS100");
    expect(market("btcusd")?.key).toBe("BTCUSDT");
    expect(market("XTIUSD")?.key).toBe("USOIL");
    expect(market("UK100")?.platform).toBe("FTSE100");
    expect(market("EUR/USD")?.kind).toBe("forex");
    expect(market("DOGEUSD")).toBeUndefined();
  });

  it("names untraded symbols sensibly", () => {
    expect(platformName("US100")).toBe("NDX100");
    expect(platformName("SOLUSDT")).toBe("SOLUSD");
    expect(platformName("something")).toBe("SOMETHING");
    expect(marketKey("xauusd")).toBe("XAUUSDT");
    expect(marketKey("solusdt")).toBe("SOLUSDT");
  });

  it("compares markets, not spellings", () => {
    expect(sameMarket("XAUUSDT", "XAUUSD")).toBe(true);
    expect(sameMarket("NAS100", "us100")).toBe(true);
    expect(sameMarket("XAUUSDT", "XAGUSDT")).toBe(false);
  });
});
