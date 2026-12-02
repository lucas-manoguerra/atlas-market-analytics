# ADR 0004: Twelve Data for equities, ETFs and commodity pairs

- Status: Accepted
- Date: 2026-12-02

## Context

Atlas has live crypto spot and perpetual adapters, but its market symbol model and API validation were restricted to a small canonical alias set. The next increment needs provider-native identity so the same ticker can be disambiguated by exchange and non-crypto symbols can be selected without inventing a crypto alias.

Twelve Data provides global symbol discovery across equities, ETFs, indices, commodities, funds, fixed income and other instrument types. Its symbol search response includes the provider ticker, instrument name, exchange, MIC, instrument type, country, currency and plan access metadata. The quote/time-series adapter supports equities, ETFs and commodity pairs. Commodity coverage uses the dedicated `COMMODITY` exchange directory and provider-native pair symbols such as `XAU/USD`; its access is plan-dependent. Index search results remain catalogue-only: Twelve Data's public index product page still labels the offering as coming soon. Mutual funds, fixed income and other classes remain catalogue-only until a compatible, entitlement-aware adapter is implemented.

## Decision

- Generalize the market symbol identifier to accept a strict, bounded provider-native ticker while retaining the curated demo catalog.
- Preserve provider-native symbol, exchange, product type, quote currency and display name in the selected instrument and market-data request.
- Add Twelve Data as a server-side chart adapter for equities, ETFs and commodity pairs.
- Use the global `/symbol_search` response to classify all documented instrument types for discovery; preserve country and exchange metadata.
- Enable commodity pairs through `/quote` and `/time_series` only when the API key, general internal-display entitlement and a separate verified Commodity exchange entitlement are configured. Keep indices, mutual funds, fixed income and other classes as `CATALOG` entries until vendor availability and a compatible adapter are confirmed.
- Search Twelve Data with `/symbol_search`; keep its API key in the server environment and send it through the Authorization header.
- Fetch `/quote` and `/time_series` for the selected instrument; normalize OHLCV values and timestamps before returning a MarketSnapshot.
- Map Atlas timeframes to Twelve Data intervals and poll the selected instrument no more frequently than once per minute.
- Mark results LIVE only when the server API key exists, the operator explicitly confirms the internal-display entitlement, and the selected provider adapter supports that asset class and symbol.
- Require `TWELVE_DATA_DISPLAY_ENTITLEMENT=internal` as an explicit server-side opt-in; an API key alone never enables chart display. Commodity instruments additionally require `TWELVE_DATA_COMMODITY_ENTITLEMENT=internal`, after verifying plan access to the Commodity exchange.
- Keep Twelve Data separate from the public crypto exchange directories and from the provider discovery catalogue.

## Licensing and operational constraints

- Twelve Data's individual Basic tier is not licensed for display; it is internal non-display and capped at 8 API credits/minute and 800/day.
- Individual Grow/Pro/Ultra tiers permit personal/internal display subject to the selected exchange entitlements; they are not a license to show raw market data to external customers.
- Customer-facing commercial display and redistribution require an appropriate business agreement, redistribution rights and any exchange-specific licenses.
- Atlas does not bundle credentials. The operator must set `TWELVE_DATA_API_KEY` server-side and set `TWELVE_DATA_DISPLAY_ENTITLEMENT=internal` only after verifying internal-display rights. Commodity instruments additionally require `TWELVE_DATA_COMMODITY_ENTITLEMENT=internal` after confirming that the subscription includes the Commodity exchange (listed by Twelve Data under Grow+ / Venture+ access).
- The adapter does not implement WebSocket streaming, multi-symbol subscriptions, fundamentals, corporate actions or broker execution. Commodity spot pairs are not futures contracts and do not imply futures market coverage.

## Consequences

- Search and charts can support provider-native equity/ETF symbols such as `TWELVE-DATA:QQQ` and commodity pairs such as `TWELVE-DATA:XAU/USD`. Exchange identity and country metadata are preserved. Indices, funds, fixed income and other unsupported Twelve Data instrument types remain explicitly non-selectable catalogue entries.
- Duplicate tickers across exchanges remain distinct instruments.
- The market model is no longer limited to the six built-in demo symbols.
- Tests can validate normalization, error handling and exchange identity without exposing a real API key.
- A live smoke test remains dependent on an operator-supplied API key and valid display entitlement.
