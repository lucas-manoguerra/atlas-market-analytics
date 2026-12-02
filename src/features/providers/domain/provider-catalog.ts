import catalogDocument from "../data/trading-services.catalog.json";
import type { ProviderCatalogDocument, ProviderCatalogEntry } from "./provider-catalog.types";

const catalog = catalogDocument as ProviderCatalogDocument;

export const PROVIDER_CATALOG: readonly ProviderCatalogEntry[] = catalog.entries;
export const PROVIDER_CATALOG_SOURCE = catalog.source;
export const PROVIDER_CATALOG_VERSION = catalog.catalogVersion;

export const PROVIDER_CATEGORIES = [
  { id: "market-data", label: "Market data" },
  { id: "crypto-exchanges", label: "Crypto exchanges" },
  { id: "crypto-intelligence", label: "Crypto intelligence" },
  { id: "brokerage", label: "Brokers & execution" },
  { id: "signals", label: "Signals & news" },
  { id: "options-derivatives", label: "Options & derivatives" },
  { id: "alternative-data", label: "Alternative data" },
  { id: "portfolio-risk", label: "Portfolio & risk" },
  { id: "charting-research", label: "Charting & research" },
  { id: "backtesting", label: "Backtesting" },
  { id: "infrastructure", label: "Infrastructure" },
  { id: "ai-ml", label: "AI & machine learning" },
  { id: "feature-engineering", label: "Feature engineering" },
  { id: "visualization", label: "Visualization" },
  { id: "web3-defi", label: "Web3 & DeFi" },
  { id: "education", label: "Education" },
] as const;

export const MARKET_DATA_PROVIDER_COUNT = PROVIDER_CATALOG.filter(
  (provider) => provider.category === "market-data",
).length;

export const CRYPTO_EXCHANGE_COUNT = PROVIDER_CATALOG.filter(
  (provider) => provider.category === "crypto-exchanges",
).length;
