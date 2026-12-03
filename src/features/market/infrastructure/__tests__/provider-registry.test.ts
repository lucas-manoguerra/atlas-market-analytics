import { describe, expect, it } from "vitest";
import {
  getMarketDataProvider,
  marketDataProviders,
  registerMarketDataProvider,
} from "../provider-registry";
import { ProviderRegistryError, type MarketDataProvider } from "../../domain/market-data-provider";

describe("market data provider registry", () => {
  it("registers the demo and Binance Spot adapters", () => {
    const demoProvider = getMarketDataProvider("mock");
    const binanceProvider = getMarketDataProvider("binance-spot");

    expect(demoProvider.displayName).toBe("Atlas Demo");
    expect(demoProvider.capabilities).toContain("historical");
    expect(binanceProvider.displayName).toBe("Binance Spot");
    expect(binanceProvider.supportedSymbols).toEqual(["BTCUSD", "ETHUSD", "SOLUSD"]);
    expect(getMarketDataProvider("bingx-swap").displayName).toBe("BingX Perpetual Swap");
    expect(getMarketDataProvider("bingx-spot").displayName).toBe("BingX Spot");
    expect(getMarketDataProvider("bitunix-futures").displayName).toBe("Bitunix Perpetual");
  });

  it("lists only adapters registered in the application", () => {
    expect(marketDataProviders.list().map((provider) => provider.id)).toEqual([
      "mock",
      "binance-spot",
      "binance-usdm-futures",
      "bybit-linear",
      "bybit-spot",
      "okx-swap",
      "okx-spot",
      "bingx-spot",
      "bingx-swap",
      "bitunix-futures",
      "twelve-data",
      "alpha-vantage",
      "capital-com",
      "oanda-v20",
    ]);
    expect(marketDataProviders.get("binance-usdm-futures").productTypes).toContain("perpetual");
    expect(marketDataProviders.get("bybit-linear").productTypes).toContain("perpetual");
    expect(marketDataProviders.get("bybit-spot").productTypes).toContain("spot");
    expect(marketDataProviders.get("okx-swap").productTypes).toContain("perpetual");
    expect(marketDataProviders.get("okx-spot").productTypes).toContain("spot");
    expect(marketDataProviders.get("bingx-swap").productTypes).toContain("perpetual");
    expect(marketDataProviders.get("bingx-spot").productTypes).toContain("spot");
    expect(marketDataProviders.get("bitunix-futures").productTypes).toContain("perpetual");
    expect(marketDataProviders.get("twelve-data").productTypes).toEqual(["equity", "etf", "commodity"]);
    expect(marketDataProviders.get("alpha-vantage").productTypes).toEqual(["equity", "etf", "forex"]);
    expect(marketDataProviders.get("capital-com").productTypes).toEqual(["cfd"]);
    expect(marketDataProviders.get("oanda-v20").productTypes).toEqual(["cfd"]);
  });

  it("rejects unknown provider identifiers", () => {
    expect(() => getMarketDataProvider("not-connected")).toThrowError(
      expect.objectContaining({
        code: "PROVIDER_NOT_FOUND",
      }),
    );
  });

  it("prevents duplicate adapter registration", () => {
    const duplicate: MarketDataProvider = {
      ...getMarketDataProvider("mock"),
      id: "mock",
    };

    try {
      registerMarketDataProvider(duplicate);
      throw new Error("Expected duplicate registration to fail");
    } catch (error: unknown) {
      expect(error).toBeInstanceOf(ProviderRegistryError);
      expect((error as ProviderRegistryError).code).toBe("DUPLICATE_PROVIDER");
    }
  });

  it("keeps the provider registry stable after a rejected registration", () => {
    expect(getMarketDataProvider("mock").id).toBe("mock");
    expect(getMarketDataProvider("binance-spot").id).toBe("binance-spot");
  });
});
