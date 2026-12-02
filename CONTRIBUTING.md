# Contributing to Atlas

Atlas is currently maintained by one developer. We still use pull requests for every change so the project keeps a reviewable history, repeatable quality gates and explicit technical decisions.

## Working agreement

- Keep **one open pull request per task**. Do not split one task into a stack of dependent PRs, and do not combine unrelated tasks into one PR.
- Create each task branch from an up-to-date `main`.
- Keep the diff as small as practical. Prefer a focused follow-up PR over expanding the current task's scope.
- Explain the motivation, implementation, trade-offs, verification and risks in the PR description.
- Merge through the PR, preferably with **Squash and merge**. Do not push task work directly to `main`.
- Keep generated output, local environment files, credentials, API keys and machine-specific configuration out of Git.

## Branch naming

Use one of these prefixes:

| Prefix | Purpose | Example |
| --- | --- | --- |
| `feat/` | User-facing capability | `feat/provider-health-status` |
| `fix/` | Bug correction | `fix/forex-price-precision` |
| `refactor/` | Internal change without intended behaviour change | `refactor/provider-registry` |
| `docs/` | Documentation only | `docs/provider-onboarding` |
| `test/` | Test-only work | `test/candle-validation` |
| `chore/` | Tooling and maintenance | `chore/ci-workflow` |

Use short, lowercase, kebab-case names. Avoid dates, personal names and vague names such as `updates` or `misc`.

## Commit messages

Follow Conventional Commits:

```text
<type>(<scope>): <imperative summary>
```

Common types: `feat`, `fix`, `refactor`, `docs`, `test`, `chore`, `build`, `ci`.

Examples:

```text
feat(market): add provider health metadata
fix(chart): align the last candle with the quote
docs(architecture): explain provider adapter boundaries
ci: run quality checks on pull requests
```

A task may contain multiple commits when that improves the history, but it must remain one PR. Each commit should represent one coherent change.

## Local development

Requirements: Node.js 22.12.0+ and the pnpm version declared in `package.json`.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Before opening or updating a PR, run:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm peers check
```

Or run the combined local gate and production build:

```bash
pnpm check
pnpm build
```

Do not mark a check as passed unless it was actually executed successfully. Include relevant test names, counts, coverage or build output in the PR description.

## Engineering standards

- Keep TypeScript strict. Do not introduce explicit `any`.
- Keep business rules and provider contracts in `features/*/domain`.
- Keep external transport, provider adapters and API implementation in infrastructure or route handlers.
- Validate external data at boundaries. Treat untrusted payloads as `unknown`.
- Keep React components within their feature. Use `shared` only for cross-feature utilities.
- Prefer Server Components; introduce client boundaries only when interaction or browser APIs require them.
- Keep Zustand state limited to cross-component application state.
- Clean up chart instances, subscriptions, observers and event listeners.
- Give interactive controls accessible names, keyboard support, visible focus and semantic roles.
- Never commit provider credentials. Use environment variables on the server and document required variable names in `.env.example` without values.

## Pull request process

1. Confirm there is no other task PR open. Finish or merge it before starting a different task.
2. Update local `main`, then create a task branch.
3. Implement only the task's agreed scope. Add tests and documentation where behaviour or architecture changes.
4. Run the quality gates and review the complete diff, including untracked files.
5. Open one PR against `main` using the repository template.
6. Read the PR description and diff once more as if reviewing someone else's work. Resolve comments, rerun checks after fixes, then squash-merge.
7. Delete the merged branch and return to an updated `main`.

For this single-maintainer workflow, self-review is explicit: inspect the final diff, verify no secrets or generated files are staged, and ensure CI is green before merging.

## Scope control

A PR should answer one question: **what single task does this change complete?** If an additional improvement is discovered, record it as a follow-up issue instead of silently expanding the PR.
