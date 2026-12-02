"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, ArrowUpRight, Database, ExternalLink, Search, ShieldCheck, SlidersHorizontal, Wifi } from "lucide-react";
import Link from "next/link";
import { PROVIDER_CATALOG, PROVIDER_CATEGORIES, PROVIDER_CATALOG_SOURCE, MARKET_DATA_PROVIDER_COUNT, CRYPTO_EXCHANGE_COUNT } from "../domain/provider-catalog";
import type { ProviderCatalogCategory, ProviderCatalogEntry } from "../domain/provider-catalog.types";

type CategoryFilter = "all" | ProviderCatalogCategory;

function ProviderCard({
  provider,
  selected,
  onToggleCompare,
}: {
  provider: ProviderCatalogEntry;
  selected: boolean;
  onToggleCompare: () => void;
}) {
  const hasApi = provider.capabilities.includes("api");
  const hasStreaming = provider.capabilities.includes("streaming") || provider.capabilities.includes("websocket");

  return (
    <article className="provider-card">
      <div className="provider-card-topline">
        <span className="provider-category">{provider.categoryLabel}</span>
        <span className="provider-directory-status"><span /> Directory entry</span>
      </div>
      <h3>{provider.name}</h3>
      <p className="provider-description">{provider.description}</p>
      <div className="provider-scope">{provider.scope}</div>
      <div className="provider-capabilities">
        {hasApi ? <span><Database size={12} /> API</span> : null}
        {hasStreaming ? <span><Wifi size={12} /> Streaming</span> : null}
        {provider.capabilities.includes("historical") ? <span>Historical</span> : null}
        {provider.capabilities.includes("fundamentals") ? <span>Fundamentals</span> : null}
        {provider.capabilities.includes("derivatives") ? <span>Derivatives</span> : null}
      </div>
      <div className="provider-card-divider" />
      <div className="provider-pricing-label">PRICING NOTES</div>
      <p className="provider-pricing">{provider.pricingSummary}</p>
      <div className="provider-card-actions">
        {provider.documentationUrl ? (
          <a href={provider.documentationUrl} target="_blank" rel="noreferrer">
            API docs <ExternalLink size={12} />
          </a>
        ) : (
          <a href={provider.websiteUrl} target="_blank" rel="noreferrer">
            Website <ExternalLink size={12} />
          </a>
        )}
        <button
          className={selected ? "provider-compare-button selected" : "provider-compare-button"}
          type="button"
          aria-pressed={selected}
          onClick={onToggleCompare}
        >
          {selected ? "Added" : "Compare"}
        </button>
        <a className="provider-website-link" href={provider.websiteUrl} target="_blank" rel="noreferrer" aria-label={`Visit ${provider.name} website`}>
          Visit provider <ArrowUpRight size={13} />
        </a>
      </div>
    </article>
  );
}

