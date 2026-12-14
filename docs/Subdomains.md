# Free subdomains

Everyone signed in can claim one free address, `<name>.atmo.page`, under Settings → Domain. The
feature is off unless `PUBLIC_SUBDOMAINS` is `"true"`: on for the `atmo-page` Worker, off for
`blento`.

## How it works

- **Serving.** A wildcard Worker route `*.atmo.page/*` plus a proxied wildcard DNS record send
  every subdomain to the Worker. Cloudflare terminates TLS (Universal SSL covers one level of
  wildcard). The Fly proxy is not involved.
- **Mapping.** `src/lib/subdomains/host.ts` reads the name from the `Host`. `getActor` resolves it
  through D1 (`SUBDOMAINS_DB`), cached for 60 s per isolate (misses for 30 s). On a subdomain host
  the `X-Custom-Domain` header is ignored, so a request cannot pose as another site. Unclaimed,
  reserved, invalid and nested hosts (`a.b.atmo.page`) return 404. `www.atmo.page` redirects to
  the canonical site.
- **Page cache.** The public page cache keys on the subdomain host, like custom domains
  (`docs/cloudflare-cost-guardrails.md`). Two subdomains never share an entry.
- **Sign-in.** No session is restored or set on a subdomain, even when a cookie is sent.
  `/login`, `/oauth/*`, `/oauth-client-metadata.json` and `/api/subdomain` redirect to the
  canonical site. The OAuth library sets host-only cookies (no `Domain`), so the session on
  `atmo.page` never reaches `<name>.atmo.page`. A test fails if that changes.
- **Claims.** D1 table `subdomains` has `name` as primary key and a unique `did`. Claiming is one
  D1 batch (a transaction): a first claim inserts a row, a rename puts the previous name on
  hold and updates only the matching row. Concurrent claims of one name have one winner. A failed rename
  keeps the old name. A trigger refuses held names and banned accounts in the database itself.
- **Release.** Changing or removing a name holds the old one for the previous owner for 30 days
  (they can take it back), so a link does not move to a stranger right away.
- **Your repo.** Site settings → Domains changes registration immediately. The v3 editor updates
  `page.atmo.site/self`’s `canonicalUrl` in the draft only, preserving a custom domain. Publish
  writes that change. Undo changes the draft, never the registration. The legacy editor still
  writes the home page record’s `url` directly. The D1 row is what serves the free address.
- **Custom domains in v3.** Verify the DNS target, publish the canonical address, then return to
  Domains and choose Connect. Activation rechecks DNS, the published record and current bindings.
  Changing or disconnecting a domain does not modify DNS. Remove obsolete DNS records at the
  provider. Both domain APIs check the expected signed-in owner and previous registration.
- **Canonical URL.** `<link rel=canonical>`, `og:url`, the share link after saving, and the
  profile link use one address: a bound custom domain, then the subdomain, then
  `<PUBLIC_DOMAIN>/<handle>`. `/<handle>` on the canonical site keeps working. Blento has no
  sitemap or site RSS feed yet; when added, use `canonicalSiteUrl` for their links too.
- **Not a handle.** `/.well-known/atproto-did` returns 404 on subdomains: a released name can go
  to someone else, which must not move a handle.

### Name rules (`src/lib/subdomains/rules.ts`)

3–32 characters, `a-z`, `0-9` and `-`, no hyphen at the start or end, no `--` (this also blocks
punycode `xn--`). Reserved: infrastructure names (www, api, mail, admin, auth, login, oauth, cdn,
static, docs, status, …), AT Protocol words (bsky, pds, plc, …), our own product and subdomain
names (atmo, page, blento, rsvp, chat, …) and the prefixes `atmo-` and `blento-`. Handles of
other people are not blocked: a subdomain is not proof of identity, and moderators can revoke.

## Moderation

Blocked DIDs (`src/lib/helpers/moderation.ts`) never get a page, subdomain or not, and cannot
claim. To take a name away, from `apps/web`:

```sh
node scripts/subdomains-admin.ts show <name|did> --env atmo-page
node scripts/subdomains-admin.ts revoke <name> --env atmo-page         # name held for good
node scripts/subdomains-admin.ts revoke <name> --ban --env atmo-page   # and the owner can't claim another
node scripts/subdomains-admin.ts unhold <name> --env atmo-page
node scripts/subdomains-admin.ts unban <did> --env atmo-page
```

A revoked page stops being served within about two minutes (isolate cache plus page cache).

## Turning it on for the atmo-page Worker

Nothing below exists yet. All commands run from `apps/web`.

1. **D1 database** (subdomain claims only):

   ```sh
   pnpm exec wrangler d1 create atmo-page-subdomains
   ```

2. **`env.atmo-page` in `wrangler.jsonc`.** Add to the environment (the `database_id` comes from
   step 1). Environments do not inherit bindings, so these sit next to the env's other bindings:

   ```jsonc
   "routes": [
   	{ "pattern": "atmo.page", "custom_domain": true },
   	{ "pattern": "*.atmo.page/*", "zone_name": "atmo.page" }
   ],
   "vars": {
   	// …the env's other vars
   	"PUBLIC_SUBDOMAINS": "true",
   	"PUBLIC_SUBDOMAIN_ROOT": "atmo.page"
   },
   "d1_databases": [
   	// …the env's other databases
   	{
   		"binding": "SUBDOMAINS_DB",
   		"database_name": "atmo-page-subdomains",
   		"database_id": "<id from step 1>",
   		"migrations_dir": "migrations/subdomains"
   	}
   ]
   ```

   With routes in the Wrangler file, routes added in the dashboard are dropped on deploy, so keep
   every route here.

3. **Schema:**

   ```sh
   pnpm exec wrangler d1 migrations apply atmo-page-subdomains --remote --env atmo-page
   ```

4. **Wildcard DNS record** (proxied; the target is never contacted, the Worker route answers):

   ```sh
   cf dns records create -z atmo.page \
     --body '{"type":"AAAA","name":"*","content":"100::","proxied":true,"comment":"atmo-page subdomains"}'
   ```

   Or in the dashboard: DNS → Add record → `AAAA`, name `*`, IPv6 `100::`, proxied. Universal
   SSL then covers `*.atmo.page`; check that the edge certificate lists `*.atmo.page` (SSL/TLS →
   Edge Certificates) before announcing it.

5. **Deploy** the atmo-page Worker. Then check:
   - `curl -I https://www.atmo.page/` → 303 to `https://atmo.page/`
   - `curl -I https://nobody-claimed-this.atmo.page/` → 404
   - claim a name in the editor, open it, then `curl -sI https://<name>.atmo.page/` twice:
     `X-Blento-Cache: MISS`, then `HIT`, and no `Set-Cookie`.

## Local testing

`wrangler dev` with a config that has `SUBDOMAINS_DB` and `PUBLIC_SUBDOMAINS=true`, then send
the subdomain as `Host`:

```sh
curl -H 'Host: flo-bit.atmo.page' -H 'Accept: text/html' http://127.0.0.1:<port>/
```

Apply the schema to the local database first:
`wrangler d1 migrations apply SUBDOMAINS_DB --local -c <config>`.
