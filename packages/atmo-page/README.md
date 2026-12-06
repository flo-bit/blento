# @blento/atmo-page

The `page.atmo` website format: draft v1 lexicons, four fixture sites, a static reader and the
migration mapping from today's `app.blento.*` records (phase 1, updated to decisions 55–57). Nothing here is published, and the app
(`apps/web`) does not use it yet.

## What is here

| Folder                | Contents                                                                                                 |
| --------------------- | -------------------------------------------------------------------------------------------------------- |
| `lexicons/page/atmo/` | The format: `page.atmo.site`, `page.atmo.page`, their shared definitions and the atmo.page cards.        |
| `src/lexicons/`       | TypeScript types and runtime schemas generated with `@atcute/lex-cli`.                                   |
| `src/validate.ts`     | `validateRecord()` for Node and the browser: lexicon validation plus the rules a lexicon cannot express. |
| `src/migrate.ts`      | `migrate()`: legacy records of one repository in, `site/self` and its pages out. Pure and deterministic. |
| `fixtures/`           | Bento (a real site, converted), Linktree, Sections page, Multipage. One `bundle.json` each.              |
| `reader/`             | A static reader without a framework. Renders the fixtures, or a live account by handle.                  |
| `reports/dry-run.md`  | The mapping run over the whole November 2026 snapshot.                                                   |

## Commands

```sh
pnpm generate      # types and validators from the lexicons
pnpm check && pnpm test
pnpm fixtures      # rewrite fixtures/ (needs the local snapshot for the bento site)
pnpm dry-run       # mapping over the snapshot; BLENTO_SNAPSHOT=<dir> to point elsewhere
pnpm reader        # http://127.0.0.1:4173/reader/
pnpm screenshots   # reports/screenshots/, or SCREENSHOT_DIR=<dir>
```

Reader URLs: `?fixture=multipage`, `?handle=alice.example.com` (reads `page.atmo.site/self` and the
page from the account's PDS), and `?handle=…&legacy=1` (a Blento site that has no `page.atmo`
records yet, converted on read with `migrate()`).

## The format in one screen

Two record types. A site (`page.atmo.site`, primary at the key `self`) holds identity, theme and
navigation and points at its home page. A page (`page.atmo.page`) holds its whole tree inline:

```
page.sections[]            ordered top-level nodes ("sections")
  node { id, kind, content?, layout?, placement?, presentation?, style?,
         label?, fallback?, inputs?, generatedChildren?, children? }
```

| Section kind | Stored as                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------ |
| grid         | container with `page.atmo.layout#grid`; children carry `page.atmo.placement#gridCell`      |
| links        | container with `page.atmo.layout#flow` and link children                                   |
| list         | container with one `inputs` source and `generatedChildren`                                 |
| profile      | leaf with `page.atmo.content#profile`; `side` or `top` on `page.atmo.presentation#profile` |
| text         | leaf with `page.atmo.content#text`                                                         |

Showing a page takes two reads: `site/self`, then the page (or one listing of the site's pages when
there is navigation or a path to resolve).

### NSIDs

Every NSID has exactly three segments, `page.atmo.<name>`, so the whole format has one authority
(`atmo.page`) and needs one `_lexicon.atmo.page` DNS record. Fragments (`#…`) carry the rest.

| Lexicon                                                  | Definitions                                                                                           |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `page.atmo.site`, `page`                                 | the two records                                                                                       |
| `page.atmo.defs`                                         | node, style, fallback, image, inputs, generated children                                              |
| `page.atmo.content`                                      | core content: `#text #link #image #embed #location #recordRef #profile #tile #view`                   |
| `page.atmo.card`                                         | atmo.page cards (optional; a renderer may show the fallback): `#clock #countdown #video #collections` |
| `page.atmo.layout`, `placement`, `presentation`, `theme` | arrangement and look                                                                                  |
| `page.atmo.source`                                       | `#repoRecords #query` and targets; context values `#ownerDid #routeRecord #latestRecord`              |
| `page.atmo.binding`                                      | list item bindings: `#records #documents #items`, each with an optional `view` hint                   |

### Data from other services

- **Atmosphere data** is read with `#repoRecords` (records of a collection) or `#query` (public XRPC,
  for example the Bluesky AppView). A list is a container whose `generatedChildren` binds one input:
  `#records` for repository records, `#items` for an array in a query's output (`path`, for example
  `feed` or `thread.replies`). `view` is a rendering hint for the items (`post`, `profile`, `cover`,
  `compact`, `upcoming`, …), not a type: unknown hints use the renderer's default.
- **One record** is `#recordRef`: a stored URI, the route's record on an item page (`#routeRecord`),
  or the newest record of a collection (`#latestRecord`, for statuses and livestreams).
