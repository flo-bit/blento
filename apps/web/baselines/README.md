# Fixture baselines

Screenshots of the fixture sites (`packages/atmo-page/fixtures`, served by
`scripts/fixture-pds.ts`) in every theme preset, compared pixel for pixel with the committed
ones in `screenshots/`. They catch any change in how a page looks, with nothing live in the way.

| Pages (7)                                                       | Presets (4)                             | Views                                                             |
| --------------------------------------------------------------- | --------------------------------------- | ----------------------------------------------------------------- |
| Bento, Links, Sections, Multipage home, `/about`, `/blog`, post | classic-1, minimal-1, playful-1, mono-1 | 1440 and 390 px; light and dark where the site follows the system |

Links (always light) and Sections (always dark) have a fixed scheme, so they are taken once per
width: 96 screenshots.

## Run

From `apps/web`, with Docker running:

```sh
node baselines/run.mjs                 # compare; fails on any changed pixel
node baselines/run.mjs --update        # accept: rewrite screenshots/ from the current rendering
node baselines/run.mjs -g "bento"      # a subset (Playwright's --grep)
```

The browser runs in Playwright's Docker image (`linux/arm64`), the same on a Mac with Apple
silicon and in CI (`.github/workflows/baselines.yml`, `ubuntu-24.04-arm`), so fonts and rendering
match. CI runs them on every push to `main`, and on PRs that touch what renders a page (`apps/web/src`,
the baselines, the fixture server, `packages/atmo-*`, `packages/sources`, the lockfile). A full run takes 15–25 minutes, most of it `vite dev` compiling on the first loads.
Differences land in `test-results/baselines/` (expected, actual and diff per screenshot) and in
the HTML report (`pnpm exec playwright show-report playwright-report/baselines`).

## Accepting a change

A PR that changes the look on purpose updates the baselines in the same PR:

1. `node baselines/run.mjs` and look at the diffs: only the intended change may show.
2. `node baselines/run.mjs --update`, commit `screenshots/`. Reviewers see the before and after
   images in the PR's file view.

## What keeps them stable

- **No live data.** The app reads only the fixture network: PLC, handle resolver, AppView and
  image CDN point at `fixture-pds.ts` (`server.mjs`). Every other request from the server goes
  through a proxy that refuses connections, so API cards show their stored fallback. In the
  browser, everything outside the app and the fixture server is blocked; outside images become a
  grey square.
- **Fixed clock**: 2026-12-01 12:00 UTC (`page.clock`), so the clock and countdown cards and
  relative dates never move. Time zone UTC, locale en-US.
- Animations and the caret off, reduced motion. No WebGL: canvases, iframes and videos are
  masked (drawn by third parties, not by the renderer). Map cards are masked whole; the test checks
  instead that each is on the page, with its size and label.
- `?preset=<id>` (`THEME_PREVIEW=1`) renders a page in another preset with the site's colours.
