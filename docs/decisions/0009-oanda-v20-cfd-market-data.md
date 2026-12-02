# ADR 0009: OANDA v20 CFD market data

- Status: Accepted
- Date: 2026-12-02

## Context

OANDA's v20 REST API provides account-scoped instrument discovery, pricing and historical candles. The instrument catalogue is dependent on the regulatory division of the account. The API requires a v20 trading account and personal access token; it is not available to OANDA Global Markets or OANDA TMS Brokers divisions.

## Decision

- Integrate OANDA as `oanda-v20`, distinct from Capital.com and the underlying instrument, using the provider-native instrument name (for example `US30_USD`).
- Require a server-side personal access token and account ID. Default to the practice environment; live requires an explicit environment setting. Treat the token as a high-privilege account secret even though Atlas calls only read endpoints.
- Discover only instruments returned by the authenticated account endpoint with `type=CFD`. Do not infer CFDs from currency pairs, metals or underlying asset names.
- Use the account pricing endpoint for current bid/ask and the instrument candles endpoint with `price=BA` for history. Normalize bid/ask midpoint OHLC.
- Normalize candle volume to zero: OANDA's candle `volume` is the number of prices created in the period, not exchange-traded CFD volume.
- Expose only market discovery, pricing and historical candles. Do not expose orders, trades, positions, account balances or account mutation.

## Consequences

- This adapter works only with eligible OANDA v20 accounts. OANDA Global Markets and OANDA TMS Brokers accounts cannot use this API; other account divisions may have different CFD product availability.
- The authenticated account instrument list is authoritative for the available CFDs and can differ by regulatory division.
- REST polling is implemented first. OANDA pricing streaming, reconnect logic and subscription lifecycle are separate follow-up work.
- No live upstream verification is possible until a v20 token and account ID are configured; adapter behaviour is validated with deterministic fixtures.

## References

- [OANDA v20 API introduction and account requirements](https://developer.oanda.com/rest-live-v20/introduction/)
- [OANDA account instruments endpoint](https://developer.oanda.com/rest-live-v20/account-ep/)
- [OANDA pricing and historical candles](https://developer.oanda.com/rest-live-v20/pricing-ep/)
- [OANDA CFD eligibility by division](https://help.oanda.com/us/en/faqs/trade-cfds-steps.htm)
