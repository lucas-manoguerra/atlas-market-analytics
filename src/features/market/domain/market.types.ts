export const MARKET_SYMBOLS = ["BTCUSD", "ETHUSD", "SOLUSD", "AAPL", "NVDA", "EURUSD"] as const;

export type MarketSymbol = (typeof MARKET_SYMBOLS)[number] | (string & {});
export const TIMEFRAMES = ["1m", "5m", "15m", "1H", "4H", "1D", "1W"] as const;
export type Timeframe = (typeof TIMEFRAMES)[number];

export type MarketProductType = "spot" | "perpetual" | "future" | "option" | "equity" | "etf" | "cfd" | "forex" | "index" | "commodity" | "mutual-fund" | "fixed-income" | "other";

export const BINANCE_SUPPORTED_SYMBOLS = ["BTCUSD", "ETHUSD", "SOLUSD"] as const satisfies readonly MarketSymbol[];

export function isBinanceSupportedSymbol(symbol: MarketSymbol): boolean {
  return BINANCE_SUPPORTED_SYMBOLS.some((supportedSymbol) => supportedSymbol === symbol);
}

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface MarketInstrument {
  symbol: MarketSymbol;
  ticker: string;
  name: string;
  category: "Crypto" | "Equity" | "Forex" | "CFD" | "Index" | "Commodity" | "Fund" | "Fixed Income" | "Other";
  productType: MarketProductType;
  quoteCurrency: string;
  volumeCurrency: string;
  price: number;
  changePercent: number;
  volume24h: number;
  marketCap: number;
  exchange?: string;
  providerSymbol?: string;
  baseAsset?: string;
  quoteAsset?: string;
  marketRegion?: string;
}

export interface MarketSnapshot extends MarketInstrument {
  providerId: string;
  candles: Candle[];
}

export const MARKET_CATALOG: readonly MarketInstrument[] = [
  { symbol: "BTCUSD", ticker: "BTCUSD", name: "Bitcoin / U.S. Dollar", category: "Crypto", productType: "spot", quoteCurrency: "USD", volumeCurrency: "USD", price: 67_431.2, changePercent: 2.42, volume24h: 28_430_000_000, marketCap: 1_330_000_000_000 },
  { symbol: "ETHUSD", ticker: "ETHUSD", name: "Ethereum / U.S. Dollar", category: "Crypto", productType: "spot", quoteCurrency: "USD", volumeCurrency: "USD", price: 3_521.84, changePercent: 1.86, volume24h: 12_870_000_000, marketCap: 423_000_000_000 },
  { symbol: "SOLUSD", ticker: "SOLUSD", name: "Solana / U.S. Dollar", category: "Crypto", productType: "spot", quoteCurrency: "USD", volumeCurrency: "USD", price: 184.62, changePercent: -0.74, volume24h: 2_140_000_000, marketCap: 82_000_000_000 },
  { symbol: "AAPL", ticker: "AAPL", name: "Apple Inc.", category: "Equity", productType: "equity", quoteCurrency: "USD", volumeCurrency: "USD", price: 228.41, changePercent: 0.92, volume24h: 8_540_000_000, marketCap: 3_420_000_000_000 },
  { symbol: "NVDA", ticker: "NVDA", name: "NVIDIA Corporation", category: "Equity", productType: "equity", quoteCurrency: "USD", volumeCurrency: "USD", price: 143.85, changePercent: 3.18, volume24h: 11_260_000_000, marketCap: 3_510_000_000_000 },
  { symbol: "EURUSD", ticker: "EURUSD", name: "Euro / U.S. Dollar", category: "Forex", productType: "forex", quoteCurrency: "USD", volumeCurrency: "USD", price: 1.0842, changePercent: 0.16, volume24h: 1_920_000_000, marketCap: 0 },
];

export function isMarketSymbol(value: string | null): value is MarketSymbol {
  return value !== null && /^[A-Z0-9][A-Z0-9._:/-]{0,39}$/.test(value);
}

export function isTimeframe(value: string | null): value is Timeframe {
  return value !== null && TIMEFRAMES.some((timeframe) => timeframe === value);
}

export function isMarketProductType(value: unknown): value is MarketProductType {
  return value === "spot" || value === "perpetual" || value === "future" ||
    value === "option" || value === "equity" || value === "etf" ||
    value === "cfd" || value === "forex" || value === "index" || value === "commodity" ||
    value === "mutual-fund" || value === "fixed-income" || value === "other";
}

export function isMarketSnapshot(value: unknown): value is MarketSnapshot {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  const numericFields = ["price", "changePercent", "volume24h", "marketCap"] as const;

  return (
    isMarketSymbol(typeof candidate.symbol === "string" ? candidate.symbol : null) &&
    typeof candidate.name === "string" &&
    typeof candidate.ticker === "string" &&
    typeof candidate.category === "string" &&
    isMarketProductType(candidate.productType) &&
    typeof candidate.providerId === "string" &&
    (candidate.exchange === undefined || typeof candidate.exchange === "string") &&
    (candidate.providerSymbol === undefined || typeof candidate.providerSymbol === "string") &&
    (candidate.marketRegion === undefined || typeof candidate.marketRegion === "string") &&
    typeof candidate.quoteCurrency === "string" &&
    typeof candidate.volumeCurrency === "string" &&
    numericFields.every((field) => typeof candidate[field] === "number" && Number.isFinite(candidate[field])) &&
    Array.isArray(candidate.candles) &&
    candidate.candles.every(isCandle)
  );
}

function isCandle(value: unknown): value is Candle {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;

  return ["time", "open", "high", "low", "close", "volume"].every(
    (field) => typeof candidate[field] === "number" && Number.isFinite(candidate[field]),
  );
}
