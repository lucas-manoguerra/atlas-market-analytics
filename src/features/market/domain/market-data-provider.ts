import type { Candle, MarketSnapshot, MarketSymbol, Timeframe } from "./market.types";

export type MarketAssetClass = "equities" | "forex" | "crypto" | "futures" | "options" | "indices" | "commodities";

export type MarketFeedCapability = "rest" | "websocket" | "historical" | "snapshots" | "fundamentals";

export interface MarketDataRequest {
  symbol: MarketSymbol;
  timeframe: Timeframe;
  limit?: number;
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
  readonly capabilities: readonly MarketFeedCapability[];
  readonly supportedSymbols: readonly MarketSymbol[];
  getSnapshot(request: MarketDataRequest): Promise<MarketSnapshot>;
  getCandles?(request: MarketDataRequest): Promise<readonly Candle[]>;
  getQuote?(symbol: string): Promise<MarketQuote>;
}

export type ProviderRegistryErrorCode = "DUPLICATE_PROVIDER" | "PROVIDER_NOT_FOUND";

export class ProviderRegistryError extends Error {
  constructor(
    message: string,
    public readonly code: ProviderRegistryErrorCode,
  ) {
    super(message);
    this.name = "ProviderRegistryError";
  }
}
