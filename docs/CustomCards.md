# Building a card

How to add a card to atmo.page: where it plugs in, what it must handle and how to test it. Paths
are relative to `apps/web/src/lib` unless they start with `apps/`, `packages/` or `e2e/`.

New cards go into the v3 editor (`page-editor`) and the published renderer (`page`, `atmo/view`).
Use `cards/` only for shared settings or existing compatibility hooks. See the [editor and renderer guide](legacy-editor-removal.md).

## Reference: the Atmochi pet

Copy the shape of `atmochiPet`. It is a recent card that is not in Kit's core card pack, so it
touches every extension point a new card needs. Read these files in order:

| Step               | File                                                                | What it does                                                                                                                                                            |
| ------------------ | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Record and data    | `page/cards/atmochi/pet.ts`                                         | Reads the external record field by field and keeps only what the card shows. Pure, no network.                                                                          |
| Stored node        | `page/bridge/kinds.ts` (`kind: 'atmochiPet'`)                       | `parts`: which `page.atmo` node fields the card's settings write (content, presentation, `fallback` for other apps).                                                    |
| Reading a node     | `page/bridge/item.ts` (`toLeaf`, `readNode`)                        | Turns a stored node back into the card's legacy `cardType` and `cardData`, for the page and the editor. Anything it does not recognise keeps rendering as its fallback. |
| Editor type        | `page-editor/atmochi.ts`                                            | The `CoreCardType`: `match`, `read`, `write`, `size`, `defaultColor`, `create`. Cards in Kit's core pack get this from `coreCardTypes` instead.                         |
| Chooser entry      | `page-editor/registry.ts` (`SPECS`, `cardTypes`)                    | Name, icon, group and search words in the Add menu. `sections` restricts where it can be added (see the repo `AGENTS.md`).                                              |
| Editor wiring      | `page-editor/editor.svelte.ts` (`typeOf`, `addElement`)             | Only needed for a type outside the core pack: match it before `matchCoreCard` and build its first node.                                                                 |
| Loading            | `page/cards/loads.ts` (`atmochiPet`)                                | One `load` for server and browser, through the page's `SourceReader`. Never `fetch` directly.                                                                           |
| Server render      | `atmo/cards.server.ts` (`ADAPTERS.atmochiPet`)                      | Calls the load while the page is rendered, so stored HTML has the data.                                                                                                 |
| View               | `page/cards/atmochi/AtmochiView.svelte`                             | The card's inside. Gets `data.settings`, `data.loaded`, `editing` and the host (`getPageHost()`); reads live with `useLive` when the render had nothing.                |
| View registration  | `page/cards/views.ts` (`VIEWS`, `LAZY_VIEWS`, `LOADED_KEYS`)        | Eager view for SSR, lazy view for the registry, and where its loaded data sits. `cards.test.ts` checks `VIEWS` and `LAZY_VIEWS` match.                                  |
| Cache              | `atmo/store/render.ts` (`RENDER_VERSION`)                           | Bumped with a line saying what changed (version 19 added Atmochi pets).                                                                                                 |
| Tests              | `page/cards/atmochi/atmochi.test.ts`, `page-editor/atmochi.test.ts` | Record checks, load without global `fetch`, node round trip, view states, and add → resize → undo → publish → read back.                                                |
| Corners and themes | `apps/web/e2e/fixtures/corners/cards.ts`                            | A realistic offline fixture so the corner matrix draws it in every theme (`atmochiPet` there).                                                                          |

For a card whose settings Kit's core pack already models (most link, embed and record cards), skip
`page-editor/<card>.ts` and the `editor.svelte.ts` wiring; add the `SPECS` entry and the view.
`vcard` (`page/cards/vcard/`) is a smaller example of that path, `guestbook` of a list with paging
and a reader, `plyr` of a player that reads metadata on show and plays only on a press.

### Live lists

For an updating stream of posts or links, start with `page/feed.ts`, not a new card type.
`withFeed` writes the existing `style.feed` composition and keeps the first source as an ordinary
`generatedChildren` list. A card, list row and whole section use that same node. The placement
controls its size, not what it reads. Keep source filters on `FeedSource` and presentation on
`Feed`. Loading a page must not convert a legacy list.

