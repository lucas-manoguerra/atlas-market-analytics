# Architecture Overview

## Chart workspace appearance

The chart workspace supports persistent light and dark themes. The browser-local preference is stored as `atlas.theme`; the dark theme is the default. Theme styling covers the workspace, chart chrome, watchlist, chart settings dialog, and price-scale context menu. Explicit chart canvas colors remain user-controlled. See [ADR 0020](../decisions/0020-chart-light-dark-theme.md).

## Application boundaries

Atlas uses the Next.js App Router with feature-oriented modules. The intended dependency direction is:

```text
app (routes and HTTP handlers)
        |
        v
features (use cases and UI)
        |
        v
domain (contracts and rules)

infrastructure implements domain contracts
shared contains cross-feature primitives
store contains minimal cross-feature client state
```

Domain modules must not depend on React, Next.js, SWR, browser APIs or infrastructure implementations.

## Current application routes

| Route | Responsibility |
| --- | --- |
| `/` | Trading workspace and chart experience |
| `/providers` | Provider discovery and comparison |
| `/api/market` | Server-side market snapshot endpoint |
| `/api/market/symbols` | Cached public symbol directory search and pagination |

## Market data flow

1. The trading workspace stores the selected symbol, timeframe and provider in Zustand.
2. The SWR hook requests `/api/market` with the active symbol/timeframe/provider.
3. The route validates query parameters before resolving a provider.
4. The server-side provider registry returns a registered adapter by identifier.
5. The adapter returns the application market snapshot contract.
6. Lightweight Charts renders normalized candles in the browser.
7. For crypto Spot and perpetual instruments, the browser opens one same-origin EventSource to `/api/market/stream`; Spot subscriptions use public Binance, Bybit, OKX and BingX WebSocket feeds, while perpetual subscriptions can add Bitunix Futures as a fifth venue. The server normalizes provider-specific messages and forwards quotes plus per-venue status over SSE. For Capital.com and OANDA v20 CFDs, the same endpoint authenticates upstream, shares identical provider/symbol streams inside the process and forwards validated quotes over SSE.

The current live adapters cover discovered USDT pairs and validated USDC pairs on Binance Spot and USDⓈ-M perpetuals, Bybit Spot and Linear perpetuals, OKX Spot, BingX Spot and perpetual swaps, plus Bitunix Futures USDT/USDC perpetual contracts. Additional Spot quote families are deliberately provider-specific: Binance Spot supports validated FDUSD pairs, and OKX Spot supports validated EUR- and BTC-quoted pairs. Bybit Spot EUR/BTC pairs remain catalogue-only because the REST endpoints responded but the tested public WebSocket subscriptions did not produce quotes; no other additional quote families are enabled. Bitunix USD inverse contracts remain catalogue-only because their volume denominations differ from the linear USDT/USDC contracts. Bitunix Spot instruments are discovered from its public pair directory but remain catalogue-only because the documented Spot WebSocket market methods require signed API credentials. Bybit USDC-settled linear contracts use provider-native symbols such as `BTCPERP`; OKX perpetual swaps remain USDT-only because the current public instrument directory exposes no active USDC-settled linear contracts. BTC, ETH and SOL retain canonical Atlas aliases; other instruments preserve exchange-native symbols. Twelve Data adds exchange-qualified equities and ETFs to charts when its server API key and internal-display entitlement are configured; commodity pairs additionally require a separately verified Commodity exchange entitlement. Its global symbol search also discovers indices, mutual funds, fixed income and other instrument types as catalogue-only entries; indices remain disabled because the vendor still labels that product as coming soon. Alpha Vantage adds personal-use end-of-day equities, ETFs and Forex through daily and weekly bars only. Capital.com adds authenticated broker-specific market snapshots and historical bars for the CFD market catalogue; upstream delay is surfaced in symbol search. OANDA v20 adds account-scoped CFDs when the account belongs to a v20-enabled division; it discovers only instruments the account can trade. CFD volume is normalized to zero because it is not exchange-traded underlying volume. Binance, Bybit, OKX, BingX and Bitunix Futures public WebSocket quotes are opened concurrently for compatible selected crypto instruments and proxied through SSE; the chart follows the selected provider while the symbol details panel compares available venue quotes. Bitunix USD inverse perpetuals remain catalogue-only until their volume units are modeled. Capital.com WebSocket quotes and OANDA v20 pricing HTTP streams are also proxied through SSE; credentials never enter the browser. The server shares same-symbol upstream streams among local SSE subscribers, and disconnecting the final subscriber aborts the upstream connection. OANDA documents a maximum of four price updates per second per instrument and 20 active streams per source IP; Capital.com permits up to 40 instruments per WebSocket connection and requires periodic session pings.

## Dynamic symbol discovery

