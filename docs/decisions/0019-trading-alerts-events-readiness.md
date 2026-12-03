# ADR 0019: Trading, Alerts and Events settings readiness

## Status

Accepted

## Context

Issue #5 requires all seven settings categories to exist, but explicitly prohibits controls that appear to save preferences for product capabilities Atlas has not implemented. The repository contains market-data adapters and a workspace scaffold; provider-directory descriptions are not evidence that Atlas has those downstream features.

## Inventory

- **Trading:** Atlas chart integrations are read-only market-data interfaces. There is no order-entry API, order lifecycle, positions/account state, paper-trading engine or broker execution workflow. The bottom-panel Trading Panel, Strategy Tester, Stock Screener and Pine Editor are UI scaffolds with no backing data/interaction model.
- **Alerts:** The Alert toolbar action only shows an informational notice that the alert builder belongs to a future module. There is no alert-rule model, trigger evaluator, persistence lifecycle or notification delivery. The Notifications icon is presentational only.
- **Events:** The chart has no connected earnings, dividend, corporate-action or economic-calendar feed, event marker primitive or event-overlay settings. Provider catalogue descriptions of third-party event APIs do not count as a connected Atlas chart capability.

## Decision

- Keep Trading, Alerts and Events as separate empty typed extension points (`TradingSettings`, `AlertsSettings`, `EventsSettings`) in the versioned chart settings model.
- Keep all three categories in the dialog navigation, but show a category-specific “Not implemented” inventory notice instead of controls.
- Explain the actual existing scaffold or absence of feed/engine for each category. Do not persist invented preferences.
- Only introduce controls in a future increment when the relevant Atlas product feature and its state lifecycle are implemented and testable.

## Consequences

- The seven-category dialog is structurally complete without implying that order execution, alerting or event feeds exist.
- Future Trading/Alerts/Events implementations can add independent settings types without coupling them to Symbol, Status Line, Scales or Canvas preferences.

## Validation

- Dialog tests verify the category-specific capability notice and assert that no checkbox or select control is exposed for the three deferred categories.
- TypeScript validates that each category has its own empty extension type.
