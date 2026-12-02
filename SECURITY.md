# Security Policy

## Supported versions

Only the latest state of the default branch is actively maintained while Atlas is in its initial development phase.

## Reporting a vulnerability

Do not publish credentials, exploit details or sensitive vulnerability information in a public issue or pull request.

Use GitHub's **Private vulnerability reporting** feature for this repository when it is enabled. If private reporting is unavailable, contact the repository owner privately through the GitHub account before disclosing details publicly.

## Security expectations

- Never commit API keys, access tokens, passwords, private keys, cookies or production data.
- Keep provider credentials server-side. Do not expose secrets through `NEXT_PUBLIC_*` variables or client bundles.
- Use least-privilege GitHub Actions permissions.
- Validate and bound external API responses, query parameters and provider identifiers.
- Respect provider terms, exchange entitlements, market-data display and redistribution rights.
- Treat catalogue descriptions and third-party metadata as untrusted input.
