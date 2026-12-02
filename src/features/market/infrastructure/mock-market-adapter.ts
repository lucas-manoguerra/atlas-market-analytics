import type { MarketDataProvider, MarketDataRequest } from "../domain/market-data-provider";
import { createMarketSnapshot } from "../domain/mock-market-data";

export const mockMarketAdapter: MarketDataProvider = {
  id: "mock",
  displayName: "Atlas Mock Feed",
  assetClasses: ["crypto", "equities", "forex"],
  capabilities: ["rest", "historical", "snapshots"],
  async getSnapshot({ symbol, timeframe }: MarketDataRequest) {
    return createMarketSnapshot(symbol, timeframe);
  },
};
