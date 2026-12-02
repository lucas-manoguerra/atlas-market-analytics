# ADR 0007: Capital.com CFD market data

- Status: Accepted
- Date: 2026-12-02

## Context

Atlas needs broker-specific CFD instruments without conflating them with their underlying equities, indices, commodities or FX references. Capital.com documents authenticated REST endpoints for market discovery, market snapshots and historical prices, plus WebSocket subscriptions for quotes and OHLC updates.

## Decision

- Integrate Capital.com as a dedicated `capital-com` provider with product type `cfd` and provider-native market `epic` identifiers.
- Keep the API key, account identifier and password exclusively on the server. Default to the demo environment; live access requires an explicit environment setting.
- Establish short-lived API sessions server-side, reuse them across symbol search and chart requests, and retry a single request after an authentication rejection. This also avoids unnecessary session creation under the vendor’s one-session-request-per-second limit.
- Normalize bid/ask price components to midpoint OHLC values for the chart. Do not represent CFD quote activity as underlying exchange volume; normalized volume is zero.
- Expose market discovery, snapshots and historical bars only. Do not expose trading, order placement, positions or account management.
- Label the data source as Capital.com and preserve the broker-specific epic in the selected instrument.

## Consequences

- A Capital.com account, API key, account credentials and supported jurisdiction are required for a usable feed. Capital.com currently documents only one API-key privilege type and states that it permits trading; there is no read-only key. Atlas does not expose any order, position or account-mutation endpoint, but operators must treat these server-side credentials as high-privilege secrets.
- CFD availability, pricing, market hours and delays depend on the user's Capital.com account and regional offering.
- REST snapshots and historical bars are implemented first. WebSocket streaming is a separate follow-up and must include reconnect, subscription lifecycle and selected-symbol limits.
- No real upstream verification is possible until valid credentials are configured; adapter behaviour is validated with deterministic fixtures.

## References

- [Capital.com Public API](https://open-api.capital.com/)
- [Capital.com API market discovery and historical prices](https://open-api.capital.com/)
