import { NextResponse } from "next/server";
import { getCapitalComCredentials, searchCapitalComMarkets } from "@/features/market/infrastructure/capital-com-client";
import { getOandaV20Credentials, searchOandaCfdInstruments } from "@/features/market/infrastructure/oanda-v20-client";

type ProductType = "spot" | "perpetual" | "future" | "option" | "equity" | "etf" | "forex" | "cfd" | "index" | "commodity" | "mutual-fund" | "fixed-income" | "other";

export interface DiscoveredMarketSymbol {
  id: string;
  providerId: string;
  exchange: string;
  ticker: string;
  providerSymbol: string;
  name: string;
  baseAsset: string;
  quoteAsset: string;
  productType: ProductType;
  status: "trading";
  feedAvailable: boolean;
  category: "Crypto" | "Equity" | "Forex" | "CFD" | "Index" | "Commodity" | "Fund" | "Fixed Income" | "Other";
  marketRegion?: string;
  feedLabel: "LIVE" | "EOD" | "PERIODIC" | "DELAYED" | "CATALOG";
}

interface ProviderDirectory {
  providerId: string;
  exchange: string;
  load: (term: string) => Promise<DiscoveredMarketSymbol[]>;
}

const LIVE_FEED_PROVIDERS = new Set(["binance-spot", "binance-usdm-futures", "bybit-spot", "bybit-linear", "okx-spot", "okx-swap", "bingx-spot", "bingx-swap", "bitunix-futures"]);
const LIVE_QUOTE_CURRENCIES: Readonly<Record<string, readonly string[]>> = {
  "binance-spot": ["USDT", "USDC", "FDUSD"],
  "binance-usdm-futures": ["USDT", "USDC"],
  "bybit-spot": ["USDT", "USDC"],
  "bybit-linear": ["USDT", "USDC"],
  "okx-spot": ["USDT", "USDC", "EUR", "BTC"],
  "okx-swap": ["USDT"],
  "bingx-spot": ["USDT", "USDC"],
  "bingx-swap": ["USDT", "USDC"],
  "bitunix-futures": ["USDT", "USDC"],
};
const BINANCE_QUOTES = [
  "USDT", "USDC", "FDUSD", "TUSD", "USDP", "BUSD", "USD", "EUR", "TRY", "BRL",
  "BTC", "ETH", "BNB", "FDUSD", "DAI", "AUD", "GBP", "JPY", "RUB", "BIDR",
  "IDRT", "UAH", "NGN", "ZAR", "PLN", "RON", "ARS", "MXN",
].sort((left, right) => right.length - left.length);

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.flatMap((item) => {
        const parsed = record(item);
        return parsed ? [parsed] : [];
      })
    : [];
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function createResult(
  providerId: string,
  exchange: string,
  providerSymbol: string,
  baseAsset: string,
  quoteAsset: string,
  productType: ProductType,
  name?: string,
  marketRegion?: string,
): DiscoveredMarketSymbol {
  const ticker = providerId === "okx-swap"
    ? providerSymbol
    : providerId === "bingx-swap"
      ? `${providerSymbol.replaceAll("-", "")}.P`
      : productType === "perpetual"
        ? `${providerSymbol}.P`
        : providerSymbol;
  const feedAvailable = providerId === "capital-com"
    ? Boolean(getCapitalComCredentials()) && productType === "cfd"
    : providerId === "oanda-v20"
      ? Boolean(getOandaV20Credentials()) && productType === "cfd"
    : providerId === "twelve-data"
    ? Boolean(process.env.TWELVE_DATA_API_KEY) && process.env.TWELVE_DATA_DISPLAY_ENTITLEMENT === "internal" &&
      (productType === "equity" || productType === "etf" ||
        (productType === "commodity" && process.env.TWELVE_DATA_COMMODITY_ENTITLEMENT === "internal"))
    : providerId === "alpha-vantage"
      ? Boolean(process.env.ALPHA_VANTAGE_API_KEY) && process.env.ALPHA_VANTAGE_USAGE === "personal" &&
        (productType === "equity" || productType === "etf" || productType === "forex")
      : LIVE_FEED_PROVIDERS.has(providerId) && LIVE_QUOTE_CURRENCIES[providerId]?.includes(quoteAsset) === true &&
      ((productType === "spot" && ["binance-spot", "bybit-spot", "okx-spot", "bingx-spot"].includes(providerId)) ||
        (productType === "perpetual" && ["binance-usdm-futures", "bybit-linear", "okx-swap", "bingx-swap", "bitunix-futures"].includes(providerId)));
  return {
    id: `${providerId}:${exchange}:${providerSymbol}`,
    providerId,
    exchange,
    ticker,
    providerSymbol,
    name: name ?? `${baseAsset} / ${quoteAsset}`,
    baseAsset,
    quoteAsset,
    productType,
    status: "trading",
    feedAvailable,
    feedLabel: feedAvailable ? (providerId === "alpha-vantage" ? (productType === "forex" ? "PERIODIC" : "EOD") : "LIVE") : "CATALOG",
    category: productType === "cfd" ? "CFD"
      : productType === "forex" ? "Forex"
        : productType === "equity" || productType === "etf" ? "Equity"
          : productType === "index" ? "Index"
            : productType === "commodity" ? "Commodity"
              : productType === "mutual-fund" ? "Fund"
                : productType === "fixed-income" ? "Fixed Income"
                  : productType === "other" ? "Other" : "Crypto",
    ...(marketRegion ? { marketRegion } : {}),
  };
}

