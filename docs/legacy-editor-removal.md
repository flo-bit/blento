> Superseded by the v3 editor. See [AGENTS.md](../AGENTS.md).

# Removing the legacy editor

The plan for after Florian decides to open the `page.atmo` editor and write path to everyone
(docs/phase-2.md, "Flags"). PR 11 removed everything that only served the old renderer; what is
listed here is what the legacy editor and its saves still need.

## Today

- `/<handle>/edit` opens the `page.atmo` editor only for accounts on `PUBLIC_ATMO_WRITE_DIDS`
  with `PUBLIC_EDITOR=atmo`. Everyone else, and every site with a dino or tetris card
  (`loadDoc()` returns null), gets the legacy editor (`EditableWebsite.svelte`).
- The legacy editor loads with `loadData()` (`website/data/load.ts`: `app.blento.card`,
  `.section`, `.node`, `.page`, the `blento.self` publication) and saves with `savePage()`
  (`helpers/save.ts`: cards, sections, `app.blento.page/blento.self`, pronouns).
- The old blog (`/<handle>/blog`, `/blog/<rkey>`, `/blog/new`) shows and writes
  `site.standard.document` posts of the `blento.self` publication. Converted sites link their
  posts to `<publication url>/blog/<rkey>`: `blento.app/<handle>/blog/<rkey>`, or the custom
  domain. In the November snapshot that is 8 sites with 37 posts, one on a custom domain
  (`me.flo-bit.dev`).

## Preconditions

1. **The dino and tetris tiles are published** and their URIs are in `TILES`
   (docs/phase-2.md, "Tiles"). Until then those sites have no other editor.
2. **The rollout:** `PUBLIC_EDITOR=atmo` and `PUBLIC_ATMO_WRITE=1` on `atmo-page`, with
   `PUBLIC_ATMO_WRITE_DIDS` unset (everyone), for at least a week without write-path errors.
   During that week the legacy editor is still the fallback for dino/tetris sites.
3. **A home for the old blog posts** (below).

## Users mid-edit

The legacy editor keeps its unsaved state in the page only (no draft storage). When the flags
flip, or this PR deploys:

- An open legacy editor still holds the old bundle. Its Save calls `putRecord` for
  `app.blento.*` through `repo.remote.ts`. **Keep the `app.blento.*` collections writable for one
  release after the editor is removed**, so a tab that was open across the deploy can still save
  (SvelteKit reloads on a version mismatch for navigations, not for remote calls already in
  flight). That save is then invisible on atmo.page once the site is migrated; acceptable, and
  the same as today's "the legacy editor says so on a stored site" case.
- After that release, drop the `app.blento.*` collections from `writableCollections`. **Keep them
  in `scopes` until the permission-set release** (docs/phase-2.md, "Scopes"): changing the
  scope list asks everyone to consent again, so bundle it with `include:page.atmo.authEdit`.
- Nobody loses records: the first save in the new editor writes `page.atmo` from the converted
  legacy records, and legacy records are never changed or deleted.

## Order

Each step is its own PR and deployable alone.

1. **Flags on for everyone** (config only, `wrangler.jsonc`): `PUBLIC_EDITOR=atmo`,
   `PUBLIC_ATMO_WRITE=1`, no DID list. The legacy editor stays reachable for dino/tetris sites.
2. **Tiles published:** real URIs in `TILES`; remove the placeholder check in `loadDoc()`, the
   two entries in `editor/cards.ts`, `hasPlaceholderTile` and the validation of placeholder URIs.
   `loadDoc()` then returns null only for unmapped cards; decide whether those open read-only in
   the new editor (they already do inside a grid: `isEditable()`).
3. **Remove the legacy editor** (the main PR; contents below).
4. **One release later:** `app.blento.*` out of `writableCollections`.
5. **Old blog** (below), independent of 3.
6. **Permission set** (with the cutover): `scopes` become `include:page.atmo.authEdit` plus what
   the app writes outside `page.atmo`; one new consent.

## What goes in step 3

Routes:

- `[[actor=actor]]/(pages)/+layout.server.ts`: the whole legacy branch after `loadEditor()`
  (`loadData`, `hasStoredSite`/`storedAtmoSite`, the second `canonicalSiteUrl`). A site
  `loadEditor()` cannot open returns an error page instead.
- `(pages)/edit/+page.svelte`: always `SiteEditor`.

Files that only the legacy editor uses:

