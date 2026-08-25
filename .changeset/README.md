# Changesets

This directory holds [changesets](https://github.com/changesets/changesets)
for the monorepo.  Each file describes a change that will be released.

## Workflow

1. Make your code change.
2. Describe it with a changeset:

   ```bash
   pnpm changeset
   ```

   …or manually add a markdown file in this directory:

   ```markdown
   ---
   "@agentwatch/core": minor
   ---

   Add SQLite state machine for checkpoint/restart.
   ```

3. Commit the changeset alongside your code (or in a follow-up commit — it
   just needs to land on `main`).
4. When `main` builds, `release.yml` consumes all pending changesets, bumps
   the affected packages, publishes them to npm, and opens a GitHub Release
   with the auto-generated changelog.

## Releases

Releases happen automatically from `main` via the `Release` GitHub Actions
workflow.  You should **not** hand-write version numbers or tags.
