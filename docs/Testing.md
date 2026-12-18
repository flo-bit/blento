# Testing

Run commands from the repository root with the pinned pnpm version. If your shell sets
`NODE_OPTIONS=--use-openssl-ca` and HTTPS fails, run with `env -u NODE_OPTIONS`.
Do not disable TLS verification.

## Automated checks

```sh
pnpm install --frozen-lockfile
pnpm check
pnpm test
pnpm lint
pnpm build
```

`pnpm test` runs the workspace's unit and SSR regression tests, not the browser suite.

To test against an unreleased kit, see [kit-local.md](kit-local.md).

## Guest editor in a local browser

No Docker or account needed. Move `apps/web/.dev.vars` and `.dev.vars.e2e` aside first. The guest
config starts a fresh loopback server on port 5199 with the test Wrangler config, v3 enabled and
publishing disabled. Set `E2E_PORT` to another free port if needed.

```sh
pnpm --filter @blento/web exec playwright install chromium
pnpm --filter @blento/web exec playwright test -c playwright.guest.config.ts
```

This includes compact screens, typography, section actions, navigation, live lists, in-place image
cropping, media, story, studio, community and page stickers. Tests use browser-local drafts and
block external HTTP requests. Sticker tests cover drag from the picker, upload, offline cutouts,
a simulated original record and a changed CID. See `docs/creative-sections.md` for local Explore
setup and the remaining signed-in checks. `review-account.spec.ts` uses a fictional owner payload
and intercepted responses for account menus, analytics, sign-out, deletion and Domains. It cannot
write to a PDS or change a registration. This is not a replacement for the OAuth suite below.

## Optional design review

The guest suite also covers card transfers, palette clearance, keyboard viewport changes, section photos and direct resizing. For a visual review of ten complete sites, run these separately from `apps/web` against a guest Vite server already on `127.0.0.1:5199` with v3 enabled and publishing disabled:

```sh
pnpm exec playwright test -c e2e/showcase/playwright.config.ts --workers=1
SHOWCASE_EDIT=tide pnpm exec playwright test -c e2e/showcase/playwright.config.ts --headed
```

The first command writes a local gallery under `../../../../planning/editor-showcase-2026-12-12/` with 1360, 390 and 320px captures. The second opens an editable, disposable browser context. The examples contain fictional copy, original local drawings and, on the journal, offline feed results. No example is seeded in onboarding. These tests demonstrate rendering and editing, not live retrieval or publication.

## Browser tests on a private AT Protocol network

Based on RSVP's Snowglobe setup, but `snowglobe.yml` owns a separate `blentoe2e` network.
No RSVP accounts, databases or production bindings are reused. Requires Docker with Compose,
Node 24, and Chromium:

```sh
pnpm --filter @blento/web exec playwright install chromium
pnpm test:e2e
```

On Linux CI, use `playwright install --with-deps chromium` instead. Snowglobe currently documents
Linux/WSL support; macOS is not officially supported. On Docker Desktop, enable privileged port
mapping so the loopback HTTPS listener can bind port 443. A missing
`/var/run/com.docker.vmnetd.sock` means Docker's privileged-port helper needs setup. The first
run pulls/builds local service images and takes longer.

The test runner starts Blento at **http://127.0.0.1:5187**, apart from normal dev at port 5179.
It refuses to reuse a server already on that port. Move `apps/web/.dev.vars` and
`.dev.vars.e2e` aside first: the suite refuses to load non-test secrets.

Coverage:

- Real OAuth password + consent at the test PDS, callback, authenticated reload, logout and
  signed-out editor access. No injected session cookie or authentication bypass.
- Reuse Blento and edit a seeded text card outside the write allowlist. Check that the local draft survives reload without changing the public page or writing records.
- Select an event date and start/end times; edit time segments with the keyboard. These exercise
  Kit/bits-ui's shared date objects, not just static markup. This test does **not** publish an event.
- Render a map using the real MapLibre worker and a deterministic GeoJSON style. Check pixels
  from the rendered layer, not just the existence of a canvas. External tile requests are replaced.

- `e2e/legacy.spec.ts` checks that a stored native site takes precedence over a local Blento copy.
- `e2e/review-blento.spec.ts` uses the guest config and fictional route data to check account switching, reload, failed imports and fresh starts without a PDS.
- `e2e/v3.spec.ts` covers first publish, migration, editing, multiple pages, appearance,
  conflicts and phone layouts. The allowlisted fixture account is cleared before each test.
  Run `E2E_EDITOR=v3 pnpm exec snowglobe run --app e2e -- pnpm --filter @blento/web exec playwright test e2e/v3.spec.ts`.

- The published site from the index (`e2e/index.spec.ts`, docs/phase-2.md, PR 4), only with
  `E2E_INDEX=1`: the app then gets a local index database (`wrangler.e2e-index.jsonc`). A save in
  the editor shows on `/p/<handle>` at once, and the page is read from the index (a record changed
  on the PDS without `notify` does not show). Run it on its own:
  `E2E_INDEX=1 pnpm exec snowglobe run --app e2e -- pnpm --filter @blento/web exec playwright test e2e/index.spec.ts`.

Every other test gets a fresh account and browser context. The write helper refuses any PDS other than
`main.blentoe2e.local.snowglobe.at`; browser fixtures reject writes to other origins. Node trusts
Snowglobe's CA through `NODE_EXTRA_CA_CERTS` (`snowglobe run`). Only the disposable Chromium
contexts ignore HTTPS certificate errors. Never use `NODE_TLS_REJECT_UNAUTHORIZED=0`.

