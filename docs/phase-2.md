> Superseded by the v3 editor. See [AGENTS.md](../AGENTS.md).

# Phase 2: the app on `page.atmo`

Phase 1 (`packages/atmo-page`, #365) defined the format, four fixtures, a static reader and
`migrate()`. Phase 2 makes the app read, render, edit and write it.

Deploy target (decided 2026-12-06, `planning/cutover-plan.md`): **blento.app is frozen** on the
branch `blento-stable`. `main` builds a new Worker, `atmo-page`, on `atmo.page`, with its own
resources. Nothing below can change blento.app; rollback of blento.app is not a concern of this
phase until the cutover.

## Rules

- A site is **migrated** if and only if its repository has `page.atmo.site/self`.
- Unmigrated sites are **converted on read**: legacy `app.blento.*` records → `migrate()` → the same
  renderer. Nothing is written by viewing.
- The **first save** on atmo.page writes `page.atmo` records: pages first, `site/self` last.
  Legacy records are never deleted or changed by atmo.page, so blento.app keeps showing the site as
  it was at that moment.
- One renderer. It takes `page.atmo` records only; legacy sites reach it through `migrate()`.

## URLs

| Where                             | Site          | Page                 | Item page                 |
| --------------------------------- | ------------- | -------------------- | ------------------------- |
| `atmo.page`                       | `/p/<handle>` | `/p/<handle>/<path>` | `/p/<handle>/blog/<rkey>` |
| `<name>.atmo.page`, custom domain | `/`           | `/<path>`            | `/blog/<rkey>`            |

Every other path on `atmo.page` belongs to the app. `page.path` is matched as in the phase 1
reader: `site.home` at `/`, static paths before parameterised ones, lowest record key on a tie.
Pages cannot shadow app routes on a custom domain: app routes win, and the editor warns
(PR 6).

During phase 2 the old routes stay: `/<handle>` redirects to `/p/<handle>` (307, query kept, so
OG screenshots and old links work), `/<handle>/edit` is the editor. `/` on the canonical host shows
the site of `PUBLIC_HANDLE`. The redirect of old subpage links (`/<handle>/p/<page>`, #362) is
gone: on atmo.page those pages exist again, at `/p/<handle>/<slug>`.

Code: `src/lib/atmo/` (`view.server.ts` loads and routes, `item.ts` maps a node to an existing
card component, `view/` renders), routes `src/routes/p/[actor=actor]/[...path]` and
`src/routes/[...path]`.

## Order of work

Each PR targets `main` (stacked on #365 until it merges) and is deployable to `atmo-page`.

| #   | PR                            | Contents                                                                                                                                                                                           | Depends on     |
| --- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| 1   | **Render** (this PR)          | Loader (`page.atmo` or convert on read), renderer, `/p/<handle>/…` and custom-domain routes, navigation, item pages, profile side/top, `atmo-page` Wrangler environment, parity report             | #365           |
| 2   | Sources                       | Replace the thin adapter (`src/lib/atmo/sources.ts`) and the per-card loaders with `@blento/sources`; KV-backed `SourceCache`; `tools.atmo` queries for GitHub, ListenBrainz, RSS                  | A              |
| 3   | Themes                        | Replace `src/lib/atmo/theme.ts` with the theme package; presets other than `classic-1`; fonts                                                                                                      | B              |
| 4   | Index                         | Contrail indexes `page.atmo.site` and `page.atmo.page`; the loader reads them from D1 instead of the PDS; `/xrpc` lists sites by `updatedAt`                                                       | 1              |
| 5   | New card types                | Tiles through Kit's `TilePlayer` (dino and tetris published first), `content#view` and list sections as generic components, the four `page.atmo.card#…` renderers without the legacy `Item` detour | 2, Kit tile PR |
| 6   | Editor, Bento                 | The editor's state becomes a `page.atmo.page` tree; grid editing as today                                                                                                                          | 1              |
| 7   | Write path                    | First save: `todo` tasks, pages, then `site/self`; `swapRecord`; scopes extended (see below)                                                                                                       | 6              |
| 8   | Editor, Linktree and Sections | Flow and list sections, section add/remove/reorder, text sections                                                                                                                                  | 6              |
| 9   | Editor, Multipage             | Page manager, navigation, paths, item pages                                                                                                                                                        | 8              |
| 10  | Starting options              | New-site flow offering the four options; theme picker                                                                                                                                              | 3, 9           |
| 11  | Cleanup                       | Remove `@blento/schema`, the legacy loader and `app.blento.node` code, the `/<handle>` routes                                                                                                      | 7              |

The intermediate editor from steps 6–9 has been retired. See Flags below for v3.

## Coexistence

```
request ─► resolve actor ─► page.atmo.site/self ?
                              ├─ yes ─► page.atmo.page (home, or the listing when there is
                              │         navigation or a path) ─────────────────────────┐
                              └─ no ──► app.blento.card/.section/.node/.page ─► migrate()─┤
                                                                                        ▼
                                                             route(path) ─► view ─► renderer
```

- `migrate()` is pure and deterministic, so a converted-on-read site has the same record keys and
  node ids on every request and after the first save.
- Its `todo` list is applied in memory on read: an external image is shown from its URL, a
  drawing from its SVG, a Bluesky video from the video service. The write step does the same work
  for real.
- A site saved on atmo.page and edited later on blento.app (still writing legacy records) keeps
  showing the atmo.page version on atmo.page. This divergence is accepted until the cutover.
- Legacy overlaps are repaired on read as today (`fixAllCollisions`, `compactItems`); the write
  step stores the repaired layout.

## Scopes

Today: `repo?collection=app.blento.*…`, `blob`, the video `rpc`, `include:app.bsky.authCreatePosts`.

- `atmo.page` has its own OAuth client, so everyone consents once there anyway. Its scope list
  includes `page.atmo.site` and `page.atmo.page` **from the first deploy that allows sign-in**,
  so there is no second consent later. The legacy collections stay in the list until PR 11
  (the legacy editor writes them).
- The first deploy of atmo.page already asks for both collections. Since PR 7 the server's
  `writableCollections` allowlist holds them too, gated by `PUBLIC_ATMO_WRITE` (and the DID list)
  and by the record checks. No scope changes, no new consent.
- After the lexicons are published, switch to a permission set (`include:page.atmo.authEdit`) in a
  later release; that is another consent and should be bundled with the cutover.

## Editor

`src/lib/page-editor/` loads the owner's records from their PDS into a kit `PageDocument`.
The legacy editor remains the default. V3 edits the converted or stored document and publishes
through `@atmo-dev/kit/page-editor/core` with the app's `page-editor/host.ts` adapter.

## Index (PR 4)

Contrail indexes `page.atmo.site` and `page.atmo.page` (only records `validateRecord()` accepts).
The renderer reads a site's `site/self` and pages from D1; the PDS only when the index cannot
answer (docs/deploy-atmo-page.md, "`page.atmo.*` in the index", lists when). A save shows at
once: every `putRecord` calls `contrail.notify`. The editor keeps reading the PDS.
`app.blento.atmoSite.listRecords?sort=updatedAt` lists sites, newest first.

## Write step

Runs on save, in the browser with server commands, in this order. Each task is idempotent, so a
failed save can be repeated. The kit's page-editor core runs tasks and saves. The server checks
records and copies blobs in `src/lib/atmo/write/`.

| Task            | What                        | How                                                                                                                                                                                                                                |
| --------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `resolveHandle` | AT URIs with a handle       | Resolve to a DID. A handle that does not exist: the node becomes its fallback link (or text) and the reference is dropped.                                                                                                         |
| `uploadImage`   | External image URLs         | `https:`/`http:` only through `/api/image-proxy` (SSRF-guarded, raster only), `data:image/*` decoded in the browser → compress → `uploadBlob`; store `{ image, alt, aspectRatio }` at the field. On failure the link stays a link. |
| `reuploadBlob`  | Blobs with a non-image type | Server side (`copyOwnBlob`): `getBlob` from the own PDS, type taken from the bytes. An SVG gets a trailing newline (a new CID; a PDS keeps the first type of a CID) and goes up as `image/svg+xml`.                                |
| `uploadDrawing` | SVG from the todo           | `uploadBlob` as `image/svg+xml`; the returned reference replaces the node's if it differs.                                                                                                                                         |
| `copyVideo`     | Bluesky video blob          | Only the owner's own video. Server side: `getBlob` from the own PDS → `uploadBlob` → `card#video`, the old link as `fallback`. Missing, over 40 MB, refused by the PDS or failing in the Worker: the link stays.                   |
| tiles           | `TILES` placeholders        | Never written (below).                                                                                                                                                                                                             |
| validate        | every record                | `validateRecord()`; budget 500 kB and 1,000 nodes; link schemes; no placeholder tile; refuse the save otherwise. Again on the server before each `putRecord`.                                                                      |
| write           | pages, then `site/self`     | `putRecord` with `swapRecord` (a first write expects no record); `contrail.notify` after each. Only records that changed are written.                                                                                              |

A site whose save stops before `site/self` is still unmigrated and keeps rendering from legacy
records; the next save overwrites the same page keys. That is the only case in which a page the
editor holds no CID for is written over a stored one, on the CID it has now: the site was loaded
without a site record, and the save checks first that there still is none. If `site/self`
appeared meanwhile, the site was saved elsewhere, and the save stops with "changed somewhere else"
before any page is written. On a migrated site a page without a CID is written only if no record
exists under its key.

The editor's load reads the owner's PDS strictly: a read that fails stops the load with an error.
It never counts as "no site record" or "no pages", which the next save would write over.

Two kinds of failure. A source that is not usable (an image that cannot be fetched, a handle that
does not exist, a video over the limit, a stored file that is no image) leaves the node as its
link or fallback, the save goes on, and the editor says what was simplified. Anything the page
cannot do without (the PDS or the server unreachable, a drawing that could not be uploaded) stops
the save before anything is written.

SVG: an SVG blob is only ever shown through `<img>`. On top of that the write step never creates
an `image/svg+xml` blob from bytes with script, event handlers, embedded documents or outside
references (`isSafeSvg()`): a hostile `data:` icon is dropped, a hostile stored file keeps its
old type and its card becomes text.

Legacy `app.blento.*` records are never read back, changed or deleted by a save.

### Tiles

The dino and tetris tiles are not published, so `TILES` in `migrate.ts` still holds placeholder
URIs. Until the real `ing.dasl.masl` records exist:

- A site with a dino or tetris card keeps the legacy editor and legacy saves, whatever the flags
  say (`legacyDocument()` in `page-editor/load.server.ts`). Its games keep working on atmo.page through
  convert on read, and nothing is lost: migrating it now would turn the games into dead links in
  records that are hard to repair later.
- V3 does not offer the two cards.
- Validation refuses any record that holds a placeholder URI, in the browser and on the server.

When the tiles are published, put the real URIs into `TILES` and remove the placeholder check.

## Flags

| Variable                 | Values                   | Purpose                                                                                                  |
| ------------------------ | ------------------------ | -------------------------------------------------------------------------------------------------------- |
| `PUBLIC_EDITOR`          | `legacy` (default), `v3` | Which editor `/<handle>/edit` opens (from PR 6).                                                         |
| `PUBLIC_ATMO_WRITE`      | unset, `1`               | `1`: v3 publish writes `page.atmo` (PR 7), and the server accepts those writes.                          |
| `PUBLIC_ATMO_WRITE_DIDS` | unset, `did,did,…`       | When set, the two switches above apply to these accounts only; set but empty means nobody.               |
| `THEME_PREVIEW`          | unset, `1`               | `1`: `?preset=<id>` shows a site in another theme preset (PR 3). On under `vite dev`. Local checks only. |

- With `PUBLIC_EDITOR=v3`, v3 opens for everyone if `PUBLIC_ATMO_WRITE_DIDS` is unset, or
  only the listed accounts otherwise. Unmapped cards and placeholder tiles keep the legacy editor.
- V3 never writes legacy records. Without `PUBLIC_ATMO_WRITE=1`, publishing is off.
- The server checks the same two variables: `putRecord` refuses `page.atmo.*` unless the write
  path is on for the signed-in account (`src/lib/atproto/repo.remote.ts`).
- On atmo.page all of them are unset. Turning them on for a test:
  `docs/deploy-atmo-page.md`, "Testing the v3 editor".

There is no render flag: on `atmo-page` the new renderer is the renderer.

## Rollback

- **A bad deploy of `atmo-page`:** roll back the Worker version; data is untouched because views
  write nothing.
- **A bad write path (PR 7):** set `PUBLIC_ATMO_WRITE` off. Sites already written keep rendering
  from `page.atmo`. To send one site back to convert-on-read, its owner (or a support script with
  their session) deletes `page.atmo.site/self`; legacy records were never touched. An owner who
  is back on the legacy editor edits the legacy records, which a migrated site no longer shows:
  delete `site/self` for them, or keep them on v3.
- **A wrong mapping found after sites were written:** fix `migrate()`; unmigrated sites pick it up
  on the next request. Migrated sites need a repair script over the index (PR 4 makes them
  listable).
- **blento.app:** unaffected until the cutover; afterwards it stays deployable from
  `blento-stable`.

## The `atmo-page` Worker

`apps/web/wrangler.jsonc` has an `atmo-page` environment. The resources below were created on
2026-12-06 and their ids are in; status and the steps to the first deploy are in
`docs/deploy-atmo-page.md`. The commands, for reference:

```sh
cd apps/web
wrangler d1 create atmo-page                 # binding DB
wrangler d1 create atmo-page-oauth           # binding OAUTH_DB
wrangler d1 migrations apply atmo-page-oauth --remote --env atmo-page
wrangler kv namespace create USER_DATA_CACHE --env atmo-page
wrangler kv namespace create CUSTOM_DOMAINS --env atmo-page
wrangler kv namespace create OAUTH_STATES --env atmo-page
wrangler r2 bucket create atmo-page-og-images
pnpm env:generate-key    | wrangler secret put CLIENT_ASSERTION_KEY --env atmo-page
pnpm env:generate-secret | wrangler secret put COOKIE_SECRET --env atmo-page
openssl rand -hex 32     | wrangler secret put CRON_SECRET --env atmo-page
pnpm exec contrail backfill --alluvium --remote --env atmo-page   # fill the index
```

`atmo-page` is deployed from `main` by Workers Builds (`pnpm run build:atmo-page`, then
`pnpm run deploy:atmo-page`; docs/deploy-atmo-page.md, "Continuous deployment"). Routes: `atmo.page` and
`*.atmo.page`. `OAUTH_SESSIONS` (KV) is not bound: sessions live in `OAUTH_DB` only.

Free subdomains come from the subdomains PR (`docs/Subdomains.md` there). The environment already
carries what it specifies: the `*.atmo.page/*` route, `PUBLIC_SUBDOMAINS`, `PUBLIC_SUBDOMAIN_ROOT`
and the `SUBDOMAINS_DB` binding (`wrangler d1 create atmo-page-subdomains`, then
`wrangler d1 migrations apply atmo-page-subdomains --remote --env atmo-page`). When both PRs are
merged, `servesSiteAtRoot()` in `src/lib/atmo/host.ts` must use that PR's `siteHost()`, so a
subdomain serves its site at `/` like a custom domain does.

## What A and B must provide

**A, `@blento/sources`** (seen in the track A worktree; matches what the renderer needs):

- `resolveNode(node, ctx) → { inputs, generated?, record? }`, `resolveSource`, `isMethod`,
  `isRecord`, with `ctx = { ownerDid, routeParams, fetch, cache, signal, allowedOrigins }`.
- `BoundItem.itemPage = { page, rkey }` so the app builds the link.
- Needed in addition:
  1. A way to hand in records the app already has (the `page.atmo.page` listing, the Bluesky
     profile), or a shared `fetch`-level cache, so they are not read twice.
  2. `resolveHandle` for `at://handle/…` URIs in `#recordRef` and query parameters (convert on
     read cannot wait for the write step).
  3. A `SourceCache` example for Workers KV, including how `freshness.maxAge` maps to the TTL.
  4. Typed outputs for `app.bsky.feed.getAuthorFeed`, `getPostThread`, `actor.getProfiles` and the
     five `tools.atmo.api.*` methods, in the shape the existing cards expect, or a documented
     difference.
  5. No dependency on `@blento/schema` in the new entry point, so PR 11 can delete it.

**B, the theme package:**

- `resolveTheme(site.theme, page.theme?) → ResolvedTheme` and `themeToCss(resolved)`.
- The output must drive the existing CSS without touching card components:
  1. the `--accent-50…950` and `--base-50…950` ramps (Kit's variables, which `app.css` maps to
     `--color-accent-*` and `--color-base-*`), exact for named palettes, derived for others;
  2. `--blento-radius-card`, a button radius, `--blento-font-body`, a heading font, density;
  3. a `scheme` the app can apply as a class (`light`/`dark`) on the site wrapper, and `auto`;
  4. as a string for `<style>` in SSR (hashable for the CSP, no inline script) and as a
     `Record<string, string>` for client navigation.
- `classic-1` with a named palette must produce no declarations that differ from today's.
- Font files and `@font-face` CSS as an import the app can include per used family.

## Checks for every PR

`pnpm check`, `pnpm test`, `pnpm lint`, `pnpm build`; the parity script
(`apps/web/scripts/parity.ts`) over the real-site set and the four fixtures, with every difference
listed as expected or fixed.
