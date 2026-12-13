# Differential render harness

**The keystone de-risk for the rewrite.** Diff the new view output against the _current live site_
across all ~1000 real sites. Production is the oracle. See `../../../../blento-v2-plan.md` §9.

Covers the **view side only**. Editor behavior (drag/collision/undo/save), OAuth, and write/migration
paths are tested separately via Playwright (`apps/web/tests`) + Vitest.

## Pipeline (to build in Phase 1 — before serious generation)

1. **`snapshot.ts`** — enumerate live site identifiers (DIDs/handles) and fetch rendered HTML from
   `DIFF_LIVE_ORIGIN` for each. Save to `diff-snapshots/<id>.html` (+ the raw upstream data
   responses per site, so renders are reproducible).
2. **`freeze.ts`** — record/replay the upstream data (bluesky posts, events, external APIs) so the
   diff compares _rendering_, not live data drift. Feed identical frozen data into old + new renders.
3. **`diff.ts`** — render the same data through the new app and compare:
   - **Primary gate: structural/semantic DOM diff** — normalize then compare elements, text, hrefs,
     img srcs, order, ARIA. Robust to class changes (we drop Tailwind) and font/AA noise.
   - **Optional: pixel diff** behind a "compatibility theme" — only if we decide the view must be
     pixel-identical. Default: structural-first, accept intended visual drift.
4. **`report.ts`** — per-site pass/fail + a divergence summary. This is the objective gate for the
   one-night generation and the permanent regression net.

## Open decision (plan §12)

Structural-faithful (DOM diff is the gate — recommended) vs visually-identical (build the compat
theme + pixel diff). Given the de-Tailwind, recommend structural-first.

## Modules

- **`normalize.ts`** ✓ — HTML → canonical structural tree. Drops class/style/id/whitespace/comments,
  keeps semantic attrs (href/src/alt/role/aria/…), treats `<svg>` as an opaque leaf. This is what
  makes the diff robust to the de-Tailwind class churn.
- **`diff.ts`** ✓ — position-aligned structural diff → `Divergence[]` (tag/text/attr/missing/extra).
  ⚠️ Known limitation (found by running it): it stops descending at a tag mismatch, so when the two
  DOMs are shaped differently (v2's page shell vs v1's) it UNDER-reports — a top-level wrapper
  mismatch masks everything inside. Use `content.ts` while structures differ; use this once they converge.
- **`content.ts`** ✓ — structure-INDEPENDENT fidelity diff: compares the _set_ of links/images/text
  anchors, answering "what content did the new render drop or add?" regardless of markup. This is the
  primary gate during the rewrite. CLI: `… content <liveDir> <newDir>`.
- **`sites.ts`** ✓ — enumerate live sites via the production contrail XRPC
  (`app.blento.card.listRecords` cross-actor, recency-sorted, paginated). `MAX_SITES` env caps it.
- **`snapshot.ts`** ✓ — fetch each site's HTML from `DIFF_LIVE_ORIGIN`, save `diff-snapshots/<did>.html`
  - a `manifest.json`. **Run after the open v1 PRs merge** so new cards are in the oracle.
- **`compare.ts`** ✓ — single-file CLI: `pnpm --filter @blento/diff-harness compare <live.html> <new.html>`.
- **`report.ts`** ✓ — batch CLI: `… report <liveDir> <newDir>` → per-site divergence summary,
  worst-first; exit 1 if any site diverges or is missing. The pass/fail gate for the view side.
- **`normalize.test.ts`** ✓ — proves class/style/whitespace/svg-internal changes are ignored while
  href/text/structure changes are flagged. `pnpm --filter @blento/diff-harness test` (4/4).
- **`freeze.ts`** ⧗ — stub. Record/replay upstream data so the diff compares rendering, not bluesky/
  event drift. Design is decided; implementation waits on the v2 data loaders (Phase 5/7).

## Workflow

