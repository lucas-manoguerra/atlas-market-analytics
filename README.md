# Atlas — Market Analytics

A modular trading workstation built with Next.js App Router, TypeScript, Tailwind CSS, HeroUI, Lightweight Charts, SWR, Zustand and Vitest.

## Getting started

Copy `.env.example` to `.env.local` for optional provider credentials. Twelve Data equities/ETFs require `TWELVE_DATA_API_KEY` and `TWELVE_DATA_DISPLAY_ENTITLEMENT=internal` after verifying internal-display rights. Commodity pairs additionally require `TWELVE_DATA_COMMODITY_ENTITLEMENT=internal` after verifying that the plan includes the Commodity exchange and internal display rights. Alpha Vantage requires `ALPHA_VANTAGE_API_KEY` and `ALPHA_VANTAGE_USAGE=personal` for eligible personal, non-commercial use. OANDA v20 CFDs require `OANDA_API_TOKEN` and `OANDA_ACCOUNT_ID` (practice by default); this requires a v20 account and is unavailable to OANDA Global Markets and OANDA TMS Brokers divisions. Capital.com CFDs require `CAPITAL_COM_API_KEY`, `CAPITAL_COM_IDENTIFIER` and `CAPITAL_COM_PASSWORD` (the custom API-key password, not necessarily the account login password); the default environment is `demo`. Capital.com API keys are trading-privileged (there is no read-only key), so protect them as high-privilege secrets. Crypto Spot charts retain the Binance, Bybit, OKX and BingX public WebSocket feeds for USDT/USDC, with Binance-only FDUSD and OKX-only EUR/BTC Spot support validated independently; perpetual charts add Bitunix Futures as a fifth venue for validated USDT/USDC instruments. Bitunix USD inverse contracts remain catalogue-only pending volume-unit validation, and Bitunix Spot remains catalogue-only because its documented WebSocket market methods require signed API credentials; Capital.com and OANDA v20 CFD charts use server-proxied live price streams when credentials are configured. Keep every credential server-side; never prefix keys with `NEXT_PUBLIC_`.

Requirements: Node.js 22.12.0+ and pnpm 12.16.1 (the exact version is pinned in `package.json`).

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

## Routes

- `/`: Trading workspace with chart, drawing toolbar, watchlist and symbol details.
- `/providers`: Provider discovery catalogue and comparison shortlist.
- `/api/market`: Server-side market data route with provider selection via `?provider=<id>`.
- `/api/market/stream`: Public crypto-exchange WebSocket quotes and authenticated-upstream CFD price streams proxied to the browser as Server-Sent Events (SSE).
- `/api/market/symbols`: Cached provider symbol discovery with exchange-prefix search and offset pagination.

## Trading workspace

The terminal uses a TradingView Supercharts-inspired composition: top symbol/timeframe/indicator toolbar, left drawing-tool rail, central chart, right watchlist/detail dock and bottom analysis tabs. Atlas retains its own identity and does not use TradingView's proprietary branding or charting assets.

Implemented chart interactions include Search Symbol (`/` or `Ctrl/Cmd+K`), uppercase input, `EXCHANGE:SYMBOL` filtering, public exchange and broker directory results, feed-availability labels, timeframe selection, candlestick/line mode, volume and SMA 20 overlays, visible-range presets, and a versioned chart settings dialog with canvas and symbol presentation controls (independent candle body/border/wick colors, previous-close coloring, price precision and timezone), plus a price-axis context menu for supported scale modes, autoscaling, inversion, labels and axis placement, and configurable Status Line fields for symbol, timeframe, OHLC, change, volume and active indicators. Trading, Alerts and Events remain visible categories with explicit capability notices and no fake controls until their underlying features exist. The Lightweight Charts library is used for rendering. Spot charts subscribe to Binance, Bybit, OKX and BingX public WebSocket quotes; perpetual charts additionally subscribe to Bitunix Futures for supported quote families, with all compatible feeds proxied through a same-origin SSE endpoint; the selected provider drives the chart while the symbol details panel compares all available venue quotes. Capital.com WebSocket and OANDA v20 pricing streams remain server-proxied for configured CFDs; credentials remain server-side, changing symbols closes the previous browser subscription, and live ticks update the current chart bar incrementally. The search directory supports provider-native equity and ETF symbols with exchange and country metadata, plus Twelve Data commodity pairs such as `XAU/USD`; Twelve Data global discovery also surfaces indices, funds, fixed income and other instrument types as disabled catalogue-only entries until vendor availability and compatible chart adapters are confirmed; Twelve Data results use the `TWELVE-DATA:SYMBOL` prefix. Alpha Vantage also discovers six-letter Forex pairs (for example `ALPHA-VANTAGE:EURUSD`) without spending a symbol-search API call.

