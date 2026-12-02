# ADR 0006: Alpha Vantage daily/weekly Forex

- Status: Accepted
- Date: 2026-12-02

## Context
Atlas already uses Alpha Vantage for personal-use EOD equities and ETFs. Alpha Vantage documents `FX_DAILY` and `FX_WEEKLY`, which accept three-letter `from_symbol` and `to_symbol` currency codes and return OHLC without traded volume.

## Decision
- Extend the existing server-side Alpha Vantage adapter to Forex pairs represented as six uppercase ISO-style currency letters (for example `EURUSD`).
- Query FX endpoints only after an explicit `ALPHA-VANTAGE:` provider prefix; a six-letter pair is split into its base and quote currencies.
- Support daily and weekly candles only. No intraday FX feed is enabled.
- Normalize absent FX volume to zero; do not fabricate volume, bid/ask, or a tick quote.
- Mark the feed as PERIODIC in Atlas, distinct from both tick-level LIVE and equity/ETF EOD. The upstream documentation describes the current daily/weekly bar as updated during its period.
- Reuse the existing server-side API key and explicit personal/non-commercial usage gate. No redistribution or commercial display is enabled.

## Consequences
- `ALPHA-VANTAGE:EURUSD` and other six-letter currency pairs can be discovered without spending a `SYMBOL_SEARCH` request.
- FX chart data is daily/weekly OHLC only and shares the existing six-hour server cache.
- A live test requires an operator-supplied key and an eligible personal, non-commercial usage context.
