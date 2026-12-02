import {
  ProviderRegistryError,
  type MarketDataProvider,
} from "../domain/market-data-provider";
import { binanceSpotAdapter } from "./binance-spot-adapter";
import { mockMarketAdapter } from "./mock-market-adapter";

class MarketDataProviderRegistry {
  private readonly providers = new Map<string, MarketDataProvider>();

  register(provider: MarketDataProvider): void {
    if (this.providers.has(provider.id)) {
      throw new ProviderRegistryError(
        `A market-data provider with id "${provider.id}" is already registered`,
        "DUPLICATE_PROVIDER",
      );
    }

    this.providers.set(provider.id, provider);
  }

  get(providerId: string): MarketDataProvider {
    const provider = this.providers.get(providerId);

    if (!provider) {
      throw new ProviderRegistryError(
        `Market-data provider "${providerId}" is not registered`,
        "PROVIDER_NOT_FOUND",
      );
    }

    return provider;
  }

  list(): readonly MarketDataProvider[] {
    return [...this.providers.values()];
  }
}

export const marketDataProviders = new MarketDataProviderRegistry();
marketDataProviders.register(mockMarketAdapter);
marketDataProviders.register(binanceSpotAdapter);

export function registerMarketDataProvider(provider: MarketDataProvider): void {
  marketDataProviders.register(provider);
}

export function getMarketDataProvider(providerId: string): MarketDataProvider {
  return marketDataProviders.get(providerId);
}
