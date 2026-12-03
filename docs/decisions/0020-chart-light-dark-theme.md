# ADR 0020: Chart workspace light and dark themes

- Status: Accepted
- Date: 2026-12-03

## Context

The chart workspace and its configuration surfaces used a dark-only palette. The chart settings requirement explicitly calls for compatibility with light and dark themes. A theme change must not alter market data, chart settings, or user-selected chart colors.

## Decision

- Provide an explicit light/dark switch in the chart workspace toolbar.
- Persist the selection in browser local storage under `atlas.theme`.
- Use `useSyncExternalStore` to read the browser preference without introducing a server/client hydration mismatch; server rendering defaults to dark.
- Expose the active theme through the root `data-theme` attribute and CSS color scheme.
- Define light palette overrides for the workspace, chart chrome, watchlist, bottom panel, settings dialog, and price-scale context menu.
- Pass the active theme to Lightweight Charts. Theme defaults apply only when the corresponding chart canvas colors still equal the application defaults; explicit user-configured colors remain authoritative.

## Consequences

- Theme preference is local to the browser and does not sync between devices or accounts.
- The dark theme remains the default for new browser profiles.
- Theme switching recreates the chart instance so canvas and crosshair palette values are initialized consistently; market data and chart preferences are reapplied by the existing effects.
- Custom chart background, grid, separator, and scale-text colors are preserved instead of being overwritten by the theme.