- Use `feedList` to build an approved input. Share filtering, merging, ordering and limits in
  `page/resolve-feed.ts`. `atmo/view.server.ts` supplies page-local links and defers the clock cut
  for events; `page-editor/live.ts` uses public browser reads and skips implicit guest sources.
- Register discovery in `page-editor/ui/Chooser.svelte` and `LiveChoices.svelte`, configuration in
  `FeedSettings.svelte`, and render the result in `atmo/view/List.svelte`. Never put preview
  results into page records. Only mix sources that have compatible entries and dates.
- Exercise saved and published data in `page-editor/feed-preview.test.ts` and the picker, draft
  and Preview in `e2e/review-live.spec.ts` with the guest Playwright config. Set `LIVE_SHOTS` to
  a directory outside the checkout to capture the browser examples.

### Settings and looks

- Card settings still come from the legacy definition in `cards/<group>/<Card>/index.ts`
  (`settingsComponent`, `creationModalComponent`, `allowSetColor`, `canHaveLabel`), read by
  `page-editor/ui/CardFields.svelte` and `page-editor/canvas/controls.ts`. Build settings panels
  from `cards/_settings` so they match the others.
- Alternative appearances are Looks: add choices to `CHOICES` in `page/look.ts` and read
  `settings.look` in the view. `look-glyphs.test.ts` requires a distinct glyph per choice.
- For a different look per section, read `section.kind` or `section.compact` from the view's
  props (`ViewProps` in `page/cards/views.ts`); `BigSocialView.svelte` does.
- Embeds: add the frame origin to `FRAME_ORIGINS` in `page/embeds.ts` and `FRAME_HOSTS` in
  `helpers/csp.ts`, and validate `src` with `safeEmbedSrc` or `frameSrc`.

## Checklist

Go through this before opening the PR. Each line is something a card has shipped without.

**Shell and shape**

- [ ] The card draws only its inside. `.card` and `.card-inner` (theme, border, shadow, clip) come
      from `atmo/view/theme.css`; do not add a second background, border or shadow around the
      whole card.
- [ ] Anything that reaches a card corner (full-bleed media, a player surface, a nested panel) uses
      `border-radius: var(--card-inner-radius)` or no radius. Inset content may have its own.
