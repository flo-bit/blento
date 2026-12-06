# @blento/atmo-page

The `page.atmo` website format, phase 1: draft v1 lexicons, four fixture sites, a static reader and
the migration mapping from today's `app.blento.*` records. Nothing here is published, and the app
(`apps/web`) does not use it yet.

## What is here

| Folder                 | Contents                                                                                                 |
| ---------------------- | -------------------------------------------------------------------------------------------------------- |
| `lexicons/page/atmo/`  | The portable format: `page.atmo.site`, `page.atmo.page` and their shared definitions.                    |
| `lexicons/app/blento/` | Blento-only content types, `app.blento.content.*`, one per card. Generated from `src/extensions.ts`.     |
| `src/lexicons/`        | TypeScript types and runtime schemas generated with `@atcute/lex-cli`.                                   |
| `src/validate.ts`      | `validateRecord()` for Node and the browser: lexicon validation plus the rules a lexicon cannot express. |
| `src/migrate.ts`       | `migrate()`: legacy records of one repository in, `site/self` and its pages out. Pure and deterministic. |
| `fixtures/`            | Bento (a real site, converted), Linktree, Sections page, Multipage. One `bundle.json` each.              |
| `reader/`              | A static reader without a framework. Renders the fixtures, or a live account by handle.                  |
| `reports/dry-run.md`   | The mapping run over the whole November 2026 snapshot.                                                   |

## Commands

```sh
pnpm generate      # extension lexicons from src/extensions.ts, then types from all lexicons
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

## Migration

`migrate(repo)` reads `app.blento.card`, `.section`, `.node`, `.page` and the
`site.standard.publication/blento.self` settings record and returns `{ site, pages, todo, notes,
unmapped }`. A writer stores the pages first and `site/self` last.

- Record keys and node ids are stable: pages get a TID derived from the DID and the legacy page key,
  cards and sections keep their record key as node id, synthesised nodes are `profile` and `grid`.
- `todo` lists what a write step still has to do: upload an external image (`uploadImage`), upload a
  blob again with an image type (`reuploadBlob`), replace a handle in an AT URI (`resolveHandle`).
- `notes` lists everything that was not carried over exactly. `unmapped` must be empty.
- Editor-only preferences (`layoutMode`, `editedOn`) and stale link-preview leftovers on non-link
  cards are not carried over.

Every card type has one entry in `cardMappers`: core content, a record reference, a list, an
`app.blento.content.*` type with `inputs` and a fallback, or (for retired types) a link card.
