# ADR 0013: Validated USDC crypto market coverage

## Context

Atlas previously enabled live crypto chart adapters only for USDT-quoted markets. The public instrument directories expose additional quote currencies, but discovery alone is not evidence that a provider's ticker, historical candles, quote-volume units and WebSocket symbol format are compatible with the application.

## Decision

Enable USDC only for provider/product combinations whose active public instruments and REST/WebSocket contracts have been validated. Preserve provider-native symbols and the quote/volume currency independently.

| Provider | Product | USDT | USDC | USDC native symbol convention |
| --- | --- | --- | --- | --- |
| Binance | Spot | Live | Live | `BASEUSDC` |
| Binance | USDⓈ-M perpetual | Live | Live | `BASEUSDC` |
| Bybit | Spot | Live | Live | `BASEUSDC` |
| Bybit | Linear perpetual | Live | Live | `BASEPERP` (quote/settlement coin is USDC) |
| OKX | Spot | Live | Live | `BASE-USDC` |
| OKX | Swap | Live | Catalogue only | No active USDC-settled linear swap was present in the public instrument directory during validation |
| BingX | Spot | Live | Live | `BASE-USDC` |
| BingX | Perpetual swap | Live | Live | `BASE-USDC` |

- REST adapters validate the requested quote currency against the provider-native symbol. A mismatched symbol/quote pair is rejected.
- Quote-denominated turnover/volume is labeled with the actual quote currency (USDC or USDT). OKX Swap continues to report its existing base-asset volume semantics.
- Symbol search marks USDC as LIVE only for the provider/product combinations in the matrix. Unsupported or unverified quote currencies remain catalogue-only.
- The same-origin SSE route constructs provider-native subscription symbols. Bybit USDC linear subscriptions use `BASEPERP`; USDC perpetual subscriptions exclude OKX Swap.
- The browser compares all supported venue quotes concurrently and does not open an upstream stream for an unsupported venue.
- No additional quote currencies (EUR, BTC, FDUSD, USD1 or others) are enabled by this decision. They require an independent audit of active instruments, REST snapshots, candles, volume units and WebSocket semantics.

## Validation

The implementation includes adapter fixtures, symbol-directory tests, quote-currency mismatch tests, SSE symbol-construction tests and browser subscription tests. Live public smoke checks validated REST ticker/candle retrieval and concurrent WebSocket quotes for seven USDC feeds: Binance Spot/USDⓈ-M, Bybit Spot/Linear, OKX Spot and BingX Spot/Swap.

## Consequences

- USDC instruments become selectable as LIVE only where the complete chart data path is implemented.
- Provider-native identity remains intact; Atlas does not rewrite Bybit `BTCPERP` as a fabricated `BTCUSDC` symbol.
- OKX USDC perpetuals remain visible as catalogue-only if discovered, until the exchange publishes an active compatible contract and its settlement semantics are validated.
- Public exchange data terms, display rights and redistribution permissions still require review before commercial deployment.