1. Search Symbol uppercases the query and sends it to `/api/market/symbols`.
2. The route parses an optional `EXCHANGE:SYMBOL` prefix.
3. Public provider directories are loaded server-side and cached for one hour.
4. The route normalizes provider-native instrument identifiers and product types, filters by query, and returns up to 100 results with an offset for pagination.
5. The UI distinguishes live-adapter coverage from catalogue-only discovery. Exchange-native USDT and validated USDC Spot/perpetual instruments, Binance Spot FDUSD and OKX Spot EUR/BTC instruments, and configured Twelve Data equity/ETF/commodity results (indices, funds, fixed income and other unsupported Twelve Data asset classes remain catalogue-only), configured Alpha Vantage EOD equity/ETF/Forex results and authenticated Capital.com and OANDA v20 CFD results are selectable with their source freshness labels.

Directory sources currently include Binance Spot and USDⓈ-M, Bybit Spot and Linear, OKX Spot and Swap, BingX Spot and Swap, Bitunix Spot and Futures (Bitunix Futures charts cover validated USDT/USDC perpetuals; Spot and USD inverse contracts remain catalogue-only; Binance Spot additionally covers FDUSD, OKX Spot covers EUR/BTC, Bybit Spot EUR/BTC remains catalogue-only pending WebSocket validation, and OKX swaps remain USDT-only), credentialed Twelve Data global symbol search for equities, ETFs, commodities, indices, funds, fixed income and other classes (equities, ETFs and commodity pairs have chart adapters; indices remain catalogue-only until vendor availability is confirmed), explicitly prefixed Alpha Vantage equity/ETF symbol search and six-letter Forex pair discovery, authenticated Capital.com CFD market search and OANDA v20 account-scoped CFD discovery. Provider directory failure is isolated: successful sources can still return results while unavailable providers are identified separately. Search results do not imply execution support, private account access or data redistribution rights.

## Discovery catalogue vs. live integrations

These are separate bounded contexts:

- **Provider discovery** stores third-party directory metadata: name, category, official website, declared capabilities, pricing notes and documentation references.
- **Symbol discovery** retrieves public instrument metadata from supported exchanges for search and filtering.
- **Market data infrastructure** stores only adapters implemented and registered in Atlas.

A directory entry or discovered symbol is not a working integration, an endorsement, a security review, an uptime guarantee or permission to redistribute market data. Vendor pricing, rate limits, exchange coverage, latency, licensing and entitlements must be checked against current official documentation.

## Provider adapter contract

`features/market/domain/market-data-provider.ts` defines the application-facing contract. A production adapter must own vendor-specific authentication where required, symbol mapping, request/response translation, validation, rate limits, retry/back-off policy, reconnect behaviour and provider error mapping. Crypto adapters preserve provider-native symbols for discovered USDT and validated USDC instruments, plus validated Binance Spot FDUSD and OKX Spot EUR/BTC pairs; Bitunix Futures validates USDT/USDC perpetual symbols and uses its `tickers` public WebSocket channel; USD inverse contracts remain catalogue-only pending volume-unit modeling, while Bitunix Spot remains catalogue-only pending a credential-free public stream; BTCUSD, ETHUSD and SOLUSD remain canonical aliases for the three primary assets. The Twelve Data adapter accepts validated provider-native equity/ETF symbols and commodity pairs (including slash-delimited symbols such as `XAU/USD`) with exchange identity; indices, funds, fixed income and other unsupported discovery results remain catalogue-only. Alpha Vantage accepts provider-native equity/ETF tickers with a market region and six-letter Forex pairs; it supports only 1D and 1W timeframes and does not invent FX volume. Capital.com uses a server-side API key and account credentials to establish a short-lived session, resolves CFD instruments by provider-native epic, and normalizes bid/ask midpoint candles. OANDA v20 uses a server-side personal access token and account ID, filters the account instrument catalogue to `type=CFD`, and normalizes bid/ask candles. Neither adapter exposes order placement or account operations. The market stream boundary validates provider-native CFD symbols and crypto base/quote assets, keeps provider credentials server-side, normalizes bid/ask quotes and forwards them as SSE. Crypto streams use venue-specific public WebSocket protocols, heartbeat handling, GZIP decoding for BingX and independent exponential reconnect backoff. USDC perpetual fan-out excludes OKX Swap and maps Bybit Linear to its `BASEPERP` native symbol. Spot fan-out is quote-specific: FDUSD is Binance-only, EUR/BTC is OKX-only, and the remaining unvalidated quote families stay catalogue-only. Identical provider/product/symbol subscriptions are shared within a process; separate symbols are not yet multiplexed on a single provider socket. The chart updates the current candle with the incoming midpoint instead of refetching the full history on each tick.

