# ADR 0008: Google Finance and Yahoo Finance data access

- Status: Accepted
- Date: 2026-12-02

## Context

Google Finance and Yahoo Finance are important market-information destinations requested for Atlas provider coverage. Their public websites are not, by themselves, a grant of API access or market-data redistribution rights.

Google documents the `GOOGLEFINANCE` spreadsheet function for supported quote and historical attributes. The documented real-time quote can be delayed by up to 20 minutes; historical intervals are daily or weekly. This is a Google Sheets function, not a documented public market-data REST API for Atlas.

Yahoo's current public Developer API catalogue lists Fantasy Sports and Sign In with Yahoo, but no Finance market-data API. Yahoo's terms restrict automated collection without prior express permission, prohibit building competing or substitute data feeds from its content, and restrict commercial reuse unless expressly permitted. Third-party libraries that reverse-engineer website endpoints do not establish an authorized integration or redistribution entitlement.

A current review of Google Sheets documentation confirms additional constraints: GOOGLEFINANCE quotes may be delayed by up to 20 minutes, historical intervals are daily or weekly, historical values cannot be retrieved through the Sheets API or Apps Script, and the data is not intended for financial-industry professional use. This rules out Sheets as a reliable server-side market-data bridge for Atlas.

Twelve Data is the closest already-integrated coverage alternative: its documented REST/WebSocket platform covers equities, FX, crypto, ETFs and funds across 250+ exchanges in 50+ countries. Its current terms grant internal-use rights by default; external display or redistribution requires the appropriate subscription/add-on or a separate written agreement, and some underlying exchange data may require additional agreements. Atlas must continue to label Twelve Data as the actual data source rather than rebranding it as Google Finance or Yahoo Finance.

## Decision

- Keep Google Finance and Yahoo Finance on the provider roadmap, but do not implement website scraping, undocumented endpoints or reverse-engineered clients.
- Do not label a third-party aggregator as an official Google Finance or Yahoo Finance feed. If an aggregator is used later, display the actual licensed data vendor as the source.
- Revisit each provider only when a documented API, written authorization or licensed market-data agreement establishes permitted access, display, caching and redistribution for Atlas's use case.
- Until then, use providers with documented API contracts and explicit display entitlements for live or historical chart feeds.

## Consequences

- Google Finance and Yahoo Finance are exposed as external reference links for equity/ETF instruments, but are not selectable chart feeds. These links do not imply API access or data licensing.
- No data sourced by scraping either website is stored, cached or exposed by Atlas.

## References

- [Google Sheets GOOGLEFINANCE function](https://support.google.com/docs/answer/3093281)
- [Yahoo Terms of Service](https://legal.yahoo.com/us/en/yahoo/terms/otos/index.html)
- [Yahoo Developer API catalogue](https://developer.yahoo.com/api/)
- [Yahoo Developer API Terms of Use](https://legal.yahoo.com/us/en/yahoo/terms/product-atos/apiforydn/index.html)
- [Twelve Data API documentation](https://twelvedata.com/docs)
- [Twelve Data Terms of Use](https://twelvedata.com/terms)
