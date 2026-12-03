# ADR 0018: Configurable chart status line

## Status

Accepted

## Context

The versioned chart settings model already carried six status-line visibility preferences, but the chart header rendered OHLC and change values unconditionally and did not expose volume or active indicator values. The preferences must control presentation without removing primary navigation controls.

## Decision

- Expose six independent toggles in the Status Line category: symbol/instrument name, timeframe label, OHLC, price change percentage, 24-hour volume and active indicator values.
- Apply these toggles to the chart header/status line. Hiding the symbol field does not remove Search Symbol or the main toolbar symbol picker. Hiding the timeframe field does not remove the timeframe selector.
- Display 24-hour volume in the instrument's declared `volumeCurrency`; do not assume USD or convert units.
- Display SMA 20 only when the indicator is active and indicator values are enabled. Compute the value from the latest 20 candle closes, including the current live candle when present.
- Use the existing symbol precision setting for OHLC and indicator values. Keep quote price and all source market data unchanged.
- Retain the existing defaults (all six fields enabled) for backward-compatible preference normalization.

## Consequences

- Status-line preferences now have visible behavior and persist through the existing draft/apply/cancel lifecycle.
- Primary symbol search and timeframe navigation remain accessible regardless of status-line visibility.
- Indicator values are only shown for indicators actually active in the chart; no synthetic indicator data is introduced.

## Validation

- Dialog tests cover all six status-line controls.
- Workspace tests apply visibility preferences and verify OHLC, volume and SMA 20 fields update accordingly.
- Existing settings normalization and persistence tests continue to cover the defaulted status-line schema.
