# ADR 0010: broker live market streaming

- Status: Accepted
- Date: 2026-12-02

## Context

Capital.com exposes market-data WebSocket subscriptions authenticated with the session's CST and X-SECURITY-TOKEN. Its WebSocket session must be kept alive with the provider ping endpoint; a connection can subscribe to up to 40 instruments. OANDA v20 exposes an account pricing stream over chunked HTTP responses, with JSON-lines messages and heartbeats; it emits at most four price updates per second per instrument and documents an aggregate limit of 20 active streams per source IP.

The browser must not receive Capital.com session tokens, API keys, account credentials or OANDA personal access tokens. The chart needs live price updates without repeatedly replacing the full historical candle series.

## Decision

- Add a same-origin `GET /api/market/stream` SSE endpoint for configured Capital.com and OANDA v20 CFDs only.
- Keep all provider authentication and upstream connections in the Node.js server runtime. The client receives only normalized bid, ask, midpoint and timestamp fields.
- Use Capital.com's documented WebSocket quote subscription and send the documented REST session ping every eight minutes to preserve the ten-minute inactivity window.
- Use OANDA's official streaming host and `/v3/accounts/{accountID}/pricing/stream` endpoint; parse newline-delimited JSON and ignore heartbeat messages.
- Share an identical provider/symbol upstream connection among SSE subscribers within one Node.js process. Abort the upstream when the final local subscriber disconnects. Cap OANDA at 16 unique local streams per process to leave headroom below its documented 20-stream per-source-IP limit.
- Use EventSource reconnection after a stream closes unexpectedly. A symbol/provider change closes the prior EventSource.
- Update the current chart candle through Lightweight Charts incremental `series.update` calls. Do not refetch historical candles for each tick.
- Preserve quote semantics: midpoint is `(bid + ask) / 2`; no synthetic volume is added. When the first observed tick belongs to a new candle period, it initializes that candle's open/high/low/close because the true first tick of the period may have been missed.

## Consequences and limitations

- Only the selected CFD chart is streamed in this iteration; multi-symbol watchlist subscriptions are separate work.
- Upstream sharing is process-local. A multi-instance deployment needs a distributed stream broker/multiplexer and centralized connection budgeting, particularly to respect OANDA's per-source-IP stream limit.
- Capital.com API keys are trading-privileged; Atlas uses only read-only market-data operations, but the credential itself is not read-only.
- No live upstream integration test can run until real broker credentials are configured. Deterministic fixtures cover parsing, route validation and candle updates.
- SSE requires a hosting platform that supports long-lived Node.js responses and disables response buffering for the stream route.

## References

- [Capital.com Public API: WebSocket API and market data subscriptions](https://open-api.capital.com/)
- [Capital.com API limitations and session ping](https://open-api.capital.com/)
- [OANDA v20 Pricing stream endpoint](https://developer.oanda.com/rest-live-v20/pricing-ep/)
- [OANDA v20 Development Guide: streaming URLs and connection limits](https://developer.oanda.com/rest-live-v20/development-guide/)
