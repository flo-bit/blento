# atmo.page

`main` is atmo.page. Leave `blento-stable` and blento.app alone. No deploys, production writes,
real accounts or public posts/comments outside your own PR.

## Where to work

- `apps/web` is the SvelteKit app (Svelte 5, TypeScript, Tailwind, Cloudflare Workers). Routes are in
  `src/routes`; paths below are relative to `apps/web/src`.
- `lib/page` owns card views, data loading and layout. `lib/atmo/view.server.ts` loads published sites;
  `lib/atmo/view/` renders them. `lib/atmo/store/` renders, caches and serves stored pages.
- `lib/page-editor` is v3, built on Kit's headless editor core. Put new work here and in the new
  renderer, not in the retiring `lib/cards`, `lib/website/edit` or intermediate `lib/atmo/editor`.
- `packages/*` contains `sources` (card data), `legacy-migrate`, `diff-harness` and `backup`.

Use `@atmo-dev/kit` controls for app and editor UI. Keep published content site-themed; test cards in
light, dark (`dark:`) and on colored backgrounds (`accent:`). Keep UI minimal and say “Atmosphere” in
user-facing copy. Record numbers must be integers. Saving and migration must preserve data: add a
round-trip or write test when changing either path and keep existing coverage green.

## From the repo root

- `pnpm install --frozen-lockfile`, then `pnpm web --port <free-port>` for local development.
  `pnpm format` runs Prettier; use `pnpm test:e2e` for Snowglobe/Playwright tests.
- Every PR: `pnpm check` (zero errors and warnings), `pnpm test`, `pnpm lint`, `pnpm build`.
  For UI changes, also check the affected flows in a browser.
- Published output may change intentionally. Run `pnpm test:update` to refresh fixture golden hashes
  and Vitest snapshots, inspect and commit the diff, and bump `RENDER_VERSION` in
  `apps/web/src/lib/atmo/store/render.ts` when stored HTML changes. Pure renderer refactors should
  keep output byte-identical.
- Optional, not PR gates: `pnpm deploy-check`, screenshot baselines (manual workflow), and the
  full site replay. `pnpm test:replay` reads a local card-usage snapshot (`BLENTO_SNAPSHOT`);
  `pnpm test:record` uses the live network to replace dependency recordings, not for routine tests.
- Rebase on `origin/main`, keep the PR description to 1–4 lines and merge your own passing PR into
  `main` with `gh pr merge --squash` or `--merge`. No separate review worker or repeat review rounds.
