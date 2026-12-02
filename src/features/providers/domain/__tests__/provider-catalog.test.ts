import { describe, expect, it } from "vitest";
import {
  PROVIDER_CATALOG,
  PROVIDER_CATALOG_SOURCE,
  MARKET_DATA_PROVIDER_COUNT,
  CRYPTO_EXCHANGE_COUNT,
} from "../provider-catalog";

describe("provider discovery catalog", () => {
  it("loads the complete open ecosystem directory snapshot", () => {
    expect(PROVIDER_CATALOG).toHaveLength(207);
    expect(PROVIDER_CATALOG_SOURCE.license).toBe("CC0-1.0");
    expect(PROVIDER_CATALOG_SOURCE.commit).toBe("a6bc8a6");
  });

  it("keeps provider categories distinct from active adapter connections", () => {
    expect(MARKET_DATA_PROVIDER_COUNT).toBe(32);
    expect(CRYPTO_EXCHANGE_COUNT).toBe(8);
    expect(PROVIDER_CATALOG.every((provider) => provider.catalogStatus === "directory")).toBe(true);
  });

  it("contains valid official website references", () => {
    for (const provider of PROVIDER_CATALOG) {
      expect(provider.id.length).toBeGreaterThan(0);
      expect(provider.websiteUrl).toMatch(/^https:\/\//);
      expect(provider.name.length).toBeGreaterThan(0);
    }
  });
});
