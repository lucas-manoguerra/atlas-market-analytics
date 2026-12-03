# ADR 0015: Additional validated Spot quote currencies

## Status

Accepted

## Context

Search Symbol discovers a broader set of quote assets than the chart adapters and simultaneous public WebSocket fan-out can safely support. Directory presence alone is not proof that a quote family has valid ticker, historical candle, volume and realtime semantics. The quote asset must remain attached to the provider-native instrument identity and to the normalized snapshot.

## Decision

- Enable Binance Spot `FDUSD` pairs only. Preserve concatenated symbols such as `BTCFDUSD`, request ticker and klines using that exact native symbol, and keep quote turnover denominated in FDUSD.
- Enable OKX Spot `EUR` and `BTC` quote pairs only. Preserve hyphenated native instrument IDs such as `BTC-EUR` and `ETH-BTC`; parse the quote currency from the provider instrument ID when the request does not supply it. The 24-hour `volCcy24h` remains quote-currency turnover, while candle `vol` remains base-asset quantity.
- Extend the same-origin SSE route and client hook with quote-specific provider allowlists: Binance Spot only for FDUSD, OKX Spot only for EUR/BTC. Do not fan these instruments out to venues that have not passed realtime validation.
- Keep Bybit Spot EUR/BTC instruments catalogue-only: REST ticker and kline requests returned valid data for BTCEUR and ETHBTC, but public WebSocket subscriptions did not produce a quote during the live smoke window.
- Keep other discovered quote assets catalogue-only unless the provider/product combination passes directory status, ticker, historical candles, volume-unit and WebSocket checks. The directory audit found Bybit Linear and BingX perpetual markets in USDT/USDC; OKX Swap linear markets in USDT plus separate USD inverse contracts; Binance USDⓈ-M in USDT/USDC plus isolated BTC/USD1/U-denominated contracts; and a single active BingX Spot BTC-quoted pair (`ETH-BTC`). The latter returned REST ticker and candles but no quote on its public WebSocket during the smoke window. Perpetual quote coverage remains unchanged (USDT/USDC only where already validated).

## Validation

- Binance Spot `BTCFDUSD`: public 24-hour ticker and historical klines returned HTTP 200 with valid payloads; public `btcfdusd` bookTicker stream delivered a matching bid/ask quote. Adapter fixtures verify native symbol preservation and FDUSD quote/volume identity.
- OKX Spot `BTC-EUR` and `ETH-BTC`: public ticker and candle endpoints returned successful `code=0` payloads with two historical rows; public `tickers` subscriptions delivered matching instrument IDs and bid/ask quotes. Adapter fixtures verify quote-currency identity and native symbol preservation.
- Bybit Spot `BTCEUR` and `ETHBTC`, and BingX Spot `ETH-BTC`: ticker and kline endpoints returned successful payloads; matching public ticker/bookTicker subscriptions timed out without receiving a quote, so the instruments remain catalogue-only.
- Deterministic tests cover adapter symbol validation, REST normalization, quote-specific directory availability, SSE native symbol construction and client provider fan-out.

## Consequences

- Binance Spot contributes a live FDUSD feed; OKX Spot contributes live EUR/BTC feeds. The stream remains a single-provider feed for those quote families rather than incorrectly advertising unsupported venue comparisons.
- Bybit Spot and BingX Spot can still surface EUR/BTC/BTC-quoted instruments in Search Symbol where discovered, but they are disabled until realtime availability is validated.
- No private endpoints, credentials, trading or account streams are introduced. No additional perpetual quote families are enabled.

## References

- [Binance Spot REST API](https://developers.binance.com/docs/binance-spot-api-docs/rest-api)
- [Binance Spot WebSocket streams](https://developers.binance.com/docs/binance-spot-api-docs/web-socket-streams)
- [Bybit V5 market tickers](https://bybit-exchange.github.io/docs/v5/market/tickers)
- [Bybit V5 market kline](https://bybit-exchange.github.io/docs/v5/market/kline)
- [Bybit public WebSocket ticker](https://bybit-exchange.github.io/docs/v5/websocket/public/ticker)
- [OKX API documentation](https://www.okx.com/docs-v5/en/)
