# Deploying the `atmo-page` Worker

Runbook for the first deploy of `atmo.page` (plan: `docs/phase-2.md`, "The atmo-page Worker").
All commands run from `apps/web` unless noted. `wrangler` means `pnpm exec wrangler`.

## What exists (created 2026-12-06)

Account `242f122ad08028a25d5429e2b81dbe18`. Nothing is shared with `blento`.

| Binding           | Kind             | Name                        | Id                                                 |
| ----------------- | ---------------- | --------------------------- | -------------------------------------------------- |
| `DB`              | D1 (WEUR)        | `atmo-page`                 | `d2697f66-30c5-458a-aee0-a56ccb9ae0b5`             |
| `OAUTH_DB`        | D1 (WEUR)        | `atmo-page-oauth`           | `36c877ce-d5ca-42be-958b-bda4fc1ae7e9`             |
| `SUBDOMAINS_DB`   | D1 (WEUR)        | `atmo-page-subdomains`      | `48bdc504-c0b1-4654-86a3-ca3941c7e9d3`             |
| `USER_DATA_CACHE` | KV               | `atmo-page-USER_DATA_CACHE` | `092d968376d7483ca5437bb132c0b685`                 |
| `CUSTOM_DOMAINS`  | KV               | `atmo-page-CUSTOM_DOMAINS`  | `7ec18281c8c74638910b0a0808180313`                 |
| `OAUTH_STATES`    | KV               | `atmo-page-OAUTH_STATES`    | `f6f894ba64664258bfa1606f676de53b`                 |
| `OG_IMAGES`       | R2 (Standard)    | `atmo-page-og-images`       | lifecycle from `docs/cloudflare-og-lifecycle.json` |
| `ANALYTICS`       | Analytics Engine | `atmo_page_pageviews`       | created on first write                             |

Applied:

- `atmo-page-oauth`: `migrations/oauth/0001_oauth_sessions.sql`.
- `atmo-page-subdomains`: `0001_subdomains.sql` from #367 (`flo-bit/subdomains`), recorded in
  `d1_migrations`, so `migrations apply` after #367 merges is a no-op.
- `atmo-page`: `scripts/cost-guardrails.sql` (screenshot budget tables) and the Contrail index from
  Alluvium (below).

Not bound on purpose: `OAUTH_SESSIONS` (sessions live in `OAUTH_DB`; Wrangler warns, intended).
No Durable Objects, rate-limit bindings, queues or services exist in `blento` either.

