# ADR 0002: Use Binance Spot public REST for the first live crypto feed

- Status: Accepted
- Date: 2026-12-02

## Context

Atlas needs a first real market-data integration to prove the provider adapter contract end-to-end. The initial instruments include BTC, ETH and SOL. Binance documents a market-data-only REST host that serves public endpoints without API-key authentication.

## Decision

Register a `binance-spot` adapter using `https://data-api.binance.vision` for:
- `GET /api/v3/ticker/24hr` to retrieve latest price, 24-hour percentage change and quote volume.
- `GET /api/v3/klines` to retrieve historical OHLCV candles.

Map Atlas aliases `BTCUSD`, `ETHUSD` and `SOLUSD` to `BTCUSDT`, `ETHUSDT` and `SOLUSDT`. Preserve the provider's `USDT` quote asset in the returned snapshot and UI. Do not label it as USD.

The adapter polls via REST every 30 seconds. It uses request timeouts, strict runtime validation, safe candle limits, and explicit handling of HTTP 429/418 including the upstream `Retry-After` value. It does not automatically retry rate-limited requests.

## Consequences

- No API credentials are needed for this public market-data-only integration.
- The first live provider supports crypto spot only; equities and FX remain on Atlas Demo until separate providers are integrated.
- Market data is not a trading permission. Order/account endpoints and private user streams are out of scope.
- WebSocket streams are deferred to a separate task.
- The provider's current terms, market-data display permissions and redistribution rights must be reviewed before commercial distribution.

## Official references

- [Binance Market Data Only URLs](https://github.com/binance/binance-spot-api-docs/blob/master/faqs/market_data_only.md)
- [Binance Spot REST API](https://developers.binance.com/en/docs/products/spot/rest-api)
- [Binance Kline/Candlestick Data](https://github.com/binance/binance-spot-api-docs/blob/master/rest-api.md#klinecandlestick-data)
