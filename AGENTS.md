# Engineering conventions

- TypeScript strict mode is mandatory. Explicit `any` is prohibited; use domain types, generics, `unknown` plus runtime validation, or discriminated unions.
- Keep business rules in `features/*/domain`. Domain code cannot import React, Next.js, UI components, data-fetching clients or infrastructure modules.
- Keep transport concerns in `features/*/infrastructure` and `app/api`. Validate request input and external response payloads.
- Keep feature components close to the feature they represent. Put only genuinely cross-feature primitives in `shared`.
- Prefer Server Components. Add `"use client"` only where browser APIs, local interaction, SWR or client state is required.
- Keep global state small. Use Zustand only for cross-component state; keep ephemeral presentation state local.
- Avoid recreating chart instances on data refresh. Always clean up chart resources and observers.
- Add tests for domain rules, API boundaries, user interactions and accessibility-sensitive UI.
- Every new component must have accessible names, keyboard operability, visible focus and semantic structure.
- Run `pnpm check` and `pnpm build` before considering a change complete.

- Keep one open pull request per bounded task. Do not stack PRs for a single task or mix unrelated work; defer adjacent improvements to follow-up issues.
- Do not push task work directly to `main`. Use a task branch, one detailed PR and squash merge.
- Use Conventional Commits and explain architectural decisions in documentation or ADRs when they affect module boundaries.
- Review the full staged diff for secrets, local files, generated artefacts and unrelated changes before committing.
- Run `pnpm check`, `pnpm build` and `pnpm peers check` before opening or updating a PR.
