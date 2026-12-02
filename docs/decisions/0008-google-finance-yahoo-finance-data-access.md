# ADR 0008: Google Finance and Yahoo Finance data access

- Status: Accepted
- Date: 2026-12-02

## Context

Google Finance and Yahoo Finance are important market-information destinations requested for Atlas provider coverage. Their public websites are not, by themselves, a grant of API access or market-data redistribution rights.

Google documents the `GOOGLEFINANCE` spreadsheet function for supported quote and historical attributes. The documented real-time quote can be delayed by up to 20 minutes; historical intervals are daily or weekly. This is a Google Sheets function, not a documented public market-data REST API for Atlas.

Yahoo's terms restrict automated collection from its services without prior express permission and restrict creating competing or substitute data feeds from Yahoo content. Third-party libraries that reverse-engineer website endpoints do not establish an authorized integration or redistribution entitlement.

## Decision

- Keep Google Finance and Yahoo Finance on the provider roadmap, but do not implement website scraping, undocumented endpoints or reverse-engineered clients.
- Do not label a third-party aggregator as an official Google Finance or Yahoo Finance feed. If an aggregator is used later, display the actual licensed data vendor as the source.
- Revisit each provider only when a documented API, written authorization or licensed market-data agreement establishes permitted access, display, caching and redistribution for Atlas's use case.
- Until then, use providers with documented API contracts and explicit display entitlements for live or historical chart feeds.

## Consequences

- Google Finance and Yahoo Finance may be discoverable as reference destinations in the provider directory, but are not selectable chart feeds.
- No data sourced by scraping either website is stored, cached or exposed by Atlas.

## References

- [Google Sheets GOOGLEFINANCE function](https://support.google.com/docs/answer/3093281)
- [Yahoo Terms of Service](https://legal.yahoo.com/us/en/yahoo/terms/otos/index.html)
- [Yahoo Developer API Terms of Use](https://legal.yahoo.com/us/en/yahoo/terms/product-atos/apiforydn/index.html)