```
pnpm --filter @blento/diff-harness sites      # enumerate (MAX_SITES=N to cap)
pnpm --filter @blento/diff-harness snapshot   # capture live oracle -> diff-snapshots/
# … render v2 for the same sites into another dir (Phase 5) …
pnpm --filter @blento/diff-harness report diff-snapshots <v2-render-dir>
```

## Status

Real and validated end-to-end against production (snapshot→normalize→diff): a self-compare of 5 live
sites reports 0 divergences, and an injected change is caught. Remaining: `freeze` (needs v2 loaders)
and wiring the v2 render output as the `report` "new" side. `diff-snapshots/` is git-ignored.

## Parity checks (atmo.page)

Three checks guard published sites. Each answers a different question:

| Check                                                      | Question                                                        | Compares                                                   | When                                                        |
| ---------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------- |
| **Release** (`live-parity.ts`, default)                    | Does the candidate render the 166 sample sites like production? | a local build or preview URL against `https://atmo.page`   | only on explicit request                                    |
| **Archive** (`live-parity.ts --archive`)                   | Is everything Blento showed still there?                        | atmo.page against the blento.app archive, content only     | after content-affecting changes; any time after the cutover |
| **blento.app** (`live-parity.ts --old https://blento.app`) | Same, against the live old app                                  | atmo.page against `https://blento.app`, content and visual | while blento.app is up (until the cutover 301)              |
| **Fixture baselines** (`apps/web/baselines`)               | Did any pixel of the fixture pages change?                      | the build against committed screenshots, no live data      | every PR, in CI                                             |

### Two verdicts

Every live check reports two verdicts per site, and both must pass:

- **Content** (`content-compare.ts`): every card, its text (and a hash of all of it, past the
  4,000 characters kept), link targets, image sources (by blob CID or normalised URL), embeds and
  list items, the order of the cards, which section each is in, the profile, navigation and footer
  links. Strict: a loss is a regression whatever the look. Deliberate visual changes never touch
  it. Live cards may show other values, but not lose their content: when a card's links, images,
  embeds or list items end up empty, or lose more than half (at least 3), it is a regression.
  Exceptions: a single-item card (latest post, status) that shows another item, and images the
  new render requested that the network did not deliver (recorded in the page as they fail).
- **Visual** (`visual-compare.ts`): positions, sizes, 19 computed styles of every element, and a
  pixel diff split per card. Deliberate changes show here and pass only through an accepted change.

Each finding is one of: **regression**, **index** (the two indexes hold different versions of
the site's cards, page.atmo records or profile, compared by CID; a local candidate's index is a
snapshot, so `--fresh-index` or a rerun later clears it; does not fail the check), **accepted** (a rule in `accepted-changes.json`), **expected** (a decided
difference from blento.app, only in the archive and blento.app modes), **live** (a card whose data
changes between loads: feeds, plays, clocks…).

### Deploy check (release mode)

Run either long comparison only on explicit request, not as part of a routine deployment.

```sh
pnpm deploy-check            # fast: 1440 px light, all sites, ~25 min
pnpm deploy-check --full     # 1440 and 390 px, light and dark, ~50 min
```

Builds the checked-out commit, serves it with `wrangler dev --env atmo-page --local` on
`127.0.0.1:8840` (a local D1 index, built from Alluvium on first use; `--fresh-index` rebuilds
it), and compares it with `https://atmo.page`, both sides loaded at the same moment. Exits 1 on a
content or visual regression. Other options: `--new <preview URL>` (skip the local build),
`--sites a,b`, `--port`, `--out`, `--accepted <file>`.

The page store is off for the candidate (`--var PAGE_STORE:`): the local KV `PAGES` may hold
copies rendered by an earlier build, whose `_app/immutable/*` files 404 on this one.
`--page-store` serves from the store: it empties the local `PAGES` and `RENDER_DB`, then renders
the checked sites with this build before comparing. `--fresh-index` works as before (it moves
the whole local KV aside, store included).