The current drawing toolbar and bottom analysis panels are UI scaffolds: selecting a drawing tool updates the active state, but the drawing primitives, Pine editor, strategy testing, broker execution and persistent workspace layouts are not implemented yet.

## Provider ecosystem

The directory snapshot is sourced from [Awesome Trading Services, Market Data APIs & Crypto Analytics](https://github.com/lentrade/trading-awesome), commit `a6bc8a6`, under CC0-1.0. The checked-in snapshot contains 207 ecosystem entries across data vendors, exchanges, brokers, research, analytics and infrastructure. It currently classifies 32 entries under market data and 8 under crypto exchanges.

**This is a discovery catalogue, not 207 production feeds.** Its entries are not all interchangeable market-data APIs. The UI supports search, category filtering, pagination (30 entries per page) and a comparison shortlist of up to four vendors. Source metadata is shown as supplied; current pricing, product availability, rate limits, market entitlements, latency and redistribution rights must be verified with each vendor before a commercial integration.

## Provider adapter architecture

- `features/market/domain/market-data-provider.ts`: internal provider contract and market data request/quote types.
- `features/market/infrastructure/provider-registry.ts`: server-side adapter registry.
- `features/market/infrastructure/mock-market-adapter.ts`: deterministic Atlas Demo data for crypto, equities and FX.
- `features/market/infrastructure/binance-spot-adapter.ts`: public Binance Spot REST data for discovered USDT/USDC pairs and validated FDUSD Spot pairs.
- `features/market/infrastructure/binance-usdm-futures-adapter.ts`: public Binance USDⓈ-M perpetual market data for discovered USDT and validated USDC contracts.
- `features/market/infrastructure/bybit-linear-adapter.ts`: public Bybit Linear perpetual market data for discovered USDT and USDC contracts (USDC symbols use the native `BASEPERP` format).
- `features/market/infrastructure/bybit-spot-adapter.ts`: public Bybit Spot market data for discovered USDT and validated USDC pairs.
- `features/market/infrastructure/okx-swap-adapter.ts`: public OKX Swap market data for all discovered USDT contracts.
- `features/market/infrastructure/okx-spot-adapter.ts`: public OKX Spot market data for discovered USDT/USDC pairs and validated EUR/BTC quote pairs.
- `features/market/infrastructure/bingx-spot-adapter.ts`: public BingX Spot ticker and candlestick data for discovered USDT and validated USDC pairs.
- `features/market/infrastructure/bingx-swap-adapter.ts`: public BingX perpetual market data for discovered USDT and validated USDC contracts.
- `features/market/infrastructure/bitunix-futures-adapter.ts`: public Bitunix Futures snapshots and historical candles for validated USDT and USDC perpetual contracts.
- `features/market/infrastructure/twelve-data-adapter.ts`: credentialed Twelve Data REST adapter for exchange-qualified equities, ETFs and commodity pairs; global symbol discovery includes additional catalogue-only asset classes.
- `features/market/infrastructure/alpha-vantage-adapter.ts`: personal-use EOD equities, ETFs and Forex.
- `features/market/infrastructure/capital-com-adapter.ts`: authenticated broker-specific CFD snapshots and historical candles.
- `features/market/infrastructure/oanda-v20-cfd-adapter.ts`: account-scoped OANDA v20 CFD snapshots and bid/ask midpoint candles.
- `features/market/infrastructure/market-stream.ts`: shared upstream subscription lifecycle and same-origin SSE fan-out for crypto and broker feeds.
- `features/market/infrastructure/exchange-market-stream.ts`: public Binance, Bybit, OKX, BingX and Bitunix Futures WebSocket quote adapters, venue-specific heartbeats, GZIP decoding and reconnect backoff.
- `app/api/market/symbols/route.ts`: cached symbol directories for Binance Spot/USDⓈ-M, Bybit Spot/Linear, OKX Spot/Swap, BingX Spot/Swap and credentialed Twelve Data global symbol search, Capital.com and OANDA v20 symbol search.
- `features/providers/data/trading-services.catalog.json`: public discovery metadata, separate from the active adapter registry.

The API accepts `provider` as a query parameter. An unknown provider is rejected; selecting a catalogue entry does not automatically connect an API. Binance, Bybit, OKX, BingX and Bitunix Futures adapters use public REST endpoints and do not require API credentials. Twelve Data uses a server-only API key. Atlas maps its BTCUSD/ETHUSD/SOLUSD aliases to exchange-native USDT pairs and displays USDT as the quote asset. Search Symbol discovers instruments from public exchange and authenticated broker directories. A discovered instrument is selectable only when the selected provider has an active chart adapter for that exact product and provider-native symbol; source freshness is labeled LIVE, DELAYED, EOD or PERIODIC. Other directory results remain visible but disabled until a compatible adapter is implemented. Search discovers Binance Spot/USDⓈ-M, Bybit Spot/Linear, OKX Spot/Swap, BingX Spot/Swap and Bitunix Spot/Futures; chart feeds are connected for discovered USDT pairs and validated USDC pairs supported by each exchange/product adapter, plus Binance Spot FDUSD and OKX Spot EUR/BTC; Bybit Spot EUR/BTC and other unvalidated quote families remain catalogue-only; Bybit USDC-settled linear contracts retain their native `BASEPERP` symbols, Bitunix Futures supports validated USDT/USDC quote families, while USD inverse contracts remain catalogue-only, and Bitunix Spot remains catalogue-only until its authenticated WebSocket requirement can be handled without exposing account credentials; OKX perpetual swaps remain USDT-only until an active USDC-settled linear contract is available. BTC, ETH and SOL retain canonical Atlas aliases; other instruments preserve their provider-native symbol identity. When credentials are configured, it also discovers equities/ETFs/commodities through Twelve Data and equities/ETFs through Alpha Vantage, plus indices, funds, fixed income and other Twelve Data catalogue entries that remain disabled until vendor availability and a compatible adapter are confirmed, and broker-specific CFD markets through Capital.com and OANDA v20 when its account supports the v20 API. Provider-native ticker and exchange identity are retained in the selected instrument. Capital.com CFD market data requires server-side API credentials; order execution is not exposed. OANDA v20 is supported only for eligible v20 accounts; its streaming endpoint is capped at four price updates per second per instrument and has an aggregate active-stream limit per source IP. Capital.com supports WebSocket quote streaming (up to 40 instruments per connection) and requires a session ping to keep the stream alive. Google Finance and Yahoo Finance are available as external reference links for equities/ETFs, not chart feeds: Google Sheets does not expose historical GOOGLEFINANCE data through its API, and Yahoo has no public Finance market-data API in its current developer catalogue. Atlas does not scrape either site or relabel another vendor as their feed.

## Architecture

- `src/app`: App Router pages, layout and HTTP handlers.
- `src/features/market/domain`: market models, contracts and business rules.
- `src/features/market/infrastructure`: provider adapters and registry.
- `src/features/market/hooks`: SWR hooks.
- `src/features/market/components`: chart and workstation UI.
- `src/features/providers`: provider discovery catalogue and comparison UX.
- `src/features/watchlist`: watchlist feature.
- `src/store`: small cross-feature Zustand state.
- `src/shared`: shared utilities.

Domain modules must not import UI or transport layers. External responses are treated as `unknown` and validated at boundaries. TypeScript strict mode is enabled and explicit `any` is prohibited by ESLint.

## Quality checks

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm test:coverage
pnpm build
pnpm peers check
pnpm check
```

Current tests cover domain validation and candle invariants, public provider payload normalization and failure handling, provider registry behaviour, USDT/USDC plus Binance FDUSD and OKX EUR/BTC adapter coverage and quote-currency identity, Binance/Bybit/OKX/BingX WebSocket quote parsing and lifecycle, GZIP decompression, reconnect backoff, multi-exchange SSE validation, realtime candle updates, API boundaries, Twelve Data and Alpha Vantage equity/ETF/Forex payload normalization, provider entitlements, EOD timeframe limits, public symbol directory aggregation and pagination, provider catalogue filtering/pagination/comparison, symbol search interactions and automated WCAG 2.1 A/AA checks for the watchlist.

## Market data notice

For connected crypto exchanges, Atlas requests the selected instrument using its exchange-native USDT or validated USDC symbol, plus Binance FDUSD and OKX EUR/BTC Spot symbols where enabled. BTC, ETH and SOL retain canonical Atlas aliases; other discovered USDT and supported USDC pairs are chartable without per-asset mappings. Crypto charts open concurrent public WebSocket quote subscriptions to every compatible venue for the selected instrument; the selected venue drives the chart and all available venue quotes are shown in symbol details. Capital.com and OANDA v20 CFDs use live broker streams for the selected chart and watchlist row. Other watchlist rows remain explicitly labelled Atlas Demo until a separate multi-symbol subscription task is implemented. Public symbol discovery does not imply a live chart feed: only providers with a compatible adapter are marked LIVE and selectable. The Twelve Data adapter polls its quote and time-series endpoints once per minute for the selected equity/ETF/commodity instrument. Commodity pairs are spot references, not futures contracts; Twelve Data index entries remain catalogue-only while its public index product is marked coming soon. Alpha Vantage returns daily or weekly candles only for equities, ETFs and Forex, is cached for six hours, and is refreshed at most every six hours in the browser. FX bars are labeled PERIODIC (not tick-level LIVE or equity/ETF EOD), do not contain traded volume, and Atlas reports zero rather than fabricating it. Its free API is limited to 25 requests/day. Neither adapter provides a multi-symbol stream. The Atlas Demo adapter remains available for deterministic simulated crypto, equities and FX data. Vendor terms, data display permissions and redistribution rights must be reviewed before production or commercial use. Neither feed is intended for trading, investment decisions or backtesting without additional validation and appropriate licensing.

## Repository workflow

Atlas is maintained by one developer and uses one focused pull request per task. Do not push task work directly to `main`, stack multiple PRs for the same task, or mix unrelated work.

- Read [CONTRIBUTING.md](CONTRIBUTING.md) for branch naming, Conventional Commits, local checks and the single-PR process.
- Read [the development workflow](docs/development/workflow.md) for the recommended `git` and `gh` commands.
- Read [the architecture overview](docs/architecture/overview.md), [ADR 0001](docs/decisions/0001-market-data-adapters.md), [ADR 0002](docs/decisions/0002-binance-spot-market-data.md) and [ADR 0003](docs/decisions/0003-dynamic-symbol-discovery.md) and [ADR 0010](docs/decisions/0010-broker-live-market-streaming.md) and [ADR 0012](docs/decisions/0012-multi-exchange-realtime-market-streams.md), [ADR 0013](docs/decisions/0013-usdc-crypto-market-coverage.md) and [ADR 0014](docs/decisions/0014-bitunix-market-data-integration.md) and [ADR 0015](docs/decisions/0015-additional-spot-quote-currencies.md) and [ADR 0016](docs/decisions/0016-chart-symbol-settings.md) and [ADR 0017](docs/decisions/0017-chart-scales-context-menu.md) and [ADR 0018](docs/decisions/0018-chart-status-line.md) and [ADR 0019](docs/decisions/0019-trading-alerts-events-readiness.md) before changing provider or chart boundaries.
- Pull requests use the repository template and run the GitHub Actions quality workflow.

Use the GitHub CLI (`gh`) for repository and pull-request operations. Keep API tokens and vendor credentials out of commits, issue bodies, PR descriptions and browser bundles.
