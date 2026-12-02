# ADR 0005: Alpha Vantage as a personal-use EOD equity/ETF source

- Status: Accepted
- Date: 2026-12-02

## Context

Atlas needs a second equity/ETF source for provider diversity. Alpha Vantage offers a symbol-search endpoint covering global stocks and ETFs, plus daily and weekly OHLCV time-series endpoints. Its standard free API allowance is 25 requests per day. Standard US realtime and 15-minute delayed data are premium-only and exchange-regulated.

## Decision

- Add Alpha Vantage as an optional server-side provider for equities and ETFs.
- Query its symbol search only when the user explicitly enters the \`ALPHA-VANTAGE:\` prefix. This avoids spending the daily request allowance on ordinary searches.
- Use \`TIME_SERIES_DAILY\` for 1D and \`TIME_SERIES_WEEKLY\` for 1W. Disable unsupported intraday intervals in the chart and reject them at the API boundary.
- Use the latest EOD close and previous available close to derive the displayed change percentage; do not label these quotes as realtime.
- Cache symbol search for 24 hours and chart series for six hours; poll the selected instrument no more frequently than every six hours.
- Keep the API key server-side. Alpha Vantage requires it in the upstream query string; it is never passed to browser code or Atlas API responses.
- Require \`ALPHA_VANTAGE_USAGE=personal\` as an explicit opt-in only after confirming the use is personal and non-commercial.
- Mark a connected Alpha Vantage result as \`EOD\`, not \`LIVE\`.

## Licensing and operational constraints

- Alpha Vantage's Terms of Service grant a personal, non-commercial license unless otherwise agreed in writing. Commercial use, or providing data to other people/entities directly or indirectly, requires a separate written agreement.
- The standard free API tier is limited to 25 requests per day. The provider advertises unlimited requests for verified open-source or educational projects, but Atlas does not assume eligibility or depend on that allowance.
- Standard US realtime and 15-minute delayed market data are premium-only and subject to exchange licensing. This adapter does not request those feeds.
- No customer-facing redistribution is enabled or implied.
- The operator must set \`ALPHA_VANTAGE_API_KEY\` and \`ALPHA_VANTAGE_USAGE=personal\` only for an eligible personal, non-commercial use case.

## Consequences

- Search results can expose Alpha Vantage equity and ETF listings, with their market region retained.
- Charts receive EOD daily or weekly candles only; intraday chart controls are disabled and API requests are rejected.
- The 25-request daily allowance is protected by explicit provider-prefix search and server-side caching.
- The adapter is unit-tested without a real key. A live smoke test requires an operator-supplied key and a permitted personal-use context.