async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "force-cache",
    next: { revalidate: 3600 },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`Provider directory returned HTTP ${response.status}`);
  return response.json() as Promise<unknown>;
}

function parseBinanceTickerSymbols(payload: unknown, providerId: string, productType: "spot" | "perpetual"): DiscoveredMarketSymbol[] {
  return records(payload).flatMap((item) => {
    const symbol = text(item.symbol);
    if (!symbol) return [];
    const quote = BINANCE_QUOTES.find((candidate) => symbol.endsWith(candidate));
    if (!quote || symbol.length <= quote.length) return [];
    const base = symbol.slice(0, -quote.length);
    return [createResult(providerId, "BINANCE", symbol, base, quote, productType)];
  });
}

async function loadBinanceSpot(): Promise<DiscoveredMarketSymbol[]> {
  const payload = await fetchJson("https://data-api.binance.vision/api/v3/ticker/price");
  return parseBinanceTickerSymbols(payload, "binance-spot", "spot");
}

async function loadBinanceFutures(): Promise<DiscoveredMarketSymbol[]> {
  const payload = record(await fetchJson("https://fapi.binance.com/fapi/v1/exchangeInfo"));
  return records(payload?.symbols).flatMap((item) => {
    const symbol = text(item.symbol);
    const base = text(item.baseAsset);
    const quote = text(item.quoteAsset);
    if (!symbol || !base || !quote || item.status !== "TRADING" || item.contractType !== "PERPETUAL") return [];
    return [createResult("binance-usdm-futures", "BINANCE", symbol, base, quote, "perpetual")];
  });
}

async function loadBybitLinear(): Promise<DiscoveredMarketSymbol[]> {
  const instruments: DiscoveredMarketSymbol[] = [];
  let cursor = "";
  for (let page = 0; page < 20; page += 1) {
    const params = new URLSearchParams({ category: "linear", limit: "1000" });
    if (cursor) params.set("cursor", cursor);
    const payload = record(await fetchJson(`https://api.bybit.com/v5/market/instruments-info?${params.toString()}`));
    if (payload?.retCode !== 0) throw new Error("Bybit returned an unsuccessful instrument directory response");
    const result = record(payload.result);
    for (const item of records(result?.list)) {
      const symbol = text(item.symbol);
      const base = text(item.baseCoin);
      const quote = text(item.quoteCoin);
      if (!symbol || !base || !quote || item.status !== "Trading") continue;
      const contractType = text(item.contractType);
      if (contractType && !contractType.toLowerCase().includes("perpetual")) continue;
      instruments.push(createResult("bybit-linear", "BYBIT", symbol, base, quote, "perpetual"));
    }
    const next = text(result?.nextPageCursor);
    if (!next || next === cursor) break;
    cursor = next;
  }
  return instruments;
}

