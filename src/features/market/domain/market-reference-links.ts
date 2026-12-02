import type { MarketInstrument } from "./market.types";

export interface MarketReferenceLink {
  id: "google-finance" | "yahoo-finance";
  label: string;
  href: string;
}

export function buildMarketReferenceLinks(instrument: MarketInstrument): MarketReferenceLink[] {
  if (instrument.productType !== "equity" && instrument.productType !== "etf") return [];

  const symbol = instrument.providerSymbol ?? instrument.ticker;
  const exchange = instrument.exchange?.trim().toUpperCase();
  const googleHref = exchange && /^[A-Z0-9]{2,12}$/.test(exchange)
    ? `https://www.google.com/finance/quote/${encodeURIComponent(symbol)}:${encodeURIComponent(exchange)}`
    : "https://www.google.com/finance/";

  return [
    { id: "google-finance", label: "Google Finance", href: googleHref },
    { id: "yahoo-finance", label: "Yahoo Finance", href: `https://finance.yahoo.com/lookup/?s=${encodeURIComponent(symbol)}` },
  ];
}