OANDA v20 requires a v20 trading account; the official API is unavailable to OANDA Global Markets and OANDA TMS Brokers divisions. Its account-instrument endpoint is regulatory-division-specific. OANDA requires `OANDA_API_TOKEN`, `OANDA_ACCOUNT_ID` and optionally `OANDA_ENVIRONMENT=practice|live`; practice is the default. Capital.com API keys currently carry trading privileges (the vendor documents no read-only key), so credentials must be treated as high-privilege secrets even though Atlas exposes only market-data endpoints. Capital.com requires `CAPITAL_COM_API_KEY`, `CAPITAL_COM_IDENTIFIER`, `CAPITAL_COM_PASSWORD` and optionally `CAPITAL_COM_ENVIRONMENT=demo|live`; demo is the default. Session tokens are held server-side and refreshed conservatively. Credentials belong in server-side environment variables or a dedicated secret manager. Never place credentials in client components, public environment variables or the discovery JSON. Twelve Data uses `TWELVE_DATA_API_KEY` via the Authorization header; its individual Basic tier is non-display only, individual Grow/Pro/Ultra tiers are for personal/internal display, and customer-facing display/redistribution requires separate business licensing and exchange rights.

## Chart lifecycle

The chart component creates one Lightweight Charts instance per mounted component, updates historical series data when SWR results change, applies live quotes through incremental series updates, and removes chart resources and observers on unmount. Data refreshes must not recreate the chart instance. The market-stream hook closes the previous EventSource when the selected instrument changes or the component unmounts. For crypto it maintains one quote per compatible venue from up to five simultaneous upstream connections; a server process fans out a shared upstream stream to local subscribers for the same provider/symbol and aborts upstream when its last subscriber leaves. Other watchlist rows are not yet multiplexed into the realtime subscription.

## Chart settings

Chart preferences are a separate domain model under `features/market/domain/chart-settings`. The versioned schema owns symbol, status-line, scales, canvas, trading, alerts and events categories; defaults and runtime normalization are centralized, and persistence is accessed through a storage interface rather than browser APIs in domain code. The first storage adapter is browser local storage. Draft settings remain isolated from applied preferences until explicitly applied; cancellation discards the draft. Unsupported future schema versions are treated as read-only so an older client cannot overwrite newer preferences. The Canvas stage exposes background, grid visibility/color/style, scale text, separator color, watermark and chart margins; these are translated into Lightweight Charts options without recreating the chart instance. The Symbol stage exposes independent bullish/bearish body, border and wick colors, previous-close candle coloring, display precision and IANA timezone formatting. These preferences only affect chart presentation; OHLC and provider payloads remain unchanged. Settlement-as-close and contract-change adjustments remain disabled until provider data contracts expose the required source metadata. The Scales stage exposes supported price/time scale modes, axis placement and visibility, autoscaling, inversion, price labels and grid visibility. The price-axis context menu applies these preferences immediately through the same versioned persistence layer and can open the Scales dialog. Price/bar ratio locking, high/low labels and multi-pane-only actions remain explicitly unavailable because Lightweight Charts/Atlas do not currently provide the required behavior. The Status Line stage controls visibility of the symbol/instrument name, timeframe, OHLC, price change, 24-hour quote volume and active indicator values; the main symbol search and timeframe toolbar remain available when their status-line fields are hidden. Trading, Alerts and Events remain intentionally control-free: the Trading Panel/Strategy Tester/Screener/Pine Editor are scaffolds, there is no order/position/paper-trading engine, the Alert action is informational only with no trigger/delivery engine, and no event feed or chart markers are connected. Their separate empty settings types and category-specific capability notices prevent the UI from implying unsupported functionality. See ADR 0019. The model never serializes Lightweight Charts instances or provider data. See ADR 0011 and ADR 0016-0019.

## Testing strategy

- Domain: schema guards, candle invariants, formatting and registry rules.
- API: valid requests, invalid parameters and unregistered provider identifiers.
- Provider adapters: payload normalization, OHLCV invariants, rate-limit errors, timeout handling and symbol mappings.
- Streaming: Binance, Bybit, OKX, BingX and Bitunix Futures WebSocket message validation, quote normalization, venue-specific heartbeat/reconnect handling, BingX GZIP decoding, Bitunix JSON ping/pong, simultaneous exchange subscriptions, Capital.com and OANDA stream validation, SSE route validation, subscription lifecycle and realtime candle bucketing.
- Symbol discovery: provider response normalization, partial provider failures, exchange-prefix matching and result pagination.
- UI: symbol search, watchlist interactions, provider filtering and shortlist.
- Accessibility: automated WCAG 2.1 A/AA checks for accessibility-sensitive surfaces.
- Delivery: lint, TypeScript, tests, production build and dependency peer checks run in CI.