async function loadBybitSpot(): Promise<DiscoveredMarketSymbol[]> {
  const payload = record(await fetchJson("https://api.bybit.com/v5/market/instruments-info?category=spot&limit=1000"));
  if (payload?.retCode !== 0) throw new Error("Bybit returned an unsuccessful Spot instrument directory response");
  const result = record(payload.result);
  return records(result?.list).flatMap((item) => {
    const symbol = text(item.symbol);
    const base = text(item.baseCoin);
    const quote = text(item.quoteCoin);
    if (!symbol || !base || !quote || item.status !== "Trading") return [];
    return [createResult("bybit-spot", "BYBIT", symbol, base, quote, "spot")];
  });
}

async function loadOkx(instType: "SPOT" | "SWAP"): Promise<DiscoveredMarketSymbol[]> {
  const payload = record(await fetchJson(`https://www.okx.com/api/v5/public/instruments?instType=${instType}`));
  if (payload?.code !== "0") throw new Error("OKX returned an unsuccessful instrument directory response");
  return records(payload.data).flatMap((item) => {
    const symbol = text(item.instId);
    if (!symbol || item.state !== "live") return [];
    const parts = symbol.split("-");
    const base = text(item.baseCcy) ?? text(item.ctValCcy) ?? parts[0] ?? null;
    const quote = text(item.quoteCcy) ?? parts[1] ?? null;
    if (!base || !quote) return [];
    return [createResult(
      instType === "SPOT" ? "okx-spot" : "okx-swap",
      "OKX",
      symbol,
      base,
      quote,
      instType === "SPOT" ? "spot" : "perpetual",
    )];
  });
}

