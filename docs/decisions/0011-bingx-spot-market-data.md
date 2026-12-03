# ADR 0011: Add BingX Spot public market data

## Status

Accepted

## Context

Atlas supports dynamic USDT instrument discovery and public REST chart adapters for Binance, Bybit and OKX Spot, plus BingX USDT-M perpetuals. BingX Spot pairs can be discovered from the exchange's public directory but were not chartable, leaving a gap in the Spot/perpetual coverage matrix.

## Decision

Register a dedicated `bingx-spot` adapter using only unauthenticated public market-data endpoints:

- `GET /openApi/spot/v1/common/symbols` for active Spot pair discovery.
- `GET /openApi/spot/v1/ticker/24hr?symbol=...` for the 24-hour ticker snapshot.
- `GET /openApi/spot/v2/market/kline?symbol=...&interval=...&limit=...` for OHLCV candles.

The adapter supports discovered USDT Spot pairs only. It preserves BingX's native `BASE-USDT` instrument identifier, validates the returned ticker symbol, parses the percent suffix returned by the 24-hour ticker, normalizes newest-first kline rows into chronological candles, and uses base-asset candle volume. It does not use private endpoints, credentials, WebSocket subscriptions or order execution.

## Consequences

- BingX Spot results are selectable and labeled LIVE only for active USDT pairs.
- Non-USDT pairs remain visible as catalogue-only results until their quote currency and provider semantics are explicitly supported.
- REST polling remains the live chart refresh mechanism; this is not a streaming integration.
- Public API errors and rate limits are surfaced through the common market-data error boundary without automatic retries.

## References

- [BingX Spot public API reference](https://github.com/BingX-API/api-ai-skills/blob/main/skills/spot-market/api-reference.md)
- [BingX API rate-limit update](https://bingx.com/en/support/articles/31103871611289)
