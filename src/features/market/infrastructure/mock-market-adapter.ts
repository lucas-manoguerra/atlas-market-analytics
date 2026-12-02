import type { MarketDataProvider } from "../domain/market-data-provider";
import { MARKET_SYMBOLS } from "../domain/market.types";
import { createMarketSnapshot } from "../domain/mock-market-data";

export const mockMarketAdapter: MarketDataProvider = {
  id: "mock",
  displayName: "Atlas Demo",
  assetClasses: ["crypto", "equities", "forex"],
  productTypes: ["spot", "equity", "forex"],
  capabilities: ["rest", "historical", "snapshots"],
  supportedSymbols: MARKET_SYMBOLS,
  async getSnapshot({ symbol, timeframe }) {
    return createMarketSnapshot(symbol, timeframe);
  },
};
