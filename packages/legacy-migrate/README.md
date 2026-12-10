# @blento/legacy-migrate

Blento's legacy `app.blento.*` records to the `page.atmo` format: `migrate()`, the card mappers
(`cardMappers`, `cardNode`), placeholder tiles (`TILES`, `isPlaceholderTile`) and the drawing
renderer. The format itself (lexicons, types, validation, record checks, builders, routing,
fixtures) is `@atmo-dev/kit/page`; see the kit's `docs/page.md`.

| Path                 | Contents                                                                                                 |
| -------------------- | -------------------------------------------------------------------------------------------------------- |
| `src/migrate.ts`     | `migrate()`: legacy records of one repository in, `site/self` and its pages out. Pure and deterministic. |
| `src/drawing.ts`     | Drawing cards rendered to an SVG with a known CID.                                                       |
| `fixtures/bento/`    | The legacy records of the kit's `bento` fixture (`legacy.json`); a test checks they migrate to it.       |
| `reports/dry-run.md` | The mapping run over the whole November 2026 snapshot.                                                   |

```sh
pnpm check && pnpm test
pnpm dry-run       # mapping over the snapshot; BLENTO_SNAPSHOT=<dir> to point elsewhere
```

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