export function ProviderDirectory() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("all");
  const [sort, setSort] = useState<"name" | "recent">("name");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [page, setPage] = useState(0);
  const pageSize = 30;

  const filteredProviders = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();

    return PROVIDER_CATALOG
      .filter((provider) => category === "all" || provider.category === category)
      .filter((provider) => {
        if (!normalizedQuery) return true;
        const searchable = [
          provider.name,
          provider.description,
          provider.scope,
          provider.categoryLabel,
          provider.pricingSummary,
        ].join(" ").toLocaleLowerCase();

        return searchable.includes(normalizedQuery);
      })
      .sort((first, second) => sort === "name"
        ? first.name.localeCompare(second.name)
        : (second.lastVerified ?? "").localeCompare(first.lastVerified ?? ""));
  }, [category, query, sort]);

  const pageCount = Math.max(1, Math.ceil(filteredProviders.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const visibleProviders = filteredProviders.slice(
    currentPage * pageSize,
    (currentPage + 1) * pageSize,
  );
  const comparisonProviders = selectedIds
    .map((id) => PROVIDER_CATALOG.find((provider) => provider.id === id))
    .filter((provider): provider is ProviderCatalogEntry => provider !== undefined);

  function toggleCompare(providerId: string) {
    setSelectedIds((current) => {
      if (current.includes(providerId)) {
        return current.filter((id) => id !== providerId);
      }
      if (current.length >= 4) return current;
      return [...current, providerId];
    });
  }

  return (
    <main className="provider-directory-page">
      <header className="provider-page-header">
        <div className="provider-page-brand">
          <Link href="/" className="provider-back-link"><ArrowLeft size={16} /> Terminal</Link>
          <span className="provider-brand-mark">A</span>
          <span className="provider-brand-name">ATLAS <small>DATA ECOSYSTEM</small></span>
        </div>
        <div className="provider-page-header-meta"><span className="provider-online-dot" /> PROVIDER INTELLIGENCE</div>
      </header>

      <section className="provider-page-content">
        <div className="provider-page-intro">
          <div>
            <p className="provider-kicker">DISCOVERY & INTEGRATIONS</p>
            <h1>Market data ecosystem</h1>
            <p className="provider-page-subtitle">
              Explore data vendors, exchanges, brokers, research platforms and specialist services.
              Compare coverage before enabling an integration.
            </p>
          </div>
          <div className="provider-source-license"><ShieldCheck size={16} /> Open directory · CC0 metadata</div>
        </div>

        <div className="provider-overview-stats">
          <div><strong>{PROVIDER_CATALOG.length}</strong><span>ecosystem entries</span></div>
          <div><strong>{MARKET_DATA_PROVIDER_COUNT}</strong><span>market-data providers</span></div>
          <div><strong>{CRYPTO_EXCHANGE_COUNT}</strong><span>crypto exchanges</span></div>
          <div><strong>01</strong><span>demo adapter online</span></div>
        </div>

        <section className="provider-directory-panel" aria-labelledby="provider-directory-heading">
          <div className="provider-directory-heading">
            <div>
              <p className="provider-kicker">PROVIDER CATALOG</p>
              <h2 id="provider-directory-heading">Explore the ecosystem</h2>
              <p>Filter by specialty and inspect each provider&apos;s official documentation and terms.</p>
            </div>
            <span className="provider-result-count">{filteredProviders.length} / {PROVIDER_CATALOG.length} entries</span>
          </div>

          <div className="provider-filter-bar">
            <label className="provider-search">
              <Search size={15} aria-hidden="true" />
              <span className="sr-only">Search providers</span>
              <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); }} placeholder="Search providers, markets, capabilities…" />
              {query ? <button type="button" onClick={() => { setQuery(""); setPage(0); }} aria-label="Clear search">×</button> : null}
            </label>
            <label className="provider-sort">
              <SlidersHorizontal size={14} />
              <span className="sr-only">Sort providers</span>
              <select value={sort} onChange={(event) => { setSort(event.target.value === "recent" ? "recent" : "name"); setPage(0); }}>
                <option value="name">Alphabetical</option>
                <option value="recent">Recently verified</option>
              </select>
            </label>
          </div>

          <div className="provider-category-filters" aria-label="Filter by provider category">
            <button type="button" className={category === "all" ? "provider-filter-chip active" : "provider-filter-chip"} onClick={() => { setCategory("all"); setPage(0); }}>All categories</button>
            {PROVIDER_CATEGORIES.map((item) => (
              <button
                type="button"
                className={category === item.id ? "provider-filter-chip active" : "provider-filter-chip"}
                onClick={() => { setCategory(item.id); setPage(0); }}
                key={item.id}
              >
                {item.label}
              </button>
            ))}
          </div>

          {filteredProviders.length > 0 ? (
            <div className="provider-cards-grid">
              {visibleProviders.map((provider) => (
                <ProviderCard
                  provider={provider}
                  key={provider.id}
                  selected={selectedIds.includes(provider.id)}
                  onToggleCompare={() => toggleCompare(provider.id)}
                />
              ))}
            </div>
          ) : (
            <div className="provider-empty-state">
              <Search size={22} />
              <strong>No providers found</strong>
              <span>Try a different search term or clear the selected category.</span>
              <button type="button" onClick={() => { setQuery(""); setCategory("all"); setPage(0); }}>Clear filters</button>
            </div>
          )}
          {filteredProviders.length > 0 ? (
            <div className="provider-pagination">
              <span>Showing {currentPage * pageSize + 1}–{Math.min((currentPage + 1) * pageSize, filteredProviders.length)} of {filteredProviders.length}</span>
              <div>
                <button type="button" disabled={currentPage === 0} onClick={() => setPage((value) => Math.max(0, value - 1))}>Previous</button>
                <strong>Page {currentPage + 1} / {pageCount}</strong>
                <button type="button" disabled={currentPage >= pageCount - 1} onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))}>Next</button>
              </div>
            </div>
          ) : null}
        </section>

        {comparisonProviders.length > 0 ? (
          <section className="provider-comparison-panel" aria-label="Selected providers for comparison">
            <div className="provider-comparison-header">
              <div>
                <strong>Comparison shortlist · {comparisonProviders.length}/4</strong>
                <span>Compare coverage, delivery capabilities, commercial terms and verification data.</span>
              </div>
              <button type="button" onClick={() => setSelectedIds([])}>Clear shortlist</button>
            </div>
            <div className="provider-comparison-table-wrap">
              <table className="provider-comparison-table" aria-label="Provider comparison">
                <thead>
                  <tr>
                    <th scope="col">Criteria</th>
                    {comparisonProviders.map((provider) => (
                      <th scope="col" key={provider.id}>{provider.name}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">Category</th>
                    {comparisonProviders.map((provider) => <td key={provider.id}>{provider.categoryLabel}</td>)}
                  </tr>
                  <tr>
                    <th scope="row">Market coverage</th>
                    {comparisonProviders.map((provider) => <td key={provider.id}>{provider.scope || "Not specified"}</td>)}
                  </tr>
                  <tr>
                    <th scope="row">Capabilities</th>
                    {comparisonProviders.map((provider) => <td key={provider.id}>{provider.capabilities.length ? provider.capabilities.join(", ") : "Not specified"}</td>)}
                  </tr>
                  <tr>
                    <th scope="row">Pricing notes</th>
                    {comparisonProviders.map((provider) => <td key={provider.id}>{provider.pricingSummary}</td>)}
                  </tr>
                  <tr>
                    <th scope="row">Last verified</th>
                    {comparisonProviders.map((provider) => <td key={provider.id}>{provider.lastVerified ?? "Not provided"}</td>)}
                  </tr>
                  <tr>
                    <th scope="row">Official resources</th>
                    {comparisonProviders.map((provider) => (
                      <td key={provider.id}>
                        <a href={provider.documentationUrl ?? provider.websiteUrl} target="_blank" rel="noreferrer">
                          {provider.documentationUrl ? "API documentation" : "Website"} <ArrowUpRight size={11} />
                        </a>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        ) : null}

        <aside className="provider-integration-note">
          <ShieldCheck size={17} />
          <div>
            <strong>Catalog inclusion does not mean an active data connection.</strong>
            <p>
              This directory contains discovery metadata. Only registered server-side adapters can deliver
              quotes or candles to the chart. Each provider&apos;s exchange entitlements, latency, pricing and
              redistribution rights must be checked separately.
            </p>
          </div>
        </aside>

        <footer className="provider-source-footer">
          <span>CATALOG SOURCE: <a href={PROVIDER_CATALOG_SOURCE.url} target="_blank" rel="noreferrer">{PROVIDER_CATALOG_SOURCE.name}</a></span>
          <span>{PROVIDER_CATALOG_SOURCE.license} · Snapshot {PROVIDER_CATALOG_SOURCE.snapshotDate} · Commit {PROVIDER_CATALOG_SOURCE.commit}</span>
        </footer>
      </section>
    </main>
  );
}
