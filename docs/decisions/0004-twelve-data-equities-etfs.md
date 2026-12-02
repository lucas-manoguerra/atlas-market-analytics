# ADR 0004: Twelve Data for exchange-qualified equities and ETFs

- Status: Accepted
- Date: 2026-12-02

## Context

Atlas has live crypto spot and perpetual adapters, but its market symbol model and API validation were restricted to a small canonical alias set. The next increment needs provider-native identity so the same ticker can be disambiguated by exchange and non-crypto symbols can be selected without inventing a crypto alias.

Twelve Data provides REST reference search, quote and time-series endpoints for equities and ETFs. Its symbol search response includes the provider ticker, instrument name, exchange, MIC, instrument type, country and currency. The quote/time-series API supports exchange-qualified instruments and a documented interval set.

## Decision

- Generalize the market symbol identifier to accept a strict, bounded provider-native ticker while retaining the curated demo catalog.
- Preserve provider-native symbol, exchange, product type, quote currency and display name in the selected instrument and market-data request.
- Add Twelve Data as a server-side adapter for equities and ETFs only.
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

- Search and charts can support provider-native symbols such as `TWELVE-DATA:QQQ` while preserving NASDAQ as the exchange.
- Duplicate tickers across exchanges remain distinct instruments.
- The market model is no longer limited to the six built-in demo symbols.
- Tests can validate normalization, error handling and exchange identity without exposing a real API key.
- A live smoke test remains dependent on an operator-supplied API key and valid display entitlement.
