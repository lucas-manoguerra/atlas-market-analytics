# ADR 0003: Dynamic public symbol discovery

- Status: Accepted
- Date: 2026-12-02
- Decision owners: Atlas maintainer

## Context

A static list of a few canonical Atlas aliases is insufficient for an exchange-aware symbol search. Search must preserve the venue-native instrument identifier because identical base/quote assets can have different listings and product types across exchanges.

Discovery and market-data execution are separate capabilities. A public instrument catalogue can expose thousands of symbols even when Atlas has only implemented quote and candle adapters for a smaller subset. The UI must not imply that catalogue visibility guarantees a live chart feed.

## Decision

Add a server-side symbol directory endpoint at `GET /api/market/symbols?q=<query>&offset=<offset>`.

The first directory sources are:

- Binance Spot: public all-symbol price ticker endpoint; quote asset is resolved using a maintained quote-currency suffix list.
- Binance USDⓈ-M: exchange information endpoint; only `TRADING` `PERPETUAL` contracts are included.
- Bybit Spot: V5 `/market/instruments-info?category=spot`.
- Bybit Linear: V5 `/market/instruments-info?category=linear`, paginated using `nextPageCursor`.
- OKX Spot and Swap: public `/api/v5/public/instruments`, filtered to `state=live`.
- BingX Spot: public `/openApi/spot/v1/common/symbols`, filtered to active pairs.
- BingX Swap: public `/openApi/swap/v2/quote/contracts`, filtered to active contracts.

Provider directories are fetched server-side and cached for one hour. Search results are filtered on the server, capped at 100 per page, and expose a next offset for further results. Partial provider failures do not suppress results from healthy providers.

The query is normalized to uppercase. An optional exchange prefix (`EXCHANGE:SYMBOL`) limits the search to that venue. The exchange-native symbol is preserved separately from the Atlas display alias.

Each result exposes `feedAvailable`. All discovered USDT pairs on Binance Spot, Binance USDⓈ-M, Bybit Spot/Linear, OKX Spot/Swap and BingX Spot/Swap are selectable as live chart instruments. BTC/ETH/SOL retain canonical Atlas aliases; other pairs preserve provider-native symbols and exchange identity. Other asset classes remain catalogue-only until a compatible adapter and product-specific chart model are implemented.

## Consequences

- Search is no longer limited to the checked-in demo market catalogue.
- Same-asset instruments from different exchanges remain distinct results.
- Provider-native suffixes and instrument IDs are preserved for display and future adapter routing.
- Directory data is refreshed on a one-hour cache window rather than on every keystroke.
- A result may be discoverable without being chartable; the UI communicates this distinction.
- Binance Spot symbol metadata is inferred from its public ticker-symbol list using known quote-currency suffixes. Unsupported quote suffixes are omitted rather than guessed.
- The directory endpoint is not an order-entry surface and does not access private accounts.

## References

- Binance Spot API: https://developers.binance.com/docs/binance-spot-api-docs/rest-api/market-data-endpoints
- Binance USDⓈ-M API: https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Exchange-Information
- Bybit V5 Instruments Info: https://bybit-exchange.github.io/docs/v5/market/instrument
- OKX Public Instruments: https://www.okx.com/docs-v5/en/#public-data-rest-api-get-instruments
- BingX Swap Contract Info: https://github.com/BingX-API/api-ai-skills/blob/main/skills/swap-market/api-reference.md
