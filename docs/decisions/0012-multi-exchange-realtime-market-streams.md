# ADR 0012: simultaneous public exchange WebSocket market streams

## Status

Accepted

## Context

Crypto market charts currently use public REST polling. Capital.com and OANDA already have a server-side streaming boundary, but it is broker-specific and supports only the selected CFD provider. Atlas needs realtime crypto quotes from several exchanges at once so that the selected chart can use its chosen venue while the workspace compares independent venue prices.

## Decision

- Extend the existing same-origin `/api/market/stream` SSE boundary to support public market-data WebSockets from Binance, Bybit, OKX and BingX.
- For the selected Spot instrument, open one public connection per exchange: Binance Spot, Bybit Spot, OKX Spot and BingX Spot. For a selected USDT-M perpetual, open the corresponding Binance USDⓈ-M, Bybit Linear, OKX Swap and BingX Swap connections.
- Construct provider-native symbols on the server from validated base/quote assets. Never accept arbitrary upstream URLs, topics or raw subscription payloads from the browser.
- Subscribe only to best bid/ask (`bookTicker` / `tickers`) and normalize each venue to provider ID, native symbol, bid, ask, midpoint and exchange timestamp.
- Keep public exchange sockets on the server. The browser receives normalized quote and per-provider connection-status events over one same-origin EventSource.
- Share an identical provider/product/symbol upstream socket among SSE subscribers within a Node.js process. Abort it when the last local subscriber disconnects.
- Reconnect an exchange independently with exponential backoff capped at 30 seconds; one venue failing must not interrupt the other three.
- Implement venue-specific protocol handling: Bybit JSON ping, OKX text ping/pong, BingX GZIP decompression and application ping/pong. Binance protocol ping/pong is handled by the WebSocket runtime; its documented 24-hour connection lifetime is handled by reconnecting after closure.
- Keep the existing authenticated Capital.com WebSocket and OANDA v20 pricing stream behavior unchanged.

## Consequences

- A selected crypto instrument can receive up to four independent venue quotes simultaneously; the chart continues to follow the user-selected provider.
- The selected instrument detail panel exposes each venue's latest quote and connection status.
- These are public market-data subscriptions only. No API keys, private account channels, order execution or user-data streams are used.
- The current implementation opens one socket per provider/instrument. Same provider/symbol subscribers share that socket within one process, but different symbols are not yet multiplexed onto a shared provider connection.
- Only the active chart instrument is streamed. Other watchlist rows remain REST/demo-backed until a bounded multi-symbol subscription feature is implemented.
- The server caps the process-local exchange registry at 64 unique provider/product/symbol streams (16 four-venue instrument groups) to bound socket fan-out. Multi-instance deployment requires a shared broker/multiplexer and centralized connection budgeting to avoid duplicate upstream connections across instances.
- Best bid/ask is a quote stream, not a full order book or trade tape. Candle history remains REST-backed; incoming midpoint quotes update the current chart candle with zero synthetic volume.
- Hosting must support long-lived Node.js WebSocket connections and SSE responses without proxy buffering.

## References

- [Binance Spot WebSocket Streams](https://github.com/binance/binance-spot-api-docs/blob/master/web-socket-streams.md)
- [Bybit V5 WebSocket Connect](https://bybit-exchange.github.io/docs/v5/ws/connect)
- [Bybit V5 ticker topic](https://bybit-exchange.github.io/docs/v5/websocket/public/ticker)
- [OKX API v5 WebSocket](https://www.okx.com/docs-v5/en/#websocket)
- [OKX WebSocket port 8443 discontinuation](https://www.okx.com/docs-v5/log_en/)
- [BingX Spot WebSocket market data](https://github.com/BingX-API/api-ai-skills/blob/main/skills/spot-ws-market/api-reference.md)
- [BingX Swap WebSocket market data](https://github.com/BingX-API/api-ai-skills/blob/main/skills/swap-ws-market/api-reference.md)
- [Existing broker stream architecture, ADR 0010](./0010-broker-live-market-streaming.md)
