# ADR 0014: Bitunix public market-data integration

## Status

Accepted

## Context

Atlas needs an additional exchange source for Search Symbol, historical crypto charts and simultaneous realtime venue comparison. Bitunix publishes separate public REST and WebSocket interfaces for Futures and Spot. Their authentication requirements are not equivalent.

## Decision

- Add `bitunix-futures` as a fully supported public market-data provider for perpetual contracts. Use `https://fapi.bitunix.com` REST endpoints for trading-pair discovery, 24-hour tickers and historical klines, plus `wss://fapi.bitunix.com/public/` for the public `tickers` channel. No API key or private account credentials are required for these Futures public interfaces.
- Mark a Futures instrument LIVE only when its directory row is `symbolStatus=OPEN`, `isApiSupported=true`, and its quote currency belongs to a family validated through ticker, kline and WebSocket data. The currently validated live quote families are USDT and USDC. USD inverse contracts remain catalogue-only until their distinct volume denomination is modeled and validated.
- Preserve native symbols (`BASEUSDT`, `BASEUSDC`, `BASEUSD`) and publish the chart ticker as `BASEQUOTE.P`. USD inverse contracts are discovered but not selectable: live samples showed `baseVol` and `quoteVol` denominated differently from linear USDT/USDC contracts, so their volume currency cannot safely be inferred from the quote asset.
- Normalize the Futures `quoteVol` field as 24-hour quote turnover and `baseVol` as candle volume for the validated linear USDT/USDC contracts; discard individual OHLC rows whose high/low range contradicts their open/close values, and reject a response if no valid candles remain. Compute 24-hour percentage change from the reported `lastPrice` and `open` fields. Convert the exchange's millisecond candle timestamps to the chart's Unix-second convention and sort candles chronologically.
- Add `bitunix-spot` public directory discovery for active (`isOpen=1`) pairs, but keep every Spot result CATALOG-only and disabled for chart selection. The official Spot WebSocket examples require `apiKey`, `nonce`, `timestamp` and `sign` even for market methods. Atlas will not request or store account credentials solely to enable public chart streaming.
- Keep Bitunix Futures in the existing same-origin SSE architecture. Subscribe to `{symbol, ch: tickers}`, normalize `bd`/`ak` best bid/ask, `la` last price and `ts` exchange timestamp, and send the documented JSON ping at a conservative interval. Reconnect Bitunix independently from other providers.
- Add Bitunix Futures to the market provider registry, provider selector, dynamic symbol directory, stream validation and concurrent quote fan-out.

## Validation

- Public REST calls returned open trading-pair metadata, 24-hour tickers and historical klines for BTCUSDT, BTCUSDC and BTCUSD.
- Public WebSocket subscriptions returned live `tickers` updates for BTCUSDT, BTCUSDC and BTCUSD concurrently. The `tickers` channel is required because it includes best bid (`bd`) and ask (`ak`); the singular `ticker` channel does not include those fields. USD inverse contracts were tested for ticker and stream availability but remain CATALOG-only because the reported volume units differ from the linear USDT/USDC contracts.
- Spot public REST returned pair metadata, latest price and historical klines. Spot WebSocket documentation was inspected and its signed request requirement was confirmed.
- Deterministic tests cover quote-family matching, REST response validation, OHLCV normalization, directory status filtering, native symbol construction, WebSocket parsing, SSE allow-lists and hook fan-out.

## Consequences

- Bitunix Futures contributes up to one additional realtime quote for supported perpetual instruments; the USDT/USDC fan-out grows to five venues, while USD inverse perpetuals remain catalogue-only.
- Bitunix Spot remains searchable but cannot be selected as a chart feed until an unauthenticated public streaming path is documented and validated.
- USD inverse contracts and other Bitunix quote families remain catalogue-only until their price, candle, turnover and volume denomination semantics are independently audited.
- This integration is public market-data only. It does not implement private account streams, API-key storage, order execution, margin management or withdrawals.

## References

- [Bitunix API documentation](https://www.bitunix.com/api-docs)
- [Bitunix Futures trading pairs](https://www.bitunix.com/api-docs/futures/market/get_trading_pairs.html)
- [Bitunix Futures tickers](https://www.bitunix.com/api-docs/futures/market/get_tickers.html)
- [Bitunix Futures klines](https://www.bitunix.com/api-docs/futures/market/get_kline.html)
- [Bitunix Futures public WebSocket](https://www.bitunix.com/api-docs/futures/websocket/prepare/WebSocket.html)
- [Bitunix Futures ticker channel](https://www.bitunix.com/api-docs/futures/websocket/public/Ticker%20Channel.html)
- [Bitunix Spot public REST](https://www.bitunix.com/api-docs/spots/en_us/public/)
- [Bitunix Spot public WebSocket](https://www.bitunix.com/api-docs/spots/en_us/public-ws/)
