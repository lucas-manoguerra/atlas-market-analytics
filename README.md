# Atlas — Market Analytics

A modular trading workstation built with Next.js App Router, TypeScript, Tailwind CSS, HeroUI, Lightweight Charts, SWR, Zustand and Vitest.

## Getting started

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

## Trading workspace

The terminal uses a TradingView Supercharts-inspired composition: top symbol/timeframe/indicator toolbar, left drawing-tool rail, central chart, right watchlist/detail dock and bottom analysis tabs. Atlas retains its own identity and does not use TradingView's proprietary branding or charting assets.

Implemented chart interactions include symbol search (`/` or `Ctrl/Cmd+K`), timeframe selection, candlestick/line mode, volume and SMA 20 overlays, and visible-range presets. The Lightweight Charts library is used for rendering.

The current drawing toolbar and bottom analysis panels are UI scaffolds: selecting a drawing tool updates the active state, but the drawing primitives, Pine editor, strategy testing, broker execution and persistent workspace layouts are not implemented yet.

## Provider ecosystem

The directory snapshot is sourced from [Awesome Trading Services, Market Data APIs & Crypto Analytics](https://github.com/lentrade/trading-awesome), commit `a6bc8a6`, under CC0-1.0. The checked-in snapshot contains 207 ecosystem entries across data vendors, exchanges, brokers, research, analytics and infrastructure. It currently classifies 32 entries under market data and 8 under crypto exchanges.

**This is a discovery catalogue, not 207 production feeds.** Its entries are not all interchangeable market-data APIs. The UI supports search, category filtering, pagination (30 entries per page) and a comparison shortlist of up to four vendors. Source metadata is shown as supplied; current pricing, product availability, rate limits, market entitlements, latency and redistribution rights must be verified with each vendor before a commercial integration.

## Provider adapter architecture

- `features/market/domain/market-data-provider.ts`: internal provider contract and market data request/quote types.
- `features/market/infrastructure/provider-registry.ts`: server-side adapter registry.
- `features/market/infrastructure/mock-market-adapter.ts`: deterministic Atlas Demo data for crypto, equities and FX.
- `features/market/infrastructure/binance-spot-adapter.ts`: public Binance Spot REST data for BTC, ETH and SOL against USDT.
- `features/providers/data/trading-services.catalog.json`: public discovery metadata, separate from the active adapter registry.

The API accepts `provider` as a query parameter. An unknown provider is rejected; selecting a catalogue entry does not automatically connect an API. The Binance Spot adapter uses the official public market-data-only REST host and does not require API credentials. Atlas maps its BTCUSD/ETHUSD/SOLUSD aliases to Binance BTCUSDT/ETHUSDT/SOLUSDT pairs and displays USDT as the quote asset. It polls every 30 seconds, validates ticker and OHLCV payloads, applies request timeouts and surfaces 429/418 back-off information. WebSocket streams, equities, FX, order execution and account access are not part of this adapter.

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

Current tests cover domain validation and candle invariants, Binance payload normalization and failure handling, provider registry behaviour, API boundaries, provider catalogue filtering/pagination/comparison, symbol search interactions and automated WCAG 2.1 A/AA checks for the watchlist.

## Market data notice

When the selected instrument is BTC, ETH or SOL, Atlas requests its matching Binance Spot pair (BTCUSDT, ETHUSDT or SOLUSDT). Only the selected instrument is polled live in this iteration; other watchlist rows remain explicitly labelled Atlas Demo until a separate multi-symbol subscription task is implemented. Binance quotes are USDT, not USD. The Atlas Demo adapter remains available for deterministic simulated crypto, equities and FX data. Public endpoint access requires no API key, but vendor terms, data display permissions and redistribution rights must be reviewed before production or commercial use. Neither feed is intended for trading, investment decisions or backtesting without additional validation and appropriate licensing.

## Repository workflow

Atlas is maintained by one developer and uses one focused pull request per task. Do not push task work directly to `main`, stack multiple PRs for the same task, or mix unrelated work.

- Read [CONTRIBUTING.md](CONTRIBUTING.md) for branch naming, Conventional Commits, local checks and the single-PR process.
- Read [the development workflow](docs/development/workflow.md) for the recommended `git` and `gh` commands.
- Read [the architecture overview](docs/architecture/overview.md), [ADR 0001](docs/decisions/0001-market-data-adapters.md) and [ADR 0002](docs/decisions/0002-binance-spot-market-data.md) before changing provider boundaries.
- Pull requests use the repository template and run the GitHub Actions quality workflow.

Use the GitHub CLI (`gh`) for repository and pull-request operations. Keep API tokens and vendor credentials out of commits, issue bodies, PR descriptions and browser bundles.
