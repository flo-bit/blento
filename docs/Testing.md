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
- Edit a seeded text card, save through Blento's remote function, inspect the actual PDS record,
  then reload both editor and public page. This covers legacy card storage.
- Select an event date and start/end times; edit time segments with the keyboard. These exercise
  Kit/bits-ui's shared date objects, not just static markup. This test does **not** publish an event.
- Render a map using the real MapLibre worker and a deterministic GeoJSON style. Check pixels
  from the rendered layer, not just the existence of a canvas. External tile requests are replaced.

- The page.atmo editor and write path (`e2e/atmo.spec.ts`; docs/phase-2.md, PRs 6 and 7), for the
  one fixture account on the allowlist (`atmoeditor` in `snowglobe.yml`, records cleared before
  each test):
  - a legacy site with every kind of write-step task (an external icon, a drawing, an SVG stored
    as XML, a handle in an AT URI, the owner's video) and hostile content (a `javascript:` link,
    SVGs with script) is edited and saved; `page.atmo.site/self` and the page are read back from
    the PDS, the blobs are fetched to check their type, the legacy records are compared before
    and after, and the public page is compared before (converted) and after (stored) with the
    parity snapshot;
  - a second save, which writes only the page; a stale editor, which is refused (`swapRecord`);
  - a save whose `site/self` write fails: the site stays on its legacy records, a repeat
    completes it on the same page key;
  - a stored site with unknown nodes and an unknown section: drag, size, colour, a card setting,
    a caption, delete and add, then the record is checked field by field;
  - an account without records saves its first page as `page.atmo`;
  - an account that is not on the list keeps the legacy editor and legacy saves (as does every
    other test in the suite, which runs with the flags on).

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