The same by hand: `pnpm --filter @blento/diff-harness live-parity --new <candidate> [--fast]`.

Output: `live-parity-runs/<time>-<mode>/report.md` (both verdict lines first, then regressions),
`results.json`, old/new/diff screenshots in `shots/` for sites with visual findings.

### Accepting a visual change

A PR that changes the look on purpose adds one rule per change to
[`accepted-changes.json`](accepted-changes.json):

```json
{
	"id": "footer-at-page-bottom",
	"pr": 401,
	"why": "The 'made with blento / Imprint · Privacy' footer moves from under the profile to the bottom of the page.",
	"selector": "div:has(> div > a[href$='/imprint'])",
	"properties": ["presence", "size", "padding-top", "pixels", "height"],
	"sites": "*"
}
```

- `selector` (CSS, matched on both renders; covers the element and its descendants) and/or
  `cardTypes` (legacy card types, e.g. `["link", "image"]`): what may change.
- `properties`: computed style names from the snapshot (`border-radius`, `color`, `padding-top`…)
  and `tag`, `size`, `rect` (a card's position), `height` (page height), `pixels`, `presence`
  (elements may appear or disappear), `class` (`<html>` classes), or `*`.
- `sites`: `"*"` or a list of handles/DIDs; `views` (optional): `desktop-light`, `phone-dark`…
- `pr` and `why` are required. The file is validated on load (`parity.test.ts` checks it too).

A rule explains only what it matched on that page: the elements its selector matched, or the
cards of its `cardTypes`. Cards that start below a matched element (or below a card the rule
accepted a move of) may move with it, and the page height may change; any other move, and the
pixels of any card that did not move by a rule, stay regressions. Content is never accepted: a rule
cannot excuse a lost link or card. `properties: ["*"]` with `sites: "*"` is refused.

Remove a rule once its change is in production: the report lists rules that matched nothing, and
`deploy-check` fails on them (`--fail-unused`).

### Archive mode (after the cutover)

`/Users/florian/1-projects/11-atproto/01-blento/parity-archive/blento-app-2026-12-09/` holds
blento.app's rendering of the 166 sites, taken on 9 Dec 2026 before the cutover (README there).

```sh
pnpm --filter @blento/diff-harness live-parity --new https://atmo.page \
  --archive /Users/florian/1-projects/11-atproto/01-blento/parity-archive/blento-app-2026-12-09
```

Content only (the archive's visuals are blento.app's look, which atmo.page leaves on purpose).
Loads only the new side. The decided differences apply (secret images gone, Last.fm and retired
types become link cards, unknown types, hero sections, empty friends and RSS cards, cards moving up into a dropped card's place). Content only atmo.page has is listed as
expected ("added since blento.app"): the check is about losses. Live cards are compared against
their December data, so feeds and plays show as **live**, not as a failure, unless a category
empties or more than halves.

A new archive of any origin: `pnpm --filter @blento/diff-harness archive --out <dir>
[--origin https://blento.app] [--parallel 2] [--resume]`.

### blento.app mode

`… live-parity --new https://atmo.page --old https://blento.app [--fast]`: both verdicts, with
the decided differences of the rewrite (`rules.ts`). Use it while blento.app still serves sites;
after the cutover use the archive.

### Fixture baselines

See [`apps/web/baselines/README.md`](../../apps/web/baselines/README.md): `node baselines/run.mjs`
compares, `--update` accepts the current rendering; CI runs them on every PR.

### Files

- `capture.ts`: loading a page until it settles, the content and visual snapshots, screenshots.
- `content-compare.ts`, `visual-compare.ts`: the two verdicts. `rules.ts`: decided differences,
  live card types, index lag, accepted changes.
- `live-parity.ts`: the runner. `deploy-check.ts`: build, serve, run. `archive.ts`: capture an origin.
- `live-parity-sites.json`: the sample (regenerate from a local index D1 with
  `pnpm --filter @blento/diff-harness live-parity:sites --db <d1.sqlite>`).
