# ADR 0017: Price scale settings and context menu

## Status

Accepted

## Context

Atlas has a versioned chart settings model with applied preferences and a separate draft lifecycle. Price-scale options are stored in that model, but a centralized Scales category and the direct price-axis context menu were not yet connected to actual Lightweight Charts behavior.

## Decision

- Expose price-scale visibility, left/right position, normal/percentage/indexed-to-100/logarithmic mode, autoscale, inversion, current-price line and last-value label in the Scales settings category.
- Expose time-scale visibility and time labels, plus horizontal/vertical grid visibility. Grid color and line style remain in Canvas.
- Detect native context-menu gestures on the active visible price axis using the public `IPriceScaleApi.width()` API; ordinary right-clicks inside the plot area retain the browser/chart behavior.
- Support Shift+F10 and the Context Menu keyboard key when the chart is focused. The menu traps no custom keyboard model: native buttons, menu roles, focus, Escape and outside-click dismissal are used.
- Context-menu actions update applied chart settings immediately and persist through the same normalization/version guard as dialog Apply. “More settings…” opens the dialog directly on Scales.
- Reset restores normal mode, autoscale and non-inverted orientation. Moving the scale updates the existing series scale assignment through the chart adapter.
- Keep price/bar ratio lock and high/low labels disabled with explanations: the public Lightweight Charts API does not expose the former, and Atlas has not implemented the latter as a chart primitive. The “price chart only” action is disabled because Atlas has no independent multi-pane price/indicator scale model. No plus button is shown because Atlas does not render one.

## Consequences

- The supported price-axis actions are functional and survive reloads.
- Context-menu actions and dialog edits share one source of truth and do not store chart-library objects.
- Unsupported reference actions remain visibly unavailable rather than changing unrelated behavior.

## Validation

- Component tests cover scale-mode selection, label/grid submenus, unsupported actions, settings navigation and Escape handling.
- Chart tests cover mouse context-menu hit-testing on the active axis and keyboard invocation via Shift+F10.
- Hook tests cover direct applied updates and protection of preferences written by a newer schema version.
