# ADR 0004: Twelve Data for exchange-qualified equities and ETFs

- Status: Accepted
- Date: 2026-12-02

## Context

Atlas has live crypto spot and perpetual adapters, but its market symbol model and API validation were restricted to a small canonical alias set. The next increment needs provider-native identity so the same ticker can be disambiguated by exchange and non-crypto symbols can be selected without inventing a crypto alias.

Twelve Data provides global symbol discovery across equities, ETFs, indices, commodities, funds, fixed income and other instrument types. Its symbol search response includes the provider ticker, instrument name, exchange, MIC, instrument type, country, currency and plan access metadata. The quote/time-series adapter in this decision is deliberately limited to equities and ETFs; discovery results for other classes remain catalogue-only until a compatible, entitlement-aware adapter is implemented.

## Decision

- Generalize the market symbol identifier to accept a strict, bounded provider-native ticker while retaining the curated demo catalog.
- Preserve provider-native symbol, exchange, product type, quote currency and display name in the selected instrument and market-data request.
- Add Twelve Data as a server-side chart adapter for equities and ETFs only.
- Use the global `/symbol_search` response to classify all documented instrument types for discovery; preserve country and exchange metadata.
- Show indices, commodities, mutual funds, fixed income and other classes as `CATALOG` entries, disabled for chart selection until their own adapter and plan entitlement checks exist.
- Search Twelve Data with `/symbol_search`; keep its API key in the server environment and send it through the Authorization header.
- Fetch `/quote` and `/time_series` for the selected instrument; normalize OHLCV values and timestamps before returning a MarketSnapshot.
- Map Atlas timeframes to Twelve Data intervals and poll the selected instrument no more frequently than once per minute.
- Mark results LIVE only when the server API key exists, the operator explicitly confirms the internal-display entitlement, and the selected provider adapter supports that asset class and symbol.
- Require `TWELVE_DATA_DISPLAY_ENTITLEMENT=internal` as an explicit server-side opt-in; an API key alone never enables chart display.
- Keep Twelve Data separate from the public crypto exchange directories and from the provider discovery catalogue.

## Licensing and operational constraints

- Twelve Data's individual Basic tier is not licensed for display; it is internal non-display and capped at 8 API credits/minute and 800/day.
- Individual Grow/Pro/Ultra tiers permit personal/internal display subject to the selected exchange entitlements; they are not a license to show raw market data to external customers.
- Customer-facing commercial display and redistribution require an appropriate business agreement, redistribution rights and any exchange-specific licenses.
- Atlas does not bundle credentials. The operator must set `TWELVE_DATA_API_KEY` server-side and set `TWELVE_DATA_DISPLAY_ENTITLEMENT=internal` only after verifying the plan entitlement for each symbol.
- The adapter does not implement WebSocket streaming, multi-symbol subscriptions, fundamentals, corporate actions or broker execution.

## Consequences

- Search and charts can support provider-native equity/ETF symbols such as `TWELVE-DATA:QQQ` while preserving NASDAQ and country metadata. Search also surfaces indices, commodities, funds, fixed income and other Twelve Data instrument types as explicitly non-selectable catalogue entries.
- Duplicate tickers across exchanges remain distinct instruments.
- The market model is no longer limited to the six built-in demo symbols.
- Tests can validate normalization, error handling and exchange identity without exposing a real API key.
- A live smoke test remains dependent on an operator-supplied API key and valid display entitlement.
