# ADR 0011: Versioned chart preferences

- Status: Accepted
- Date: 2026-12-02

## Context

Chart presentation preferences must remain separate from market data, provider credentials and the global dashboard store. The settings panel will be delivered incrementally, and its preferences must survive reloads without serializing Lightweight Charts runtime objects.

## Decision

- Define a domain-owned `ChartSettings` schema with an explicit version and one typed section per settings category.
- Keep defaults, normalization, migrations, serialization and persistence outside React components.
- Use a small storage interface so browser local storage is the first adapter and a future per-user/layout backend can replace it.
- Normalize every loaded or saved object against centralized defaults; validate colors, enum values, IANA time zones, numeric ranges and chart margins.
- Migrate the initial unversioned preference shape to schema version 1.
- If a newer application has already written a higher schema version, load safe defaults in read-only mode and refuse to overwrite that stored value.
- Keep applied settings separate from a disposable draft. Apply normalizes and commits the draft; cancel discards it.
- Trading, alerts and events remain typed but empty until Atlas has real chart overlays in those areas. No inactive controls are exposed.

## Consequences

- Settings can be tested without mounting the chart or browser UI.
- Canvas preferences are translated into Lightweight Charts options with `applyOptions`; updating preferences does not recreate the chart instance.
- The first settings dialog stage exposes only Canvas controls with verified chart behavior. Other categories remain staged until their settings are wired to supported features.
- A schema change that alters persisted semantics requires a new version and an explicit migration.
- Browser persistence is local to the current browser profile; cross-device and per-layout sync are intentionally deferred.
