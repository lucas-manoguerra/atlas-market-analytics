## Summary

<!-- State the one task this PR completes in 2–4 sentences. -->

## Context and motivation

<!-- What problem or user need does this solve? Include relevant background and constraints. -->

## Scope

### Included
- [ ] Describe included change

### Explicitly out of scope
- [ ] Describe deferred work

## Implementation

<!-- Explain the important code paths, architecture boundaries, data flow and decisions. -->
<!-- Call out trade-offs and alternatives considered where they matter. -->

## Data, security and compatibility

- [ ] No secrets, local environment files or generated artifacts are included.
- [ ] External inputs and provider responses are validated at their boundaries.
- [ ] Provider terms, market-data entitlements and redistribution implications were considered.
- [ ] API, dependency or configuration changes are documented.

## Verification

| Check | Result |
| --- | --- |
| `pnpm lint` | |
| `pnpm typecheck` | |
| `pnpm test` | |
| `pnpm build` | |
| `pnpm peers check` | |

<!-- Include test counts, coverage and relevant manual verification. Do not claim checks that were not run. -->

## Visual evidence

<!-- Add before/after screenshots or a short recording for UI changes. Otherwise write "Not applicable". -->

## Risks and follow-up work

<!-- Describe known limitations, rollout considerations and follow-up issues. -->

## Self-review checklist

- [ ] This PR represents one bounded task; unrelated changes were deferred.
- [ ] The diff was reviewed in full and `git diff --check` passes.
- [ ] Tests cover changed behaviour and important failure paths.
- [ ] Accessibility, responsive behaviour and error/empty/loading states were considered.
- [ ] Documentation and examples were updated where needed.
- [ ] CI is green.
