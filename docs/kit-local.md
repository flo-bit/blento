# Local kit

Use unreleased `@atmo-dev/kit` code in Blento without publishing it.

## Switch to a local kit

Build the kit checkout first (`pnpm install && pnpm prepack` there), then pick it for this worktree:

```sh
echo /path/to/atmo-kit/worktree > .atmo-kit-path   # gitignored, per worktree
pnpm kit:local
```

`ATMO_KIT_PATH` overrides `.atmo-kit-path` for one command. Relative paths resolve from the repo
root. Without either, the default is `../../../00-atmo-kit/kit`. The checkout needs the built page
entries (`dist/page`, `dist/page/theme`, `dist/page/editor/core`); the command refuses otherwise.

`pnpm kit:local` links every workspace package to that checkout. It never writes
`pnpm-lock.yaml` or any `package.json`, and refuses to run in CI. Kit `dist` changes show up after
a dev-server restart; rerun `pnpm prepack` in the kit after source changes.

## Switch back

```sh
pnpm kit:registry
```

This reinstalls from the committed lockfile (`pnpm install --frozen-lockfile` does the same).
Restart the dev server after switching either way.

## Merging

A PR that needs unreleased kit code can't be merged or deployed until that kit version is
released and the PR bumps `@atmo-dev/kit` in `apps/web/package.json` and the lockfile. Run the
gates on the registry version before asking for review.