Same as `blento` through inheritance (checked with Wrangler's config reader): `workers_dev` and
`preview_urls` off, `limits.cpu_ms` 5000, observability (10 % logs, no traces), compatibility
date and flags, assets. Set in the env: `version_metadata`, `triggers.crons` (`*/5 * * * *`),
routes, vars.

### Index

`contrail backfill --alluvium --remote --env atmo-page`, Alluvium snapshot `137839665`
(built 2026-12-06T22:08Z), live cursor `1796594529324741` (22:02:09Z, five minutes before the
snapshot).

| Collection                                                                 | Index  | Alluvium `/collections` | `blento-v3` (for reference) |
| -------------------------------------------------------------------------- | ------ | ----------------------- | --------------------------- |
| `app.blento.card`                                                          | 13,138 | 13,138                  | 13,431                      |
| `app.blento.section`                                                       | 1,331  | 1,331                   | 1,373                       |
| `app.blento.page`                                                          | 307    | 307                     | 320                         |
| `app.blento.node`                                                          | 27     | 27                      | 41                          |
| profiles (`app.bsky.actor.profile`, `site.standard.publication`, pronouns) | 0      | not loaded              | 7,596 / 3,148 / 671         |

Profiles and identities are not part of an Alluvium bootstrap. Contrail fetches them on the first
query that needs them (`resolveProfiles`), so the first view of each site is slower once.
The index matches Alluvium exactly. `blento-v3` holds 2–3 % more records; the difference was not
investigated (likely PDS backfills and records Alluvium does not export).

**The index goes stale until the Worker runs.** The first cron continues from the live cursor via
Jetstream, which keeps about a day of history. If the first deploy is more than ~20 hours after
the backfill, rebuild the index right before deploying:

```sh
wrangler d1 create atmo-page-g<yyyymmdd> --location weur   # put the id into env.atmo-page DB
wrangler d1 execute atmo-page-g<yyyymmdd> --remote --env atmo-page --file scripts/cost-guardrails.sql
pnpm exec contrail backfill --alluvium --remote --env atmo-page
```

(Rerunning the backfill on a loaded database does nothing: "already loaded".)

Check before deploying (the live cursor is in microseconds):

```sh
wrangler d1 execute atmo-page --remote --env atmo-page \
  --command "SELECT datetime(time_us/1000000,'unixepoch') FROM cursor"   # older than ~20 h: rebuild
```

### Secrets

Generated for the client `https://atmo.page`, not blento's:
`/Users/florian/1-projects/11-atproto/01-blento/.secrets/atmo-page.env` and
`atmo-page.secrets.json` (mode 600, outside the repo): `COOKIE_SECRET` (`atproto-oauth secret`),
`CLIENT_ASSERTION_KEY` (`atproto-oauth keygen`, ES256, kid `main-key`), `CRON_SECRET`
(`openssl rand -hex 32`). Not set: `wrangler secret put` on a missing Worker creates it.

Values only Florian has (the `blento` Worker has them; reuse or create new ones):

| Secret                  | Used by                                                       | Without it                 |
| ----------------------- | ------------------------------------------------------------- | -------------------------- |
| `CLOUDFLARE_ACCOUNT_ID` | OG screenshots (Browser Rendering), analytics query           | No new OG images; no stats |
| `CLOUDFLARE_API_TOKEN`  | same (Browser Rendering + Analytics Engine read)              | same                       |
| `LASTFM_API_KEY`        | Last.fm card                                                  | Card shows nothing         |
| `GITHUB_TOKEN`          | set on `blento`, read by no code on `main` or `blento-stable` | nothing                    |
| `PUBLIC_MAPBOX_TOKEN`   | set on `blento`, read by no code (maps use OpenFreeMap)       | nothing                    |

The stats panel reads the dataset named by the var `ANALYTICS_DATASET` (`atmo_page_pageviews`
here; `blento_pageviews` when unset).

## Before the first deploy

1. **Merge order.** #371 (render, this environment) and #367 (subdomains) both target `main` and
   conflict in `src/routes/[[actor=actor]]/(pages)/+layout.server.ts`. Merge #371, then rebase
   #367 on it; in that rebase `servesSiteAtRoot()` (`src/lib/atmo/host.ts`) must use #367's
   `siteHost()` so `<name>.atmo.page` serves its site at `/`. This branch (real ids) goes into
   #371 or on top of it. #370 (homepage) is independent, see the open decisions.
2. **Scopes.** Done: `page.atmo.site` and `page.atmo.page` are requested at sign-in
   (`consentOnlyCollections` in `src/lib/atproto/settings.ts`), not yet in `writableCollections`.
3. **Analytics dataset:** done (`ANALYTICS_DATASET`).
4. **Index fresh** (above), if more than ~20 hours passed.
5. `pnpm check`, `pnpm test`, `pnpm lint`, `pnpm build`, then
   `wrangler deploy --env atmo-page --dry-run`: every binding shows a real id.
6. Since PR 4 the index holds `page.atmo.*` too: see "`page.atmo.*` in the index".

## Optional: published-site comparison

Run this long comparison only when Florian explicitly asks for it. It is not a deployment gate.
For a normal release, test the affected flows and smoke-test production. For a homepage-only
change, check the homepage, sign-in entry and guest editor on desktop and phone.

When requested, run from the repository root at the commit to compare:

```sh
pnpm deploy-check            # fast (1440 px light, all 166 sample sites), ~25 min
pnpm deploy-check --full     # all four views, ~50 min: for releases that change the look
```

The candidate runs with the page store off (`--var PAGE_STORE:`), although `wrangler.jsonc` turns
it on: the local store may hold copies rendered by another build, whose `_app/immutable/*` files
this build does not have. `pnpm deploy-check --page-store` serves from the store instead: it
empties the local `PAGES` and `RENDER_DB` and renders the checked sites with this build first.

It builds the commit, serves it locally (`wrangler dev --env atmo-page --local`, local index
only) and compares every sample site with production `https://atmo.page`. Both verdicts must
pass: **content** (nothing lost, same order) and **visual** (no change that is not in
`packages/diff-harness/accepted-changes.json`). On a failure, read the report it prints
(regressions first, with screenshots) and fix or accept the change before deploying. How to
accept a deliberate change, and the other checks: `packages/diff-harness/README.md`.

## Deploy sequence (from `flo-bit/atmo-page-deploy`)

```sh
cd apps/web
git status --short                                   # clean, at the approved commit
wrangler d1 execute atmo-page --remote --env atmo-page \
  --command "SELECT datetime(time_us/1000000,'unixepoch') FROM cursor"   # < ~20 h old
wrangler d1 migrations apply atmo-page-oauth --remote --env atmo-page        # nothing pending
wrangler d1 migrations apply atmo-page-subdomains --remote --env atmo-page   # 0002 update guard
pnpm build
node scripts/archive-assets.mjs --remote             # page store: keep this build's assets
wrangler deploy --env atmo-page \
  --secrets-file /Users/florian/1-projects/11-atproto/01-blento/.secrets/atmo-page.secrets.json
CLOUDFLARE_WORKER_NAME=atmo-page node scripts/redact-worker-logs.mjs
# RENDER_VERSION bumped in this deploy: POST /api/render/all, every slice ("Page store, write side")
cf dns records create -z atmo.page \
  --body '{"type":"AAAA","name":"*","content":"100::","proxied":true,"comment":"atmo-page subdomains"}'
cf zones settings edit browser_cache_ttl -z atmo.page --body '{"value":0}'
cf rulesets entrypoint get http_request_firewall_custom -z blento.app \
  | jq '[.rules[] | select(.description != "block inbox") | {action,description,enabled,expression}]' \
  > /tmp/atmo-page-waf.json
cf rulesets entrypoint update http_request_firewall_custom -z atmo.page --rules @/tmp/atmo-page-waf.json
```

Then the smoke checks below.

## First deploy

```sh
cd apps/web
pnpm build
# Creates the Worker and sets the three secrets in one version.
wrangler deploy --env atmo-page \
  --secrets-file /Users/florian/1-projects/11-atproto/01-blento/.secrets/atmo-page.secrets.json
# Secrets only Florian has (each prompts for the value):
wrangler secret put CLOUDFLARE_ACCOUNT_ID --env atmo-page
wrangler secret put CLOUDFLARE_API_TOKEN --env atmo-page
wrangler secret put LASTFM_API_KEY --env atmo-page
# Query-string redaction in logs (not in the Wrangler schema yet):
CLOUDFLARE_WORKER_NAME=atmo-page node scripts/redact-worker-logs.mjs
```

Or, separately after a deploy: `wrangler secret bulk <secrets.json> --env atmo-page`, or one by
one with `wrangler secret put COOKIE_SECRET --env atmo-page` (and `CLIENT_ASSERTION_KEY`,
`CRON_SECRET`).

The deploy also creates the routes in `wrangler.jsonc`: the custom domain `atmo.page` (Cloudflare
adds its DNS record and certificate) and the route `*.atmo.page/*`.

## DNS and zone settings (not applied)

The `atmo.page` zone has no records. Wildcard for subdomains (needed for `*.atmo.page/*` to
receive traffic; checked with `--dry-run`):

```sh
cf dns records create -z atmo.page \
  --body '{"type":"AAAA","name":"*","content":"100::","proxied":true,"comment":"atmo-page subdomains"}'
```

Then check SSL/TLS → Edge Certificates lists `*.atmo.page`.

Lexicon authority (only when publishing the `page.atmo.*` lexicons; checked with `--dry-run`):

```sh
cf dns records create -z atmo.page \
  --body '{"type":"TXT","name":"_lexicon","content":"\"did=did:plc:4fdwezqvlw4mu2qwn7wqsmej\"","ttl":1,"comment":"page.atmo lexicon authority"}'
```

Zone guardrails that `blento.app` has and `atmo.page` lacks (`docs/cloudflare-cost-guardrails.md`):

```sh
# Browser Cache TTL: respect origin headers (blento.app: 0; atmo.page now: 14400).
cf zones settings edit browser_cache_ttl -z atmo.page --body '{"value":0}'
# WAF custom rules: copy blento.app's two probe rules (not its blento-only "/inbox" rule).
cf rulesets entrypoint get http_request_firewall_custom -z blento.app \
  | jq '[.rules[] | select(.description != "block inbox") | {action,description,enabled,expression}]' \
  > /tmp/atmo-page-waf.json
cf rulesets entrypoint update http_request_firewall_custom -z atmo.page --rules @/tmp/atmo-page-waf.json
```

URL normalization is already the same on both zones (incoming, cloudflare).

## Smoke checks

```sh
curl -sI https://atmo.page/healthz                       # 200
curl -s  https://atmo.page/oauth-client-metadata.json    # client_id https://atmo.page/…
curl -s  https://atmo.page/oauth/jwks.json               # one key, kid main-key, no "d"
curl -sI https://atmo.page/p/flo-bit.dev                 # 200, then X-Blento-Cache MISS → HIT
curl -sI https://atmo.page/flo-bit.dev                   # 307 → /p/flo-bit.dev
curl -sI https://atmo.page/.env                          # 403 (WAF) or 404
curl -sI https://www.atmo.page/                          # 303 → https://atmo.page/ (after #367)
curl -sI https://nobody-claimed-this.atmo.page/          # 404 (after #367)
wrangler tail atmo-page --format pretty                  # first cron: POST /api/cron 200
wrangler d1 execute atmo-page --remote --env atmo-page \
  --command "SELECT * FROM cursor"                      # cursor moves after each cron
```

Sign in once with a test account, open the editor, sign out. Check `X-Blento-Cache` and no
`Set-Cookie` on a claimed subdomain (docs/Subdomains.md).

## Continuous deployment (Workers Builds)

A push to `main` deploys atmo.page once Workers Builds is connected to the `atmo-page` Worker.
`blento` and its commands (`pnpm run deploy`) are not part of this.

Settings (Workers → atmo-page → Settings → Builds):

| Setting               | Value                                           |
| --------------------- | ----------------------------------------------- |
| Repository            | `flo-bit/blento`                                |
| Production branch     | `main`                                          |
| Root directory        | `/` (the repository root, not `/apps/web`)      |
| Build command         | `pnpm run build:atmo-page`                      |
| Deploy command        | `pnpm run deploy:atmo-page`                     |
| Non-production builds | off                                             |
| Build variables       | `NODE_VERSION=24`, `PNPM_VERSION=11.2.2`        |
| Build token           | the existing one, allowed to deploy `atmo-page` |

If Workers Builds needs the Wrangler file in the root directory, use root `/apps/web` with the
build command `pnpm -w run build:atmo-page` and the same deploy command.

No new credentials: the scripts use the `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` that
Workers Builds provides. The token needs Workers Scripts edit (deploy, log settings), Workers R2
Storage edit (asset archive) and the rights `wrangler deploy` uses for routes and queues.

- **Build** (`build:atmo-page`): `pnpm lint`, `pnpm check`, `pnpm test`, `pnpm build`, the four
  checks every PR must pass. This build is the gate: GitHub CI (`.github/workflows/ci.yml`) runs
  only `pnpm lint`, and Workers Builds does not wait for it. A failure deploys nothing.
- **Deploy** (`deploy:atmo-page`, `apps/web/scripts/deploy-atmo-page.mjs`), stopping at the first
  failure:
  1. `node scripts/archive-assets.mjs --remote`
  2. `wrangler deploy --env atmo-page`: secrets stay as they are, vars and bindings come from
     `wrangler.jsonc`. A var set only with `--var` or in the dashboard is dropped, so check
     `wrangler versions view <id> --env atmo-page` once before connecting.
  3. `scripts/redact-worker-logs.mjs` for `atmo-page` (query-string redaction, other log settings
     kept).
  4. `scripts/smoke-atmo-page.mjs`: GET `/healthz`, `/`, `/edit/try`, `/p/flo-bit.dev` (200) and
     `/p/flo-bit.dev/deploy-smoke-no-such-page` (404), each tried up to five times.

  It runs only in Workers Builds on `main` (`WORKERS_CI`, `WORKERS_CI_BRANCH`) and refuses
  anywhere else. It also refuses, before the archive, when `WRANGLER_CI_OVERRIDE_NAME` (the
  connected Worker; Wrangler takes it over `--env`) is set to anything but `atmo-page`, or
  `CLOUDFLARE_ACCOUNT_ID` is not the account of `wrangler.jsonc`. `pnpm run deploy:atmo-page --dry-run` lists the steps and bundles with
  `wrangler deploy --dry-run`; it sends nothing.

A failed smoke check marks the build failed, but the new version is already live: look at it and
`wrangler rollback --env atmo-page` if needed. Migrations, DNS and new resources stay manual, before
the merge that needs them.

**A `RENDER_VERSION` bump needs no batch fill any more.** The cron sends sites rendered by another
version before the due ones, within the timer budget ("Page store, re-render triggers"). Until a
site is rendered its pages are misses (live renders). `/api/render/all` still works for a faster
fill.

## `page.atmo.*` in the index (phase 2, PR 4)

Since PR 4 the index (`src/lib/contrail.config.ts`) holds `page.atmo.site` (short name
`atmoSite`) and `page.atmo.page` (`atmoPage`) next to the legacy collections, and the renderer
reads a site's `site/self` and pages from D1 (`indexedSite()` in `src/lib/atmo/view.server.ts`).
Only records that `validateRecord()` of `@atmo-dev/kit/page` accepts are stored, and none with an
`updatedAt` more than a day ahead. The editor still reads the PDS.

New: `records_atmoSite`, `records_atmoPage` and their indexes, and the XRPC methods
`app.blento.atmoSite.*` and `app.blento.atmoPage.*`. Contrail creates them on the first request
(`ensureInit`); no migration file, no manual SQL, nothing existing changes. The short names name
the tables and methods: never rename them on a live index.

Sites, newest first, for any app:

```sh
curl 'https://atmo.page/xrpc/app.blento.atmoSite.listRecords?sort=updatedAt&order=desc&limit=50'
# next page: &cursor=<cursor from the answer>; one account: &actor=<did or handle>
```

**Production: a new D1 generation, then one hand deploy.** This was done before Workers Builds
(then merging deployed nothing), so the new database is built first and the PR 4 code only ever runs on
it. (The old database would upgrade its schema by itself, but the new collections would have no
history there, and each site would be read from its PDS once.) From `apps/web`, in order:

1. **Merge PR 4.** Nothing deploys.
2. **Check Alluvium** carries both collections:
   `curl -s https://backfill.atmo.tools/collections | jq '.collections[] | select(.nsid | startswith("page.atmo"))'`
   (on 2026-12-08: one record each, the test account).
3. **Up-to-date `main`** (the backfill reads the collection set from the config):
   `git checkout main && git pull && pnpm install --frozen-lockfile`.
4. **Create and fill the new generation:**

   ```sh
   wrangler d1 create atmo-page-g20261208 --location weur
   # put its id and name into env.atmo-page → d1_databases → DB (wrangler.jsonc)
   wrangler d1 execute atmo-page-g20261208 --remote --env atmo-page --file scripts/cost-guardrails.sql
   pnpm exec contrail backfill --alluvium --remote --env atmo-page
   wrangler d1 execute atmo-page-g20261208 --remote --env atmo-page \
     --command "SELECT (SELECT COUNT(*) FROM records_atmoSite), (SELECT COUNT(*) FROM records_atmoPage), (SELECT COUNT(*) FROM records_card)"
   # same counts as Alluvium's /collections
   wrangler d1 execute atmo-page-g20261208 --remote --env atmo-page \
     --command "SELECT value FROM _contrail_meta WHERE key = 'alluvium_bootstrap'"
   # phase "complete"; "collections" lists page.atmo.page and page.atmo.site
   ```

   The last check matters: with both NSIDs listed the renderer reads every DID from D1 alone
   (`indexHolds()`); without them it falls back to per-DID read-through.

5. **Commit the new id** to `main` (`wrangler.jsonc` only) and push.
6. **Deploy once**, within ~20 hours of the backfill (Jetstream's replay window; saves made on
   the old Worker meanwhile are replayed by the first cron):

   ```sh
   git status --short                     # clean, at the commit from step 5
   pnpm build
   wrangler deploy --env atmo-page <the --var flags of the current deployment>
   ```

   `--var` values are not in `wrangler.jsonc`, so every hand deploy must repeat the ones in use
   (for example the editor flags under "Testing the v3 editor"); a deploy without them
   turns them off. `wrangler versions view <id> --env atmo-page` shows the current ones.

7. **Check:** `curl -sI https://atmo.page/p/test1234321.eurosky.social` (200, `Server-Timing`
   `site` in tens of ms); the `listRecords` call above lists the test account's site; after the
   next cron, `SELECT datetime(time_us/1000000,'unixepoch') FROM cursor` on the new database moves.
8. **Rollback:** put the old id (`atmo-page`, `d2697f66-…`) back in `wrangler.jsonc` and deploy as
   in step 6. Clean while the old database is under ~20 h behind (the cron catches up from
   Jetstream); with the PR 4 code it gets the schema upgrade and per-DID read-through. After that
   it is too stale: rebuild instead. Delete it after a day (`wrangler d1 delete atmo-page`).

The step "Index fresh" under "Before the first deploy" is the same procedure.

When the loader falls back to the PDS for `page.atmo.site/self` (`siteRecord`, with the 5-minute
"no site" cache from PR #383):

- the index query fails (D1 unavailable): every request, until it answers again;
- the index was not built from an Alluvium export that carried both `page.atmo` collections, and
  Contrail's read-through for this DID did not complete (a DID never seen whose PDS was slow or
  down): until a read-through completes;
- no `DB` binding at all (self-hosting without D1).

Freshness: a save on atmo.page writes each record through `putRecord` (`repo.remote.ts`), which
calls `contrail.notify`, so the published site shows the save at once. A record written by
another app reaches the index with the next cron (5 min). `GET /<handle>/refresh` (signed in as
that account) re-reads the account's records, `page.atmo` included, and drops indexed ones that
are gone.

## Page store, write side (page cache step 4)

Pages are rendered into KV `PAGES` (`src/lib/atmo/store/`, planning/page-cache.md). They are
served from it with `PAGE_STORE=1`, set in `wrangler.jsonc` (next section).

**Resources** (once, before deploying this change):

```sh
cd apps/web
pnpm exec wrangler kv namespace create atmo-page-pages
#   → put the id into env.atmo-page → kv_namespaces → PAGES (replaces the TODO placeholder)
pnpm exec wrangler d1 create atmo-page-render --location weur
#   → put the id into env.atmo-page → d1_databases → RENDER_DB (replaces the zero placeholder)
pnpm exec wrangler queues create atmo-page-render
pnpm exec wrangler secret put RENDER_SECRET --env atmo-page
```

The queue consumer is in `wrangler.jsonc` (`max_batch_size: 1`, `max_concurrency: 4`, 3 retries).
A message renders at most 12 pages; a larger site sends itself a follow-up message with the rest.
The D1 tables `render_site` and `render_dep` live in `RENDER_DB`, their own database, created on
first use. It is not replaced with the index generations, so an index swap needs no step here.

**Batch fill** (after the first deploy; optional after a `RENDER_VERSION` bump): enqueue every site, a
slice at a time. Each answer names the last DID; pass it as `after` for the next slice.

```sh
curl -X POST 'https://atmo.page/api/render/all?limit=500' \
  -H "X-Render-Secret: $RENDER_SECRET" -H 'content-type: application/json'
curl -X POST 'https://atmo.page/api/render/all?limit=500&after=<last>' …
```

The `content-type: application/json` header is needed: SvelteKit refuses cross-site form posts.
One site by hand: `POST /api/render/site` with `{"did":"did:…","reason":"manual"}` and the same
headers. Logs: `render store <did> <reason>: <outcome> …`.

## Page store, read side (page cache step 5)

With the var `PAGE_STORE=1`, public site pages (`/p/<handle>/…`, subdomains, custom domains, item
pages) are served from `PAGES` (`src/lib/atmo/store/serve.ts`): the stored gzip, its ETag (304s),
the CSP rebuilt from the stored hashes. A path the site does not have gets the site's stored
not-found page (404). A page without a copy renders live as before (Cache API in front) and the
site is enqueued. Never from the store: the editor, sign-in, API routes, data and remote-function
requests, `?og-render`, the store's own renders, blocked DIDs. Each page response says which:
`X-Atmo-Store: hit|miss|bypass`; the logs have `page store: hit=… miss=… bypass=…` per minute
and isolate, and `page store miss <did> <variant> <path> <status>` (the live render's status; only a 200 is
enqueued).

**Asset URLs are absolute** (`/_app/…`, Kit `paths.relative: false`) since this step, so one
stored not-found page fits any missing path. That changed the HTML: `RENDER_VERSION` is 2, and
the store must be filled again before the flag goes on.

**Resources** (once, before deploying this change):

```sh
cd apps/web
pnpm exec wrangler r2 bucket create atmo-page-assets
pnpm exec wrangler r2 bucket lifecycle add atmo-page-assets expire-30d --expire-days 30 --force
#   wrangler.jsonc already names it (env.atmo-page → r2_buckets → ASSETS_ARCHIVE)
```

**Custom domains, reverse keys** (once, after deploying this change): `CUSTOM_DOMAINS` gets
`did:<did>` → domain for every bound domain, so the store renders the `h:<domain>` copy.
Activating and removing a domain write and delete it from now on, and enqueue the site.

```sh
node scripts/backfill-domain-keys.mjs --remote --dry-run   # lists what it would write
node scripts/backfill-domain-keys.mjs --remote             # writes them; prints the DIDs
# then render those sites (each line of the output):
curl -X POST https://atmo.page/api/render/site -H "X-Render-Secret: $RENDER_SECRET" \
  -H 'content-type: application/json' -d '{"did":"<did>","reason":"domain"}'
```

**Every deploy, after `pnpm build` and before `wrangler deploy`:** archive this build's assets.
Stored pages name the `_app/immutable/*` files of the build that rendered them; the Worker serves
a file the current build lacks from this bucket (`x-atmo-asset: archive`).

```sh
node scripts/archive-assets.mjs --remote     # ~40 MB, every file again (resets its 30 days)
```

**After a deploy that bumps `RENDER_VERSION`** (`src/lib/atmo/store/render.ts`): the cron fills the
store again by itself (re-render triggers, timer); the batch above (`/api/render/all`, all slices)
is the faster way by hand. Until a site is rendered, its pages are misses (live renders, as without
the store). After any other deploy, nothing is needed:
old copies keep working through the archive.

**Turning it on:** after the batch for the current `RENDER_VERSION` has drained (the queue in
the dashboard is empty, `render store` lines stop), deploy with the var:

```sh
wrangler deploy --env atmo-page --var PAGE_STORE:1 <the other --var flags in use>
curl -sI https://atmo.page/p/flo-bit.dev | grep -i 'x-atmo-store\|etag'   # hit, an ETag
curl -sI https://atmo.page/p/flo-bit.dev/no-such-page | head -1           # 404
```

Better: set `"PAGE_STORE": "1"` in `wrangler.jsonc` (`env.atmo-page.vars`) in a one-line commit and
deploy from `main`, so a later deploy cannot turn it off by leaving out the `--var`. Only with the
re-render triggers (next section) deployed: without them every stored copy stays as it was
rendered.

**Turning it off:** it is on in `wrangler.jsonc` since #411, so set `"PAGE_STORE": ""` there and
deploy (`--var PAGE_STORE:` works for one deploy only), or `wrangler rollback --env atmo-page` to
the version before. Nothing else changes: pages render
live through the Cache API, the store keeps being written.

## Page store, re-render triggers (page cache step 6)

What renders a stored site again (`src/lib/atmo/store/triggers.ts`, planning/page-cache.md §4,
§6). No resources to create: the state is a small table `render_state` in `RENDER_DB`, made on
first use.

- **Each cron tick, after the ingest** (`api/cron`), in this order:
  1. **Changed records:** DIDs whose `page.atmo.*`, `app.blento.*`, profile, pronouns or
     publication records the index wrote since the last tick (Contrail's `record_versions`, deletes
     included; the cursor is `render_state.changed_since_us`). A DID not in `render_site` with site
     records is a new site and goes first (`new`); the others are `event`. Both wait 60 s
     (`delaySeconds`). This covers edits made on atmo.page and in any other app within ~7 min.
  2. **Accounts:** an account the index saw deleted, deactivated, taken down or suspended
     (`account_state`, from `#account`) with a stored site: all its keys are deleted and
     `status = 'gone'` (at most 100 sites per tick). `throttled` and `desynchronized` don't count.
     An account active again is rendered again. Events the index took in late are found by an
     hourly sweep of every inactive account, and a due site is checked before its timer render.
  3. **Timer:** at most 200. First the sites whose copies another `RENDER_VERSION` made
     (`render_site.render_version`), so a deploy that bumps it refills the store by itself: about
     2,400 sites an hour, within the tick and daily budgets. A site whose last render failed waits
     for its retry time. Then `status = 'ok'` sites whose `next_due` passed (24 h safety, external
     data, retries), earliest first.
- **Save:** every `putRecord`, `createRecord` and `deleteRecord` (`repo.remote.ts`) enqueues the
  owner's site after `contrail.notify` (reason `save`, 10 s delay, once per isolate per 10 s, so a
  save of many records sends one message). The copy changes ~10–20 s after a save. No inline render
  yet (§6's 8 s inline render is a later step).
- **A handle change:** `/p/<new handle>` with copies under the old one renders live and enqueues the
  site (reason `handle`) when the DID document claims the new handle.
- **A deleted identity:** a render whose did:plc document is gone (404/410) deletes the keys and
  marks the site `gone`. A did:web 404 is not trusted at once (the 24 h missing-home rule applies).
- **A site gone while it renders:** the render checks the status after writing and deletes what it
  wrote, so a gone site is never served from the store.
- **Budgets:** at most 300 messages per tick (events first, then timers) and 10,000 a day for the
  cron (`render_state`, key `enqueued:<date>`). Saves have their own: 100 a day per account
  (`save:<date>:<did>`) and 3,000 in all (`save:<date>`), so one account can't starve the cron. A
  changed-records backlog over the budget waits for the next tick (the log says `behind`); the
  cursor never moves while nothing can be sent.
- **A failing ingest** still runs the triggers (timers keep renewing copies); the cron then
  answers 500.

Log line per tick: `render triggers: new=… changed=… revived=… timer=… version=… gone=… [behind]
[capped]` (`version`: the part of `timer` sent for a version change).

**Index swap** (a new `DB` generation): the cursor stays in `RENDER_DB`. Rows the backfill wrote
before the last tick on the old index are not seen as changes; Jetstream's catch-up after the swap
is (and is bounded by the budgets). Nothing to do by hand.

**Not built yet (rest of §4):** the Jetstream stream for records of other accounts that pages
show (events, friends' profiles, feed generators), `#identity` handle changes, own Bluesky posts,
and the Constellation probes (guestbook replies, RSVPs). Until then those show within the
site's timer (24 h, 6 h for posts, 1 h for backlinks).

## Testing the v3 editor and write path

The soft launch sets `PUBLIC_EDITOR=v3` and `PUBLIC_ATMO_WRITE=1` in `env.atmo-page.vars`.
Leave `PUBLIC_ATMO_WRITE_DIDS` unset, including on the command line: this enables `/edit/try`
and signed-in publishing for all eligible sites. A DID list disables guest onboarding and
restricts v3 to those accounts; an empty list disables it for everyone. Rolling back the Worker
cannot undo records users have already published.

The following is the **pre-launch** procedure, starting with all three flags unset in an
isolated environment. It turns them on for one account, `test1234321.eurosky.social`
(`did:plc:y57igqldvutzs7gpmmrrqbw7`), which has no Blento records.

**1. A legacy page first (flags still off).** Sign in on https://atmo.page as the test account,
add a few cards in the editor (a text card, a link with a preview image, an image, a drawing;
not the dino or tetris game: a site with one stays on the legacy editor) and save. Check:

```sh
PDS=$(curl -s https://plc.directory/did:plc:y57igqldvutzs7gpmmrrqbw7 | jq -r '.service[0].serviceEndpoint')
list() { curl -s "$PDS/xrpc/com.atproto.repo.listRecords?repo=did:plc:y57igqldvutzs7gpmmrrqbw7&collection=$1&limit=100"; }
list app.blento.card | jq '.records | length'      # the cards
list app.blento.card > /tmp/legacy-before.json       # for step 4
list page.atmo.site | jq '.records | length'        # 0
```

`https://atmo.page/p/test1234321.eurosky.social` shows the page; in the page source the site
wrapper has `data-atmo-site="converted"`.

**2. Turn the flags on for that account.** In `apps/web/wrangler.jsonc`, `env.atmo-page.vars`:

```jsonc
"PUBLIC_EDITOR": "v3",
"PUBLIC_ATMO_WRITE": "1",
"PUBLIC_ATMO_WRITE_DIDS": "did:plc:y57igqldvutzs7gpmmrrqbw7"
```

Merge that to `main` and deploy by hand from it: `pnpm --filter @blento/web build`, then
`pnpm --filter @blento/web exec wrangler deploy --env atmo-page`. Or, without the commit,
`wrangler deploy --env atmo-page --var PUBLIC_EDITOR:v3 --var PUBLIC_ATMO_WRITE:1 --var PUBLIC_ATMO_WRITE_DIDS:did:plc:y57igqldvutzs7gpmmrrqbw7`;
those `--var` values last until a deploy without them. Nothing else changes: no new scopes,
no new bindings, no consent screen.

**3. Edit and save.** Open `https://atmo.page/test1234321.eurosky.social/edit` (signed in as the
test account). The page wrapper has `data-page-editor="v3"`: the new editor, on records
converted from the legacy ones. Change a text, move and resize a card, change a card's colour,
add a card, delete one. Publish.

**4. Check.**

```sh
list page.atmo.site | jq '.records[0].value'                 # home, name, theme
list page.atmo.page | jq '.records[0].value.sections'         # profile, grid, the cards as nodes
list app.blento.card | diff - /tmp/legacy-before.json && echo legacy untouched
```

- `/p/test1234321.eurosky.social` looks as before plus the edits; its wrapper now has
  `data-atmo-site="stored"`. Anonymous views are cached for a minute (stale up to ten); check
  signed in, or wait.
- blento.app still shows the page as it was in step 1, if that account is opened there.
- The image and the link preview are blobs in the page record (`content.image.image`,
  `$type: "blob"`); the drawing is an `image/svg+xml` blob that
  `$PDS/xrpc/com.atproto.sync.getBlob?did=…&cid=…` serves with that type.
- Reload the editor: the button reads Published. Edit again and save: the page
  record's `cid` changes, the site record's does not.
- Two tabs: save in one, then edit and save in the other without reloading. The second says the
  page was changed somewhere else and writes nothing.
  The same holds for the very first save: with two tabs open on the legacy site in step 3, the
  second tab's save is refused and the first tab's page stays.
- Another account (any account not on the list) still gets the legacy editor.
- Worker logs: no `putRecord failed`, no `copyOwnBlob:` warnings other than expected refusals.

**5. Turn it off or widen it.** Remove the three variables (or revert the commit) and deploy: the
test account is back on the legacy editor. Its site keeps rendering from `page.atmo`; to send it
back to its legacy records, delete `page.atmo.site/self` with a record browser signed in as that
account (pdsls.dev); nothing in the app does it yet. To test more accounts, add their DIDs to the list. Leaving the list out while both
flags are on gives everyone the new editor and write path: that is the rollout, not a test.

## Rollback

- Bad version: `wrangler rollback --env atmo-page` (or Workers → atmo-page → Deployments). Views
  write nothing; data stays.
- Take atmo.page offline: remove the routes in the dashboard or delete the Worker
  (`wrangler delete --env atmo-page`). blento.app is not affected by anything here.
- Resources can be deleted by name (`wrangler d1 delete`, `wrangler kv namespace delete`,
  `wrangler r2 bucket delete`); nothing else uses them.

## Open decisions

1. **What `/` on atmo.page shows.** Decided: `PUBLIC_HANDLE` is the Blento DID
   (`did:plc:4fdwezqvlw4mu2qwn7wqsmej`) until the new homepage lands. The "make your own" button
   compares that value with the site's DID or handle.
2. **Moving `@blento.app` to `@atmo.page`** (decided: last step, after live testing). Checked in `blento-stable`: `/` on blento.app
   resolves `PUBLIC_HANDLE=blento.app` with a one-way lookup (DNS `_atproto.blento.app`, then
   `/.well-known/atproto-did`, no check against the DID document; `getActor` then hands the DID
   to the loader, so Contrail never resolves the handle). The TXT
   record `_atproto.blento.app` stays after a handle change, so `/` keeps working. What breaks:
   - `Website.svelte` decides the "make your own" button on the front page with
     `data.handle === 'blento.app'`; `data.handle` comes from the profile, so after the change it
     reads `atmo.page` and the button disappears for signed-out visitors.
   - Relying on a stale TXT record is fragile (someone cleans up DNS, `/` goes 404).
     So switch `blento-stable` to `PUBLIC_HANDLE=did:plc:4fdwezqvlw4mu2qwn7wqsmej` (accepted by
     `getActor`: a DID passes through) and make the `isBlento` check compare the DID, before the
     handle changes. Keep `_atproto.blento.app` either way.
