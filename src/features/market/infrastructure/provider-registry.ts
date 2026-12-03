import {
  ProviderRegistryError,
  type MarketDataProvider,
} from "../domain/market-data-provider";
import { binanceSpotAdapter } from "./binance-spot-adapter";
import { binanceUsdmFuturesAdapter } from "./binance-usdm-futures-adapter";
import { bybitLinearAdapter } from "./bybit-linear-adapter";
import { bybitSpotAdapter } from "./bybit-spot-adapter";
import { bingxSpotAdapter } from "./bingx-spot-adapter";
import { bingxSwapAdapter } from "./bingx-swap-adapter";
import { bitunixFuturesAdapter } from "./bitunix-futures-adapter";
import { mockMarketAdapter } from "./mock-market-adapter";
import { okxSwapAdapter } from "./okx-swap-adapter";
import { okxSpotAdapter } from "./okx-spot-adapter";
import { twelveDataAdapter } from "./twelve-data-adapter";
import { alphaVantageAdapter } from "./alpha-vantage-adapter";
import { capitalComAdapter } from "./capital-com-adapter";
import { oandaV20CfdAdapter } from "./oanda-v20-cfd-adapter";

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
marketDataProviders.register(binanceUsdmFuturesAdapter);
marketDataProviders.register(bybitLinearAdapter);
marketDataProviders.register(bybitSpotAdapter);
marketDataProviders.register(okxSwapAdapter);
marketDataProviders.register(okxSpotAdapter);
marketDataProviders.register(bingxSpotAdapter);
marketDataProviders.register(bingxSwapAdapter);
marketDataProviders.register(bitunixFuturesAdapter);
marketDataProviders.register(twelveDataAdapter);
marketDataProviders.register(alphaVantageAdapter);
marketDataProviders.register(capitalComAdapter);
marketDataProviders.register(oandaV20CfdAdapter);

export function registerMarketDataProvider(provider: MarketDataProvider): void {
  marketDataProviders.register(provider);
}

export function getMarketDataProvider(providerId: string): MarketDataProvider {
  return marketDataProviders.get(providerId);
}
