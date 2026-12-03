# ADR 0016: Chart symbol presentation settings

## Status

Accepted

## Context

Chart preferences already have a versioned domain model, browser persistence, a draft/apply/cancel lifecycle and a canvas settings dialog. The Symbol category must affect presentation without mutating provider payloads or implying data transformations that Atlas cannot perform.

## Decision

- Apply bullish/bearish candle body, border and wick colors independently through Lightweight Charts' per-point `color`, `borderColor` and `wickColor` fields. Global series colors remain the fallback when customization is disabled.
- When "Color bars based on previous close" is enabled, determine the candle direction from its close versus the preceding candle close; for the first available candle, fall back to its open. Use the same rule for historical and live updates.
- Keep OHLC values and volume data unchanged. Styling is a chart projection only.
- Apply numeric price precision through the chart's public localization price formatter and the workspace OHLC display. `auto` removes the custom formatter and retains the existing chart behavior.
- Apply the selected IANA timezone through Lightweight Charts' public `localization.timeFormatter` and `timeScale.tickMarkFormatter` callbacks. Show the active timezone in the chart status area.
- Preserve the visible logical range when candle style changes trigger a data refresh; do not recreate the chart or force-fit the viewport.
- Keep settlement-as-daily-close and contract-change adjustment controls disabled with an explanation until provider contracts expose validated settlement and continuous-contract metadata. Never transform OHLC by assumption.

## Consequences

- Symbol appearance, precision and time display are configurable and persist through the existing versioned settings model.
- Timezone and precision affect presentation only; source timestamps and OHLC values remain unchanged.
- Data adjustments remain unavailable rather than appearing to work without the required source data.
- Instrument/provider-specific timezone and precision metadata can be incorporated later without changing the user preference model.

## Validation

- Unit tests cover independent color mapping, previous-close direction, live-candle prior-close lookup and OHLC immutability.
- Component tests cover chart formatter application, candle style updates, viewport preservation and the Symbol settings controls.
- Existing defaults, normalization, migration, persistence and draft lifecycle tests remain unchanged.