- **One object from a query** (a GitHub profile, the track playing now) is `content#view` naming an
  input; the renderer picks its rendering by the query's method.
- **Non-Atmosphere APIs** are `#query` sources against the `tools.atmo.api.*` XRPC wrappers
  (`getGithubProfile`, `getGithubContributors`, `getListenbrainzNowPlaying`,
  `getListenbrainzRecentListens`, `getRssFeed`). Host: `https://api.atmo.tools`.
- **Item pages**: `#documents` and `#records` take an explicit `itemPage` (a page whose path has a
  parameter); items link there, else to the record's own URL.

### What a reader does with something it does not know

| Unknown                                  | Reader                                                       |
| ---------------------------------------- | ------------------------------------------------------------ |
| content type                             | shows `fallback` as a link or text card, else omits the node |
| layout                                   | vertical flow in array order                                 |
| placement                                | ignores it; the parent places the node in array order        |
| presentation                             | ignores it; the content renders plainly                      |
| string value (scheme, radius, surface …) | the default documented on the field                          |
| theme `preset`                           | uses the stored values                                       |
| source or binding type                   | the input is unavailable; static content still renders       |
| node `kind`                              | container if it has children, else leaf                      |

Editors keep everything they do not understand.

### Safe link schemes

Renderers navigate only to `https:`, `http:`, `mailto:`, `tel:` and `data:text/vcard` (a contact
card), plus `page.atmo.page` AT URIs where a field allows them. This holds for every link-like URI:
`content#link.uri`, `content#embed.uri`, `fallback.uri` and `navItem.uri`. Anything else is shown
as text, never as a link, a frame or an image source. Frames are built only from a renderer's own
provider allowlist, sandboxed and without a referrer.

## Migration

`migrate(repo)` reads `app.blento.card`, `.section`, `.node`, `.page` and the
`site.standard.publication/blento.self` settings record and returns `{ site, pages, todo, notes,
unmapped }`. A writer stores the pages first and `site/self` last.

- Record keys and node ids are stable: pages get a TID derived from the DID and the legacy page key,
  cards and sections keep their record key as node id, synthesised nodes are `profile` and `grid`.
- `todo` lists what a write step still has to do (details on the `Todo` type):
  - `uploadImage`: an `http(s)` URL, fetched only through an SSRF-guarded image proxy, or a
    non-empty `data:image/(png|jpeg|gif|webp|svg+xml)` URL, decoded locally;
  - `reuploadBlob`: a blob stored with a non-image type (SVGs stored as `application/xml`); the
    bytes are changed so they get a new CID, and the returned blob ref is stored (the node holds no
    blob until then);
  - `resolveHandle`: replace a handle in an AT URI;
  - `uploadDrawing`: upload the SVG rendered from a drawing with `Content-Type: image/svg+xml`; the
    node already holds its CID;
  - `copyVideo`: copy the owner's own Bluesky video into a `card#video`.
- Links, embeds and fallbacks only ever get `https:`, `http:`, `mailto:` or `tel:` URIs (and the
  vCard's `data:text/vcard`). A card whose link has any other scheme is kept as text with a note.
- `notes` lists everything that was not carried over exactly. `unmapped` must be empty.
- Editor-only preferences (`layoutMode`, `editedOn`) and stale link-preview leftovers on non-link
  cards are not carried over.

Every card type has one entry in `cardMappers`. No `app.blento.*` content types are written.

| Legacy cards                                                                   | Become                                                          |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| dino game, tetris                                                              | `content#tile` with a fallback (tile records are placeholders)  |
| clock, countdown (and retired timer), video, ATProto collections               | `page.atmo.card#…`                                              |
| drawing                                                                        | `content#image` (SVG rendered from the strokes), `invertInDark` |
| vCard                                                                          | `content#link` to a `data:text/vcard` URI                       |
| Germ DM                                                                        | `content#link` with `presentation#icon`, `platform: germ`       |
| latest post, Bluesky feed, guestbook, friends                                  | lists over AppView queries (`#items`)                           |
| teal.fm, rocksky, events, RSVPs, margin, npmx likes, Popfeed reviews           | lists over repository records (`#records`)                      |
| status (statusphere mode), bufo, livestream / RPG character, semble collection | `#recordRef` with `#latestRecord` / a stored URI                |
| status (fixed emoji)                                                           | text                                                            |
| Bluesky media                                                                  | an image (to upload) or a link, plus `copyVideo`                |
| GitHub, ListenBrainz now playing / recent, RSS                                 | `tools.atmo.api.*` queries (`content#view` or a list)           |
| Last.fm (4 types, decision 57), roomy chat, retired types                      | link cards                                                      |
| secret image, hero section                                                     | dropped and listed in the dry run (a hero's cards stay)         |