- [ ] Expanded media fills the dialog; see [Expanding visual cards](#expanding-visual-cards).

**Theme**

- [ ] Colors come from the theme: `base-*` and `accent-*` utilities or `currentColor`, never fixed
      grays or hex values for text and surfaces. Brand colors only for brand marks.
- [ ] Fonts inherit (`--theme-font-body`, `--theme-font-heading`); do not set a font family.
- [ ] Readable in light, `dark:` and `accent:` (colored card), and on `transparent` cards with no
      surface behind them. Do not key styles to a preset name; future themes must keep working.

**Size and content**

- [ ] Works from the smallest allowed size (`size.wide.min`) to a full-width card, at 390 and 1360
      px. Measure the card (`bind:clientWidth`, `@container`), not the window.
- [ ] Long names, long words, many items, no items and missing images: truncate, clamp, wrap
      (`wrap-anywhere`) or page. Content never overflows the card.

**Interaction**

- [ ] Native buttons and links with accessible names; visible `:focus-visible`; Kit controls for
      dialogs and menus. Touch targets at least 24 px.
- [ ] Gestures have a tap or keyboard equivalent and leave page scroll alone (`touch-action`).
- [ ] Motion respects `prefers-reduced-motion`, and animation stops off screen and in hidden tabs
      (see `AtmochiView.svelte`: `IntersectionObserver`, `visibilitychange`).

**Editor, Preview and published page**

- [ ] With `editing`, the card is inert: no navigation, autoplay, timers or writes. The canvas
      already disables pointer events on the card (`page-editor/canvas/Leaf.svelte`).
- [ ] Preview and the published page behave the same. Check the guest editor at `/edit/try`.
- [ ] Every listener, timer, observer, `requestAnimationFrame`, object URL and player is released
      when the card unmounts or its source changes.

**Network, consent and states**

- [ ] Server render and browser use the same `load` through `SourceReader`; no global `fetch`,
      `Date.now()` or `Math.random()` while rendering (ESLint enforces this in `page/`).
- [ ] Third-party frames wait for a click (`EmbedGate.svelte`). A native player may read public
      metadata when shown but loads no media and plays nothing before a press (`PlyrView.svelte`).
- [ ] Loading, empty, unavailable and invalid-record states each render something deliberate. The
      owner may get a hint (`host.isOwner`, `host.canEdit`); visitors get neutral copy.
- [ ] Every value from a record or API is checked before use (`safeHref`, `safeSrc`, `cssUrl`).

**Records and data**

- [ ] The stored node is valid `page.atmo` (`validateRecord`) with a `fallback` other apps can show.
- [ ] Old records, unknown fields and other apps' nodes still read and are kept as stored. Record
      numbers are integers. Blobs keep their CID, MIME type and size.
- [ ] A round-trip test: create → edit → save → read back as the page reads it
      (`page-editor/atmochi.test.ts`). If legacy cards of this type exist, a migration case in
      `packages/legacy-migrate/src/migrate.test.ts`.

**Cache and output**

- [ ] If stored HTML changes, run `pnpm test:update`, inspect the diff and bump `RENDER_VERSION`
      in `atmo/store/render.ts` with a line describing the change.

**Fixtures and checks**

- [ ] A realistic, offline fixture in `apps/web/e2e/fixtures/corners/cards.ts` (real-looking names,
      several items, an image from `apps/web/static/home`). `page-editor/corner-coverage.test.ts`
      fails in `pnpm test` while an addable card or card view has none. If the view takes loaded
      data under a key, add the key to `LOADED_KEYS`; the published fixture page reads it from there.
- [ ] Run the corner matrix (below) and fix every finding for the new card.
- [ ] Look at the card in the showcase (`pnpm web`, then `/dev/cards?card=<type>`): every size and
      Look, light and dark, each built-in design and card colour, phone and desktop width, with
      `pointer: coarse` emulated. Then check it in the editor at `/edit/try`. See
      [Card showcase](Testing.md#card-showcase).

## Tests to run

From the repository root:

```sh
pnpm check
pnpm test
pnpm lint
pnpm build
```

Card-specific checks, from `apps/web` (move `.dev.vars` and `.dev.vars.e2e` aside first, see
[Testing](Testing.md#guest-editor-in-a-local-browser)):

```sh
pnpm exec playwright test -c playwright.guest.config.ts e2e/corners.spec.ts
CORNERS_FULL=1 CORNERS_SHOTS=/tmp/corners pnpm exec playwright test -c playwright.guest.config.ts e2e/corners.spec.ts
```

The first runs the default theme and section subset, published and in the editor. The second runs
every theme and section pair and writes screenshots to look through. See
[Card corners](Testing.md#card-corners) for what it checks and its other options.

## Expanding visual cards

Expand the content itself. A map should feel like a larger map, not a map card inside a second white box.

- For maps, photos, video, music and cinematic film reviews, let the artwork or player fill the dialog edge to edge. Use one outer radius, no inset frame and no duplicate title bar. Full bleed means the edges of the dialog, not necessarily the whole screen.
- Keep important content visible. Anchor a map crop to its pin. For vinyl, let the blurred backdrop fill the dialog and keep the whole sleeve visible. Keep controls, attribution and the close button readable over any artwork.
- Keep the accessible dialog title, keyboard dismissal, focus return and page scroll position. Preserve the current photo, track and playback position. On phones, fit the main controls within the visible viewport. Scroll a long track list or article rather than clipping content.
- Use a regular padded dialog for text-first readers, settings and forms. Reuse Kit's dialog behavior in both cases.

## Legacy cards (`src/lib/cards`)

`CardDefinitionsByType` supplies settings and sizing, and a fallback view only for types not yet in `VIEWS`. Never register a second renderer or loader for a native card.
