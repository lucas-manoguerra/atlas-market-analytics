import { describe, expect, it } from "vitest";
import {
  getMarketDataProvider,
  registerMarketDataProvider,
} from "../provider-registry";
import { ProviderRegistryError, type MarketDataProvider } from "../../domain/market-data-provider";

describe("market data provider registry", () => {
  it("registers the demo adapter as the initial provider", () => {
    const provider = getMarketDataProvider("mock");

    expect(provider.displayName).toBe("Atlas Mock Feed");
    expect(provider.capabilities).toContain("historical");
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
  });
});
