export type ProviderCatalogCategory =
  | "ai-ml"
  | "alternative-data"
  | "backtesting"
  | "brokerage"
  | "charting-research"
  | "crypto-exchanges"
  | "crypto-intelligence"
  | "education"
  | "feature-engineering"
  | "infrastructure"
  | "market-data"
  | "options-derivatives"
  | "portfolio-risk"
  | "signals"
  | "visualization"
  | "web3-defi";

export interface ProviderCatalogEntry {
  id: string;
  name: string;
  websiteUrl: string;
  category: ProviderCatalogCategory;
  categoryLabel: string;
  description: string;
  scope: string;
  apiSummary: string;
  documentationUrl: string | null;
  repositoryUrl: string | null;
  pricingSummary: string;
  capabilities: string[];
  lastVerified: string | null;
  added: string | null;
  catalogStatus: "directory";
  providerStatus: string;
  deprecationNote: string | null;
}

export interface ProviderCatalogDocument {
  catalogVersion: string;
  source: {
    name: string;
    url: string;
    license: string;
    commit: string;
    snapshotDate: string;
    note: string;
  };
  entries: ProviderCatalogEntry[];
}
