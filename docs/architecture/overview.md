# Architecture Overview

## Application boundaries

Atlas uses the Next.js App Router with feature-oriented modules. The intended dependency direction is:

```text
app (routes and HTTP handlers)
        |
        v
features (use cases and UI)
        |
        v
domain (contracts and rules)

infrastructure implements domain contracts
shared contains cross-feature primitives
store contains minimal cross-feature client state
```

Domain modules must not depend on React, Next.js, SWR, browser APIs or infrastructure implementations.

## Current application routes

| Route | Responsibility |
| --- | --- |
| `/` | Trading workspace and chart experience |
| `/providers` | Provider discovery and comparison |
| `/api/market` | Server-side market snapshot endpoint |

## Market data flow

1. The trading workspace stores the selected symbol and timeframe in Zustand.
2. The SWR hook requests `/api/market` with the active symbol/timeframe.
3. The route validates query parameters before resolving a provider.
4. The server-side provider registry returns a registered adapter by identifier.
5. The adapter returns the application market snapshot contract.
6. Lightweight Charts renders normalized candles in the browser.

The endpoint accepts a `provider` identifier. Unknown identifiers are rejected instead of being silently treated as connected vendors.

## Discovery catalogue vs. live integrations

These are separate bounded contexts:

- **Provider discovery** stores third-party directory metadata: name, category, official website, declared capabilities, pricing notes and documentation references.
- **Market data infrastructure** stores only adapters implemented and registered in Atlas.

A directory entry is not a working integration, an endorsement, a security review, an uptime guarantee or permission to redistribute market data. Vendor pricing, rate limits, exchange coverage, latency, licensing and entitlements must be checked against current official documentation.

## Provider adapter contract

`features/market/domain/market-data-provider.ts` defines the application-facing contract. A production adapter must own vendor-specific authentication, symbol mapping, request/response translation, validation, rate limits, retry policy, reconnect behaviour and provider error mapping.

Credentials belong in server-side environment variables or a dedicated secret manager. Never place credentials in client components, public environment variables or the discovery JSON.

## Chart lifecycle

The chart component creates one Lightweight Charts instance per mounted component, updates series data when SWR results change and removes chart resources and observers on unmount. Data refreshes must not recreate the chart instance.

## Testing strategy

- Domain: schema guards, candle invariants, formatting and registry rules.
- API: valid requests, invalid parameters and unregistered provider identifiers.
- UI: symbol search, watchlist interactions, provider filtering and shortlist.
- Accessibility: automated WCAG 2.1 A/AA checks for accessibility-sensitive surfaces.
- Delivery: lint, TypeScript, tests, production build and dependency peer checks run in CI.