`wrangler.e2e.jsonc` deliberately has **no** production bindings, app database, scheduled
ingestion or secrets. Public page reads use the test PDS directly. OAuth sessions use a local D1
database (`OAUTH_DB`), the same store as production; login state is kept in memory.
Thus this suite does not cover Contrail ingestion/index freshness, the confidential OAuth client
(production metadata/keyset), or the built Cloudflare Worker's asset delivery.
Keep the production-build/manual checks in [DependencySecurity.md](DependencySecurity.md).
Application page errors fail tests.

The app's normal network defaults remain unchanged. Network settings for local/self-hosted setups:

| Variable                     | Default                                        |
| ---------------------------- | ---------------------------------------------- |
| `PUBLIC_PLC_URL`             | `https://plc.directory`                        |
| `PUBLIC_HANDLE_RESOLVER_URL` | empty; DNS-over-HTTPS + HTTPS well-known       |
| `PUBLIC_DOH_URL`             | `https://mozilla.cloudflare-dns.com/dns-query` |
| `PUBLIC_SIGNUP_PDS_URL`      | existing dev/production signup PDS             |
| `PUBLIC_BSKY_API_URL`        | `https://public.api.bsky.app`                  |
| `PUBLIC_CDN_URL`             | `https://cdn.bsky.app`                         |
| `DEV_OAUTH_PORT`             | `5179`; must match Vite's loopback port        |
| `DEV_WRANGLER_CONFIG`        | adapter's normal Wrangler config               |

For a network without a Bluesky AppView, point `PUBLIC_BSKY_API_URL` at its PDS: unsupported
Bluesky profile queries use Blento's existing `describeRepo` fallback. That yields a minimal
profile; it does not provide feeds or search. The test fixtures don't use image blobs, and their
PDS is not an image CDN.

### Debugging and cleanup

```sh
pnpm e2e:dev             # app on the private network, for manual debugging
pnpm exec snowglobe run --app e2e -- pnpm --filter @blento/web exec playwright test --headed
pnpm --filter @blento/web exec playwright show-report
pnpm e2e:down            # stop this network; keep its disposable accounts
```

Playwright closes its app server and browsers after a run; Docker services remain until
`e2e:down`. Accounts accumulate in the private network; `pnpm exec snowglobe down -v` deletes
**all** of that network's accounts. Do not use it on someone else's network.

Reports, screenshots and failure traces are ignored by Git. Traces can contain disposable login
credentials and session data; don't publish them. Tests default to no retries so flaky failures
are visible. `E2E_PROXY` optionally sets Chromium's proxy for a forwarded Snowglobe; Node's
corresponding proxy must be configured separately (`NODE_USE_ENV_PROXY`, `HTTPS_PROXY`,
`NO_PROXY`). Neither setting changes the PDS allowlist.

If something else holds port 443 on the machine (Tailscale does), `snowglobe up` cannot publish
the network there. The network's own proxy on `127.0.0.1:1080` reaches it all the same: start the
containers without the 443 mapping (a Compose override with `services.nginx.ports: !reset []`),
create the accounts of `snowglobe.yml` by hand if `up` stopped before that step, and run the
suite with `E2E_PROXY=http://127.0.0.1:1080 NODE_USE_ENV_PROXY=1
HTTPS_PROXY=http://127.0.0.1:1080 NO_PROXY=127.0.0.1,localhost`.

## Card corners

`e2e/corners.spec.ts` (guest suite) draws every card renderer in the published shell and in the
editor with offline fixtures (`e2e/fixtures/corners`), across the built-in presets and custom
extremes (no radius with a 3px border, full radius, accent cards), in grid, Card, full-bleed and
paper sections at 1360 and 390px. It fails when a card's inner clip does not follow its outer
radius less its border, when anything painted at a card corner is rounder than that clip, or when
a full-bleed card keeps a border or shadow. `CORNERS_FULL=1` runs every theme and section pair,
`CORNERS_SHOTS=<dir>` writes screenshots and `CORNERS_REPORT=1` logs findings. plyr.fm's metadata
read is stubbed, so its native player is checked in every theme.
`src/lib/page-editor/corner-coverage.test.ts` (in `pnpm test`) fails when a card in the Add menu or
a card view has no fixture in `e2e/fixtures/corners/cards.ts`. New cards: see
[CustomCards](CustomCards.md).

Full-bleed content with a radius of its own (a player surface, a nested panel) should use
`border-radius: var(--card-inner-radius)`, which `view/theme.css` sets on `.card-inner`.
Not covered: live third-party iframes after consent, MapLibre tiles (blocked offline), the
expanded dialogs.

## Card showcase

`pnpm web`, then open `/dev/cards` (an HTTP 404 in a build; the build does not include it). The gallery lists every card the
editor can add, grouped as in the Add menu and searchable, each with an example at its default
size. Open a card to compare every size the editor offers by every Look it has, at their size on a
published page, drawn by the published renderer. The header sets viewport, light or dark, theme
preset, accent and base palette, card colour, example and saved or live data; the URL holds all of
it. Saved examples render offline. Live ("Live from @handle") reads the example's public account
through the card's own browser loader. A pasted link or AT URI goes through the editor's URL
matching and the card points at it; a handle or DID becomes the owner of cards that show the
owner's records. Pasted addresses switch to Live, since nothing is saved for them. The catalog and views are in `lib/gallery` (no route, so a
public gallery can reuse them); the dev controls are in `lib/dev/cards`. Smoke test, from
`apps/web` with `.dev.vars` moved aside: `E2E_PORT=<free port> pnpm exec playwright test -c
playwright.guest.config.ts e2e/dev-cards.spec.ts`.
