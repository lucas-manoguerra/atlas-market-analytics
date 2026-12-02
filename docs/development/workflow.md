# Development Workflow

Atlas is a single-maintainer project with a pull-request-first workflow.

## One task, one pull request

Maintain at most one open task PR at a time. Each PR should have one bounded objective, one branch and a self-contained explanation. Do not create stacked PRs for the same task or combine unrelated maintenance into one PR.

## Task lifecycle

```text
updated main
    |
    v
one task branch
    |
    v
implementation + tests + docs
    |
    v
local quality gates
    |
    v
one detailed pull request
    |
    v
CI + explicit self-review
    |
    v
squash merge -> updated main
```

## Repository commands

```bash
# Confirm the current task is the only open PR.
gh pr list --state open

# Update the stable branch.
git switch main
git pull --ff-only origin main

# Create one task branch.
git switch -c feat/short-task-name

# Validate locally.
pnpm check
pnpm build
pnpm peers check

# Review the exact task diff.
git status --short
git diff --check
git diff --stat
git diff

# Publish the task branch and open one PR.
git push -u origin HEAD
gh pr create --base main --fill
```

Use a descriptive PR body with context, scope, implementation decisions, verification, screenshots where relevant, risks and follow-up work. Prefer `gh pr create --title ... --body-file ...` when a detailed body has been prepared in Markdown.

## Merge and cleanup

Only merge after CI is green and the complete diff has been reviewed. Use Squash and merge to keep `main` linear and readable. Delete the task branch after merge, then fast-forward local `main`.

## Scope changes

When a review uncovers adjacent work, capture it in a follow-up issue. Do not extend the active PR with unrelated functionality merely because it is convenient to implement at the same time.
