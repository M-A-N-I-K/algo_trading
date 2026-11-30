// Market identity: one place that knows every name a market goes by.
//
// A market has a key (what the app stores and its data feeds use: XAUUSDT,
// NAS100) and a platform name (what MT5 and the prop firm show: XAUUSD,
// NDX100). Journals, MT5 exports and data feeds spell markets differently
// (xauusd, US100, USTEC, XTIUSD, EUR/USD…); `market()` resolves any of them.

export type MarketKind = "crypto" | "metal" | "forex" | "index" | "commodity";

export interface Market {
  /** The app's key: stored on trades and used by the data feeds. */
  key: string;
  /** The name the trading platform shows. */
  platform: string;
  kind: MarketKind;
}

const m = (key: string, platform: string, kind: MarketKind): Market => ({ key, platform, kind });

/** Every market the prop accounts trade. */
export const MARKETS: readonly Market[] = [
  m("XAUUSDT", "XAUUSD", "metal"),
  m("XAGUSDT", "XAGUSD", "metal"),
  m("BTCUSDT", "BTCUSD", "crypto"),
  m("ETHUSDT", "ETHUSD", "crypto"),
  m("NAS100", "NDX100", "index"),
  m("SPX500", "SPX500", "index"),
  m("FTSE100", "FTSE100", "index"),
  m("UKOIL", "UKOIL", "commodity"),
  m("USOIL", "USOIL", "commodity"),
  m("EURUSD", "EURUSD", "forex"),
  m("GBPUSD", "GBPUSD", "forex"),
  m("USDJPY", "USDJPY", "forex"),
  m("AUDUSD", "AUDUSD", "forex"),
  m("USDCAD", "USDCAD", "forex"),
  m("USDCHF", "USDCHF", "forex"),
  m("NZDUSD", "NZDUSD", "forex"),
  m("EURJPY", "EURJPY", "forex"),
  m("GBPAUD", "GBPAUD", "forex"),
];

// Other names brokers and feeds use, to the market's key.
const ALIASES: Record<string, string> = {
  US100: "NAS100",
  USTEC: "NAS100",
  NDX100: "NAS100",
  US500: "SPX500",
  UK100: "FTSE100",
  BRENT: "UKOIL",
  WTI: "USOIL",
  XTIUSD: "USOIL",
  USOUSD: "USOIL",
};

const BY_NAME = new Map<string, Market>();
for (const x of MARKETS) {
  BY_NAME.set(x.key, x);
  BY_NAME.set(x.platform, x);
  if (x.key.endsWith("USDT")) BY_NAME.set(x.key.slice(0, -1), x); // XAUUSD for XAUUSDT
}
for (const [alias, key] of Object.entries(ALIASES)) BY_NAME.set(alias, BY_NAME.get(key)!);

const clean = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, "");

/** The market behind any spelling of its name, or undefined for a market the accounts don't trade. */
export function market(raw: string): Market | undefined {
  return BY_NAME.get(clean(raw));
}

/** The platform's name for a symbol. Untraded symbols keep their name, with a USDT quote shown as USD. */
export function platformName(raw: string): string {
  return market(raw)?.platform ?? raw.toUpperCase().replace(/USDT$/, "USD");
}

/** The app's key for a symbol, or the symbol uppercased when it isn't a traded market. */
export function marketKey(raw: string): string {
  return market(raw)?.key ?? raw.toUpperCase();
}

/** Do two symbols name the same market (XAUUSDT and xauusd, NAS100 and US100)? */
export function sameMarket(a: string, b: string): boolean {
  return marketKey(a) === marketKey(b);
}