async function loadTwelveData(term: string): Promise<DiscoveredMarketSymbol[]> {
  const apiKey = process.env.TWELVE_DATA_API_KEY;
  if (!apiKey) return [];
  const params = new URLSearchParams({ symbol: term, outputsize: "120", show_plan: "true" });
  const response = await fetch(`https://api.twelvedata.com/symbol_search?${params.toString()}`, {
    method: "GET",
    headers: { Accept: "application/json", Authorization: `apikey ${apiKey}` },
    cache: "force-cache",
    next: { revalidate: 3600 },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`Twelve Data symbol search returned HTTP ${response.status}`);
  const payload = record(await response.json());
  if (payload?.status === "error") {
    throw new Error(typeof payload.message === "string" ? payload.message : "Twelve Data symbol search failed");
  }
  return records(payload?.data).flatMap((item) => {
    const symbol = text(item.symbol);
    const name = text(item.instrument_name);
    const exchange = text(item.exchange);
    const currency = text(item.currency);
    const instrumentType = text(item.instrument_type);
    if (!symbol || !name || !exchange || !currency || !instrumentType) return [];
    const normalizedType = instrumentType.toLowerCase();
    const productType: ProductType = normalizedType === "etf" || normalizedType.includes("exchange-traded fund")
      ? "etf"
      : normalizedType === "index"
        ? "index"
        : ["agricultural product", "energy resource", "industrial metal", "livestock", "precious metal"].includes(normalizedType)
          ? "commodity"
          : ["mutual fund", "closed-end fund", "bond fund"].includes(normalizedType)
            ? "mutual-fund"
            : ["bond", "exchange-traded note"].includes(normalizedType)
              ? "fixed-income"
              : ["common stock", "american depositary receipt", "depositary receipt", "global depositary receipt", "preferred stock", "reit"].includes(normalizedType)
                ? "equity"
                : normalizedType === "physical currency"
                  ? "forex"
                  : normalizedType === "digital currency"
                    ? "spot"
                    : "other";
    const country = text(item.country) ?? undefined;
    const [baseSymbol, pairQuote] = symbol.split("/");
    const result = createResult("twelve-data", exchange, symbol, baseSymbol ?? symbol, pairQuote ?? currency, productType, name, country);
    return [{ ...result, exchange, ticker: symbol }];
  });
}

async function loadOandaV20(_term: string): Promise<DiscoveredMarketSymbol[]> {
  if (!getOandaV20Credentials()) return [];
  const payload = record(await searchOandaCfdInstruments());
  return records(payload?.instruments).flatMap((item) => {
    const instrument = text(item.name);
    const instrumentType = text(item.type);
    if (!instrument || instrumentType !== "CFD") return [];
    const displayName = text(item.displayName) ?? instrument;
    const parts = instrument.split("_");
    const baseAsset = parts[0] ?? instrument;
    const quoteCandidate = parts.at(-1) ?? "";
    const quoteAsset = /^[A-Z]{3}$/.test(quoteCandidate) ? quoteCandidate : "UNK";
    const result = createResult("oanda-v20", "OANDA", instrument, instrument, quoteAsset, "cfd", displayName);
    return [{ ...result, id: `oanda-v20:CFD:${instrument}`, ticker: instrument, baseAsset, feedAvailable: true, feedLabel: "LIVE" }];
  });
}

async function loadCapitalCom(term: string): Promise<DiscoveredMarketSymbol[]> {
  if (!getCapitalComCredentials()) return [];
  const payload = record(await searchCapitalComMarkets(term));
  return records(payload?.markets).flatMap((item) => {
    const epic = text(item.epic);
    const name = text(item.instrumentName);
    const currency = text(item.currency) ?? "UNK";
    const status = text(item.marketStatus);
    if (!epic || !name || status !== "TRADEABLE") return [];
    const result = createResult("capital-com", "CAPITAL.COM", epic, epic, currency, "cfd", name);
    return [{ ...result, id: `capital-com:CFD:${epic}`, ticker: epic, feedAvailable: true, feedLabel: item.delayTime === 0 ? "LIVE" : "DELAYED" }];
  });
}

async function loadAlphaVantage(term: string): Promise<DiscoveredMarketSymbol[]> {
  const apiKey = process.env.ALPHA_VANTAGE_API_KEY;
  if (!apiKey) return [];
  // Alpha Vantage FX endpoints accept ISO-style three-letter currency pairs directly;
  // do not spend a SYMBOL_SEARCH request for a pair the user explicitly entered.
  if (/^[A-Z]{6}$/.test(term)) {
    const base = term.slice(0, 3);
    const quote = term.slice(3, 6);
    const result = createResult("alpha-vantage", "FOREX", term, base, quote, "forex", `${base} / ${quote}`);
    return [{ ...result, id: `alpha-vantage:FOREX:${term}`, ticker: term }];
  }
  const params = new URLSearchParams({ function: "SYMBOL_SEARCH", keywords: term, apikey: apiKey });
  const response = await fetch("https://www.alphavantage.co/query?" + params.toString(), {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "force-cache",
    next: { revalidate: 86_400 },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error("Alpha Vantage symbol search returned HTTP " + response.status);
  const payload = record(await response.json());
  if (typeof payload?.Note === "string" || typeof payload?.Information === "string") {
    throw new Error("Alpha Vantage symbol search rate limit reached");
  }
  return records(payload?.bestMatches).flatMap((item) => {
    const symbol = text(item["1. symbol"]);
    const name = text(item["2. name"]);
    const instrumentType = text(item["3. type"]);
    const region = text(item["4. region"]);
    const currency = text(item["8. currency"]);
    if (!symbol || !name || !instrumentType || !region || !currency) return [];
    const normalizedType = instrumentType.toLowerCase();
    const productType: ProductType | null = normalizedType === "etf" ? "etf"
      : normalizedType.includes("equity") || normalizedType.includes("stock") ? "equity" : null;
    if (!productType) return [];
    const result = createResult("alpha-vantage", "", symbol, symbol, currency, productType, name, region);
    return [{ ...result, id: "alpha-vantage:" + region + ":" + symbol }];
  });
}

async function loadBingxSpot(): Promise<DiscoveredMarketSymbol[]> {
  const payload = record(await fetchJson("https://open-api.bingx.com/openApi/spot/v1/common/symbols"));
  if (payload?.code !== 0) throw new Error("BingX returned an unsuccessful Spot instrument directory response");
  const data = record(payload.data);
  return records(data?.symbols).flatMap((item) => {
    const symbol = text(item.symbol);
    const status = item.status;
    if (!symbol || status !== 1) return [];
    const match = /^([A-Z0-9]{2,20})-([A-Z]{3,5})$/.exec(symbol);
    const base = match?.[1];
    const quote = match?.[2];
    if (!base || !quote) return [];
    return [createResult("bingx-spot", "BINGX", symbol, base, quote, "spot")];
  });
}

async function loadBingx(): Promise<DiscoveredMarketSymbol[]> {
  const payload = record(await fetchJson("https://open-api.bingx.com/openApi/swap/v2/quote/contracts"));
  if (payload?.code !== 0) throw new Error("BingX returned an unsuccessful contract directory response");
  return records(payload.data).flatMap((item) => {
    const symbol = text(item.symbol);
    const base = text(item.asset);
    const quote = text(item.currency);
    if (!symbol || !base || !quote || item.status !== 1) return [];
    return [createResult("bingx-swap", "BINGX", symbol, base, quote, "perpetual")];
  });
}

async function loadBitunixSpot(): Promise<DiscoveredMarketSymbol[]> {
  const payload = record(await fetchJson("https://openapi.bitunix.com/api/spot/v1/common/coin_pair/list"));
  if (payload?.code !== "0") throw new Error("Bitunix returned an unsuccessful Spot instrument directory response");
  return records(payload.data).flatMap((item) => {
    const symbol = text(item.symbol)?.toUpperCase();
    const base = text(item.base);
    const quote = text(item.quote);
    const isOpen = item.isOpen === 1 || item.isOpen === "1";
    if (!symbol || !base || !quote || !isOpen) return [];
    return [createResult("bitunix-spot", "BITUNIX", symbol, base, quote, "spot", text(item.fullName) ?? undefined)];
  });
}

async function loadBitunixFutures(): Promise<DiscoveredMarketSymbol[]> {
  const payload = record(await fetchJson("https://fapi.bitunix.com/api/v1/futures/market/trading_pairs"));
  if (payload?.code !== 0) throw new Error("Bitunix returned an unsuccessful Futures instrument directory response");
  return records(payload.data).flatMap((item) => {
    const symbol = text(item.symbol);
    const base = text(item.base);
    const quote = text(item.quote);
    if (!symbol || !base || !quote || item.symbolStatus !== "OPEN" || item.isApiSupported !== true) return [];
    return [createResult("bitunix-futures", "BITUNIX", symbol, base, quote, "perpetual")];
  });
}

const PROVIDER_DIRECTORIES: readonly ProviderDirectory[] = [
  { providerId: "binance-spot", exchange: "BINANCE", load: loadBinanceSpot },
  { providerId: "binance-usdm-futures", exchange: "BINANCE", load: loadBinanceFutures },
  { providerId: "bybit-linear", exchange: "BYBIT", load: loadBybitLinear },
  { providerId: "bybit-spot", exchange: "BYBIT", load: loadBybitSpot },
  { providerId: "okx-spot", exchange: "OKX", load: () => loadOkx("SPOT") },
  { providerId: "okx-swap", exchange: "OKX", load: () => loadOkx("SWAP") },
  { providerId: "bingx-spot", exchange: "BINGX", load: loadBingxSpot },
  { providerId: "bingx-swap", exchange: "BINGX", load: loadBingx },
  { providerId: "bitunix-spot", exchange: "BITUNIX", load: loadBitunixSpot },
  { providerId: "bitunix-futures", exchange: "BITUNIX", load: loadBitunixFutures },
];

export function parseSymbolSearchQuery(query: string): { exchange: string | null; term: string } {
  const normalized = query.trim().toUpperCase();
  const separator = normalized.indexOf(":");
  if (separator < 0) return { exchange: null, term: normalized };
  return {
    exchange: normalized.slice(0, separator).trim() || null,
    term: normalized.slice(separator + 1).trim(),
  };
}

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const { exchange, term } = parseSymbolSearchQuery(url.searchParams.get("q") ?? "");
  if (term.length < 1 && !exchange) {
    return NextResponse.json({ error: "Enter a symbol or exchange prefix to search" }, { status: 400 });
  }
  if (term.length > 80 || !/^[A-Z0-9 .:/_-]*$/.test(term)) {
    return NextResponse.json({ error: "Search term contains unsupported characters or exceeds 80 characters" }, { status: 400 });
  }

  const requestedProvider = url.searchParams.get("provider");
  const twelveDataRequested = (!requestedProvider || requestedProvider === "twelve-data") &&
    (!exchange || "TWELVE DATA".includes(exchange) || "TWELVE-DATA".includes(exchange));
  const twelveDataDisplayEnabled = Boolean(process.env.TWELVE_DATA_API_KEY) &&
    process.env.TWELVE_DATA_DISPLAY_ENTITLEMENT === "internal";
  const capitalComRequested = (!requestedProvider || requestedProvider === "capital-com") &&
    (!exchange || "CAPITAL.COM".includes(exchange) || "CAPITAL-COM".includes(exchange));
  const oandaRequested = (!requestedProvider || requestedProvider === "oanda-v20") &&
    (!exchange || "OANDA".includes(exchange) || "OANDA-V20".includes(exchange));
  const oandaConfigured = Boolean(getOandaV20Credentials());
  const capitalComConfigured = Boolean(getCapitalComCredentials());
  const alphaVantageRequested = requestedProvider === "alpha-vantage" ||
    Boolean(exchange && ("ALPHA VANTAGE".includes(exchange) || "ALPHA-VANTAGE".includes(exchange)));
  const alphaVantageEnabled = Boolean(process.env.ALPHA_VANTAGE_API_KEY) &&
    process.env.ALPHA_VANTAGE_USAGE === "personal";
  const unconfiguredProviders = [
    ...(twelveDataRequested && !twelveDataDisplayEnabled ? ["twelve-data"] : []),
    ...(alphaVantageRequested && !alphaVantageEnabled ? ["alpha-vantage"] : []),
    ...(capitalComRequested && !capitalComConfigured ? ["capital-com"] : []),
    ...(oandaRequested && !oandaConfigured ? ["oanda-v20"] : []),
  ];
  const directories = PROVIDER_DIRECTORIES.filter((provider) =>
    (!requestedProvider || provider.providerId === requestedProvider) &&
    (!exchange || provider.exchange.includes(exchange) || provider.providerId.toUpperCase().includes(exchange)),
  );
  const selectedDirectories = [
    ...directories,
    ...(term.length > 0 && process.env.TWELVE_DATA_API_KEY && twelveDataRequested
      ? [{ providerId: "twelve-data", exchange: "TWELVE DATA", load: () => loadTwelveData(term) }]
      : []),
    ...(term.length > 0 && process.env.ALPHA_VANTAGE_API_KEY && alphaVantageRequested
      ? [{ providerId: "alpha-vantage", exchange: "ALPHA VANTAGE", load: () => loadAlphaVantage(term) }]
      : []),
    ...(term.length > 0 && capitalComConfigured && capitalComRequested
      ? [{ providerId: "capital-com", exchange: "CAPITAL.COM", load: () => loadCapitalCom(term) }]
      : []),
    ...(term.length > 0 && oandaConfigured && oandaRequested
      ? [{ providerId: "oanda-v20", exchange: "OANDA", load: () => loadOandaV20(term) }]
      : []),
  ];
  if (selectedDirectories.length === 0) {
    return NextResponse.json({ results: [], unavailableProviders: [], unconfiguredProviders });
  }
  const settled = await Promise.allSettled(selectedDirectories.map((provider) => provider.load(term)));
  const results: DiscoveredMarketSymbol[] = [];
  const unavailableProviders: string[] = [];
  settled.forEach((result, index) => {
    const provider = selectedDirectories[index];
    if (!provider) return;
    if (result.status === "rejected") {
      unavailableProviders.push(provider.providerId);
      return;
    }
    for (const instrument of result.value) {
      const searchable = `${instrument.ticker} ${instrument.providerSymbol} ${instrument.name} ${instrument.baseAsset} ${instrument.quoteAsset}`.toUpperCase();
      if (!term || searchable.includes(term)) results.push(instrument);
    }
  });

  const sorted = results.sort((left, right) =>
    Number(right.feedAvailable) - Number(left.feedAvailable) ||
    left.exchange.localeCompare(right.exchange) ||
    left.ticker.localeCompare(right.ticker),
  );

  if (results.length === 0 && unavailableProviders.length === selectedDirectories.length && selectedDirectories.length > 0) {
    return NextResponse.json(
      { error: "All selected provider symbol directories are temporarily unavailable", unavailableProviders },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  const requestedOffset = Number(url.searchParams.get("offset") ?? "0");
  const offset = Number.isFinite(requestedOffset) ? Math.max(0, Math.floor(requestedOffset)) : 0;
  const pageSize = 100;
  const page = sorted.slice(offset, offset + pageSize);
  const nextOffset = offset + page.length < sorted.length ? offset + page.length : null;

  return NextResponse.json(
    { results: page, totalMatches: sorted.length, nextOffset, unavailableProviders, unconfiguredProviders },
    { headers: { "Cache-Control": "private, max-age=30, stale-while-revalidate=300" } },
  );
}
