# ADR 0001: Separate provider discovery from production adapters

- Status: Accepted
- Date: 2026-12-02

## Context

Atlas needs a broad view of the market-data ecosystem so the developer can discover and compare vendors. Public directories combine market-data APIs with exchanges, brokers, analytics products, research platforms and infrastructure. Their metadata does not prove that a vendor offers a usable API for a particular instrument or account.

Treating every catalogue entry as an active provider would create false availability claims and unsafe assumptions about authentication, rate limits, exchange entitlements and redistribution rights.

## Decision

Maintain two separate models:

1. A discovery catalogue containing third-party directory metadata.
2. A server-side registry containing only adapters implemented against Atlas's `MarketDataProvider` contract.

The API resolves only registered adapter IDs. An unknown provider is rejected. The catalogue is not used as an adapter registry and never receives credentials.

## Consequences

- A provider can be discoverable before it is integrated.
- Each live integration has an explicit adapter, credential configuration and test coverage.
- The application can compare vendor capabilities without pretending that all sources are interchangeable.
- Vendor terms, coverage, latency, pricing and market-data redistribution rights must be verified before enabling a commercial use case.
- The initial mock adapter remains clearly labelled as simulated data.

## Revisit when

The project adds provider onboarding, user-managed credentials, production streaming, broker execution or a commercial market-data licensing workflow.