- `lib/website/edit/EditableWebsite.svelte`, `EditTopBar.svelte`, `SaveModal.svelte`.
- `lib/helpers/save.ts` and `save.test.ts`.
- `lib/website/data/load.ts`: `loadData`, `migrateCard`/`migrateData`/`checkData`,
  `loadFromContrail`, `getSelfPublicationFromPDS`. Keep (move to `lib/atmo/`) what the renderer
  imports: `extractProfileData`, `formatPronouns`, `getPronounsFromPDS`, `loadAdditionalData`,
  `tryContrail`, `ContrailProfile`.
- `lib/website/data/graph.ts` and `graph.test.ts` (the `app.blento.node` read for the legacy
  editor; the renderer reads that format through `migrate()` in `@blento/legacy-migrate`).
- The `layoutMode`/`editedOn` handling of the legacy editor. `LayoutSection.svelte` is shared
  through `SettingsOverlay` with the atmo editor; it stays until the layout-mode question
  (docs/phase-2.md) is answered.
- `lib/sections/` `HeroSection` and `SectionComponents` (the renderer draws sections itself).
  `GridSection/EditingGridSection.svelte` and `add-item.ts` stay: the atmo editor uses them.
- Card definitions of retired types (`blueskyProfile`, `kichRecipe`, `kichRecipeCollection`,
  `kichCookingLog`, `listenbrainzTop*`, `npmxLikesLeaderboard`, `producthunt`, `baserow-form`,
  `buttondown`, `updatedBlentos`, …): `migrate()` turns them into link cards, so only the legacy
  editor still draws them. Remove from `cards/index.ts` with their folders, and the
  `loadData`/`loadDataServer` of every type `atmo/cards.server.ts` has an adapter for.
- `WebsiteData`'s legacy-only fields (`hasLayoutIssue`, `cards`/`sections` as the source of
  truth), once the renderer's `legacy` object in `view.server.ts` no longer needs them.

Flags:

| Variable                 | After step 3                                                 |
| ------------------------ | ------------------------------------------------------------ |
| `PUBLIC_EDITOR`          | Removed. `editorFor()` goes; the editor is the editor.       |
| `PUBLIC_ATMO_WRITE`      | Kept as the write kill switch (docs/phase-2.md, "Rollback"). |
| `PUBLIC_ATMO_WRITE_DIDS` | Removed, or kept only to restrict writes in an emergency.    |
| `THEME_PREVIEW`          | Unchanged.                                                   |

Without `PUBLIC_ATMO_WRITE` the editor opens and its Save says saving is off, as today.

Tests: the e2e tests "an account that is not on the allowlist keeps the legacy editor and legacy
saves", "the legacy editor says so on a site already stored as page.atmo" and `flows.spec.ts`'s
"editing a card saves to the PDS" (legacy card storage) go or move to the atmo editor;
`flags.test.ts` shrinks to the write switch.

Contrail: keep indexing `app.blento.card`/`.section`/`.node`/`.page`. Convert-on-read needs them
for every site not yet migrated, which is most of them for a long time.

## The old blog

The renderer has item pages (`/blog/:rkey`) but convert-on-read does not make one, so the old
post URLs are only served by the legacy routes. Before they go:

- **Redirects at cutover:** `blento.app/<handle>/blog/<rkey>` → `atmo.page/<handle>/blog/<rkey>`
  works only while these routes exist. Either keep them (as now) until the posts have moved, or
  have the blento Worker redirect to the post's new item page once there is one.
- **Custom domains:** `me.flo-bit.dev/blog/<rkey>` is served by the same route when the domain
  points at `atmo-page`. Same choice.
- **Migration option:** on read (and on first save), give a site that has `site.standard.document`
  records of its `blento.self` publication a Posts page: `migrate()` adds a page at `/blog`
  (a list of `#documents` with `itemPage`) and an item page at `/blog/:rkey`, as the
  multipage editor's "Posts" kind does. Then `/blog` and `/blog/<rkey>` keep their URLs on every
  host, and the routes and the `/blog` refusal in `editor/pages.ts` (`SHADOWED_PATHS`) can go.
  `/blog/new` needs a replacement in the editor (a "new post" on the Posts page) or goes, with
  writing left to other standard.site apps.
- The event routes (`/event/create`, `/event/r/<rkey>`) are app features, not legacy; they stay,
  and so does their entry in `SHADOWED_PATHS`.

## blento.app

`main` no longer builds a byte-identical blento.app (PR 11 removed the old renderer it used to
view sites). The `blento` environment in `wrangler.jsonc` stays for history; blento.app deploys
from `blento-stable` until the cutover.
