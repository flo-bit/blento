# atmo.page

`main` is atmo.page. Leave `blento-stable` and blento.app alone. No deploys, production writes,
real accounts or public posts/comments outside your own PR.

**Before adding or changing a card, read [docs/CustomCards.md](docs/CustomCards.md) and complete its
checklist.** It walks through a reference card from registration to tests, and every new card type
needs a fixture in `apps/web/e2e/fixtures/corners/cards.ts` (`pnpm test` fails without one).

## Where to work

- `apps/web` is the SvelteKit app (Svelte 5, TypeScript, Tailwind, Cloudflare Workers). Routes are in
  `src/routes`; paths below are relative to `apps/web/src`.
- `lib/page` owns card views, data loading and layout. `lib/atmo/view.server.ts` loads published sites;
  `lib/atmo/view/` renders them. `lib/atmo/store/` renders, caches and serves stored pages.
- `lib/page-editor` is v3, built on Kit's headless editor core. Put new work here and in the new
  renderer, not in the retiring `lib/cards` or `lib/website/edit`.
- `packages/*` contains `sources` (card data), `legacy-migrate`, `diff-harness` and `backup`.

Use `@atmo-dev/kit` controls for app and editor UI. Keep published content site-themed; test cards in
light, dark (`dark:`) and on colored backgrounds (`accent:`). Keep UI minimal and say “Atmosphere” in
user-facing copy. Record numbers must be integers. Saving and migration must preserve data: add a
round-trip or write test when changing either path and keep existing coverage green.

## Sections and cards

- Cards: [docs/CustomCards.md](docs/CustomCards.md) (required reading, see above).
- When expanding a visual card, let the media fill the dialog instead of framing the card twice.
  See [Expanding visual cards](docs/CustomCards.md#expanding-visual-cards) for examples and exceptions.

- Add a card container in `lib/page/sections.ts`: use a unique preset key, choose a Kit base in
  `create` (`grid` or `links`), the published `view` (`grid` or `flow`), and a `canvas` component
  in `lib/page-editor/canvas` with Grid's props and `editText`. Set `cards` to `all` or `opt-in`.
- Set `sections: ['grid', 'links']` on an element in `lib/page-editor/registry.ts` to override
  section defaults. This only affects editing. For a different look, read `section.kind` or
  `section.compact` in the card's `ViewProps` (`lib/page/cards/views.ts`); see `BigSocialRow.svelte`.

## From the repo root

- `pnpm install --frozen-lockfile`, then `pnpm web --port <free-port>` for local development.
  `pnpm format` runs Prettier; use `pnpm test:e2e` for Snowglobe/Playwright tests.
- Every PR: `pnpm check` (zero errors and warnings), `pnpm test`, `pnpm lint`, `pnpm build`.
  For UI changes, also check the affected flows in a browser.
- Published output may change intentionally. Run `pnpm test:update` to refresh fixture golden hashes
  and Vitest snapshots, inspect and commit the diff, and bump `RENDER_VERSION` in
  `apps/web/src/lib/atmo/store/render.ts` when stored HTML changes. Pure renderer refactors should
  keep output byte-identical.
- Run long published-site comparisons (`pnpm deploy-check`, `--full` and equivalent live parity
  runs) only when Florian explicitly requests a comparison. A request to push or deploy is not
  a request for one. Otherwise check the affected flows and smoke-test the release.
- Optional, not PR gates: screenshot baselines (manual workflow) and the
  full site replay. `pnpm test:replay` reads a local card-usage snapshot (`BLENTO_SNAPSHOT`);
  `pnpm test:record` uses the live network to replace dependency recordings, not for routine tests.
- Rebase on `origin/main`, keep the PR description to 1–4 lines and merge your own passing PR into
  `main` with `gh pr merge --squash` or `--merge`. No separate review worker or repeat review rounds.
