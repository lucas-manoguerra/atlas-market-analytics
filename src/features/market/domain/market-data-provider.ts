import type { Candle, MarketProductType, MarketSnapshot, MarketSymbol, Timeframe } from "./market.types";

export type MarketAssetClass =
  | "equities"
  | "etfs"
  | "forex"
  | "crypto"
  | "futures"
  | "options"
  | "indices"
  | "commodities"
  | "cfds";

export type MarketFeedCapability = "rest" | "websocket" | "historical" | "snapshots" | "fundamentals";

export interface MarketSymbolSearchProvider {
  id: string;
  displayName: string;
  exchangeCode: string;
  productType: MarketProductType;
  supportedSymbols: readonly MarketSymbol[];
  tickerForSymbol: (symbol: MarketSymbol) => string;
}

export const MARKET_SYMBOL_SEARCH_PROVIDERS: readonly MarketSymbolSearchProvider[] = [
  {
    id: "binance-spot",
    displayName: "Binance",
    exchangeCode: "BINANCE",
    productType: "spot",
    supportedSymbols: ["BTCUSD", "ETHUSD", "SOLUSD"],
    tickerForSymbol: (symbol) => `${symbol.replace("USD", "")}USDT`,
  },
  {
    id: "binance-usdm-futures",
    displayName: "Binance USDⓈ-M",
    exchangeCode: "BINANCE",
    productType: "perpetual",
    supportedSymbols: ["BTCUSD", "ETHUSD", "SOLUSD"],
    tickerForSymbol: (symbol) => `${symbol.replace("USD", "")}USDT.P`,
  },
  {
    id: "bybit-spot",
    displayName: "Bybit",
    exchangeCode: "BYBIT",
    productType: "spot",
    supportedSymbols: ["BTCUSD", "ETHUSD", "SOLUSD"],
    tickerForSymbol: (symbol) => `${symbol.replace("USD", "")}USDT`,
  },
  {
    id: "bybit-linear",
    displayName: "Bybit",
    exchangeCode: "BYBIT",
    productType: "perpetual",
    supportedSymbols: ["BTCUSD", "ETHUSD", "SOLUSD"],
    tickerForSymbol: (symbol) => `${symbol.replace("USD", "")}USDT.P`,
  },
  {
    id: "okx-spot",
    displayName: "OKX",
    exchangeCode: "OKX",
    productType: "spot",
    supportedSymbols: ["BTCUSD", "ETHUSD", "SOLUSD"],
    tickerForSymbol: (symbol) => `${symbol.replace("USD", "")}-USDT`,
  },
  {
    id: "okx-swap",
    displayName: "OKX",
    exchangeCode: "OKX",
    productType: "perpetual",
    supportedSymbols: ["BTCUSD", "ETHUSD", "SOLUSD"],
    tickerForSymbol: (symbol) => `${symbol.replace("USD", "")}-USDT-SWAP`,
  },
  {
    id: "bingx-spot",
    displayName: "BingX",
    exchangeCode: "BINGX",
    productType: "spot",
    supportedSymbols: ["BTCUSD", "ETHUSD", "SOLUSD"],
    tickerForSymbol: (symbol) => `${symbol.replace("USD", "")}-USDT`,
  },
  {
    id: "bingx-swap",
    displayName: "BingX",
    exchangeCode: "BINGX",
    productType: "perpetual",
    supportedSymbols: ["BTCUSD", "ETHUSD", "SOLUSD"],
    tickerForSymbol: (symbol) => `${symbol.replace("USD", "")}USDT.P`,
  },
];

export const MARKET_DATA_PROVIDER_OPTIONS = [
  { id: "binance-spot", displayName: "Binance Spot", marketType: "spot" },
  { id: "bybit-spot", displayName: "Bybit Spot", marketType: "spot" },
  { id: "binance-usdm-futures", displayName: "Binance USDⓈ-M Perpetual", marketType: "perpetual" },
  { id: "bybit-linear", displayName: "Bybit Linear Perpetual", marketType: "perpetual" },
  { id: "okx-spot", displayName: "OKX Spot", marketType: "spot" },
  { id: "okx-swap", displayName: "OKX Perpetual Swap", marketType: "perpetual" },
  { id: "bingx-spot", displayName: "BingX Spot", marketType: "spot" },
  { id: "bingx-swap", displayName: "BingX Perpetual Swap", marketType: "perpetual" },
  { id: "bitunix-futures", displayName: "Bitunix Perpetual", marketType: "perpetual" },
  { id: "twelve-data", displayName: "Twelve Data · Equities, ETFs & Commodities", marketType: "multi-asset" },
  { id: "alpha-vantage", displayName: "Alpha Vantage · EOD Equities, ETFs & Forex", marketType: "multi-asset", supportedTimeframes: ["1D", "1W"] },
  { id: "capital-com", displayName: "Capital.com · CFDs", marketType: "cfds" },
  { id: "oanda-v20", displayName: "OANDA v20 · CFDs", marketType: "cfds" },
  { id: "mock", displayName: "Atlas Demo", marketType: "demo" },
] as const;

export type MarketDataProviderId = (typeof MARKET_DATA_PROVIDER_OPTIONS)[number]["id"];

export function isMarketDataProviderId(value: string): value is MarketDataProviderId {
  return MARKET_DATA_PROVIDER_OPTIONS.some((provider) => provider.id === value);
}

export function getMarketDataProviderOption(providerId: MarketDataProviderId) {
  return MARKET_DATA_PROVIDER_OPTIONS.find((provider) => provider.id === providerId) ??
    MARKET_DATA_PROVIDER_OPTIONS[MARKET_DATA_PROVIDER_OPTIONS.length - 1];
}

export interface MarketDataRequest {
  symbol: MarketSymbol;
  timeframe: Timeframe;
  limit?: number;
  exchange?: string;
  productType?: MarketProductType;
  name?: string;
  providerSymbol?: string;
  marketRegion?: string;
  quoteCurrency?: string;
}

export interface MarketQuote {
  symbol: string;
  bid: number | null;
  ask: number | null;
  last: number;
  timestamp: number;
  currency: string;
}

export interface MarketDataProvider {
  readonly id: string;
  readonly displayName: string;
  readonly assetClasses: readonly MarketAssetClass[];
  readonly productTypes: readonly MarketProductType[];
  readonly capabilities: readonly MarketFeedCapability[];
  readonly supportedSymbols: readonly MarketSymbol[];
  supportsSymbol?(request: MarketDataRequest): boolean;
  supportsTimeframe?(timeframe: Timeframe): boolean;
  getSnapshot(request: MarketDataRequest): Promise<MarketSnapshot>;
  getCandles?(request: MarketDataRequest): Promise<readonly Candle[]>;
  getQuote?(symbol: string): Promise<MarketQuote>;
}

export type ProviderRegistryErrorCode = "DUPLICATE_PROVIDER" | "PROVIDER_NOT_FOUND";

export class ProviderRegistryError extends Error {
  constructor(message: string, public readonly code: ProviderRegistryErrorCode) {
    super(message);
    this.name = "ProviderRegistryError";
  }
}
