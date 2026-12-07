# @blento/sources

A stored `page.atmo` source declaration in, validated data out. Public, unauthenticated reads
only. Runs wherever `fetch` does: Node, Cloudflare Workers, the browser.

It does not find sites, load pages, pick templates or render anything.

```ts
import { resolveNode, resolveSource, isMethod, isRecord } from '@blento/sources';

// One context object per page render: identical requests through it are made once.
const ctx = { ownerDid: site.did, routeParams: { rkey }, cache, signal };

const { inputs, generated, record } = await resolveNode(node, ctx);

// content#view: one object, picked by method.
const github = inputs[node.content.input];
if (isMethod(github, 'tools.atmo.api.getGithubProfile')) github.data.totalContributions;

// generatedChildren: a list.
for (const item of generated?.items ?? []) {
	if (item.kind === 'record' && isRecord(item.record, 'site.standard.document')) {
		item.record.value.title; // item.itemPage: { page, rkey } when the binding names one
	} else if (item.kind === 'item') {
		item.value; // an element of the query output; generated.type is the method
	}
}

// content#recordRef: a stored URI, the route's record, or the newest record.
if (record?.status === 'ok' && isRecord(record.data, 'app.bsky.feed.post')) record.data.value.text;
```

## API

| Function                                 | Returns                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------ |
| `resolveSource(source, ctx, options?)`   | `SourceResult<T>`; `T` is inferred when the source's method is a literal |
| `resolveInputs(node.inputs, ctx)`        | `Record<name, SourceResult>`; each input fails on its own                |
| `resolveGenerated(node, ctx, resolved?)` | `GeneratedItems`: the items of `generatedChildren`                       |
| `resolveNode(node, ctx)`                 | `{ inputs, generated?, record? }`: all three for one node                |
| `isMethod(result, method)`               | narrows a result to a known method's output                              |
| `isRecord(entry, collection)`            | narrows a record to a known collection's value                           |
| `memoryCache(maxEntries?)`               | the default cache                                                        |
| `kvCache(namespace, options?)`           | a cache over Workers KV                                                  |

Nothing throws. A result is either loaded or `{ status: 'unavailable', diagnostics }`:

```ts
{
	status: 'ok' | 'partial',   // partial: usable, but less than asked for
	data,
	type,                        // method NSID, or collection NSID for records
	validated,                   // false: unknown method or collection, data is unchecked JSON
	endpoint,                    // the origin that answered
	fetchedAt, cached,
	cursor?,                     // pass back with { cursor, endpoint } to continue
	diagnostics                  // { code, message, endpoint? }[]
}
```

Diagnostic codes: `unsupported`, `invalid`, `denied`, `notFound`, `rejected`, `rateLimited`,
`network`, `invalidResponse`, `budgetExceeded`, `aborted`.

### Context

| Field             | Default                       |                                                                         |
| ----------------- | ----------------------------- | ----------------------------------------------------------------------- |
| `ownerDid`        | required                      | replaces `#ownerDid`; the repository when a source names none           |
| `routeParams`     | none                          | path parameters of the route, for `#routeRecord`                        |
| `fetch`           | global `fetch`                |                                                                         |
| `cache`           | memory, per context object    | `{ get(key), set(key, entry, ttlSeconds) }`, sync or async              |
| `signal`          | none                          |                                                                         |
| `allowedOrigins`  | any public HTTPS origin       | origins `#endpoint` and `#didService` may call                          |
| `restrictPds`     | false                         | true: `allowedOrigins` also limits PDS and `did:web` hosts              |
| `fallbackOrigins` | none                          | `{ [storedOrigin]: [alternatives] }`, tried in order on service failure |
| `defaultMaxAge`   | 300                           | seconds, when an input has no `freshness.maxAge`                        |
| `minMaxAge`       | 0                             | seconds; lower bound for every lifetime, so `maxAge: 0` still caches    |
| `budget`          | see below                     |                                                                         |
| `plcDirectory`    | `https://plc.directory`       |                                                                         |
| `handleResolver`  | `https://public.api.bsky.app` | `resolveHandle` service for AT URIs that name a handle                  |
| `known`           | none                          | records the caller already has; see below                               |
| `now`             | `new Date()`                  | for cache expiry and `upcoming`                                         |

Budget: `requestTimeoutMs` 10 000, `maxResponseBytes` 2 000 000, `maxPages` 10 per list,
`pageSize` 100, `maxRequests` 100 per context object (cache hits are free).

A cache for Workers KV, `kvCache(namespace, { prefix?, waitUntil? })`. The lifetime the resolver
asks for (`freshness.maxAge`, kept between `minMaxAge` and one day) becomes the KV `expirationTtl`,
raised to KV's minimum of 60 seconds. Every hit is checked against `expiresAt` and the reader's own
lifetime, so KV keeping an entry a little longer never serves it as fresh. With `waitUntil`, writes
do not hold up the render.

```ts
import { kvCache } from '@blento/sources';
const cache = kvCache(env.USER_DATA_CACHE, { waitUntil: ctx.waitUntil.bind(ctx) });
```

Answers are cached under the request URL (hashed when long). An answer for a known method is only
stored after it passed validation; an answer for an unknown method is stored as the unchecked JSON
it is and comes back `validated: false` from the cache as well. Failures are never stored.

A lifetime is what the input asks for (`freshness.maxAge`), kept between `minMaxAge` and one day.
A cached answer is used only while it is younger than the lifetime of the page reading it, so a
page that asks for a long lifetime cannot make another page's data stale.

### Output shapes

Outputs are the methods' lexicon outputs, unchanged. Cards written against older APIs map them
themselves (`apps/web/src/lib/atmo/cards.server.ts`):

| Method                                 | Difference from what the Blento card read                                                          |
| -------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `app.bsky.feed.getAuthorFeed`          | none (`feed`, `cursor`)                                                                            |
| `app.bsky.feed.getPostThread`          | none; the card keeps direct `threadViewPost` replies, newest first                                 |
| `app.bsky.actor.getProfiles`           | no Blento name, icon or URL; the app reads the friend's `blento.self` for those                    |
| `tools.atmo.api.getGithubProfile`      | `weeks[].days[]` with `count` and `level` 0–4, instead of `contributionCount` and a colour         |
| `tools.atmo.api.getGithubContributors` | `login`, `avatar`, no anonymous contributors                                                       |
| `tools.atmo.api.getListenbrainz*`      | `track`, `artist`, `release`, `releaseMbid`, `playedAt` instead of ListenBrainz's `track_metadata` |
| `tools.atmo.api.getRssFeed`            | `link`, `summary`, ISO `date`                                                                      |

### Records the caller already has

`known: { records?, collections? }` hands in records the application has read anyway (its index,
a profile it shows), so they are not read again and do not count against the budget.

- `records`: single records by URI; `#recordRef` and `#routeRecord` answer from them.
- `collections`: `{ repo, collection, records }`, a complete listing of one collection.
  `#repoRecords` and `#latestRecord` answer from it, ordered by record key, and a record that is
  not in it is not found. Hand in a collection only when the list has every record.

### Handles

An AT URI that names its repository by handle (`at://alice.example.com/…`), in a `#recordRef` or
as a query parameter, is resolved to the DID first with `com.atproto.identity.resolveHandle` at
`handleResolver` (cached for an hour). Parameters are sent with the DID. A handle that does not
resolve is `notFound`. Converted-on-read pages still carry handles until their first save.

### On a server

Anyone can write a page record, and the server makes the requests it declares. Set:

```ts
const ctx = {
	ownerDid,
	cache, // shared, e.g. Workers KV
	minMaxAge: 60, // `maxAge: 0` cannot turn the cache off
	allowedOrigins: ['https://api.atmo.tools', 'https://public.api.bsky.app', 'https://atmo.rsvp']
	// restrictPds: true, plus the PDS hosts you serve, when the server can reach private networks
};
```

- `allowedOrigins` limits `#endpoint` and `#didService`. Leave your own hosts out of it, so a page
  cannot make the server call itself.
- A repository may live on any PDS, so `#pds`, `#repoRecords` and `#recordRef` still go to
  whatever public host the DID document names: a GET to `https://<host>/xrpc/<nsid>` that has to
  answer JSON. On Cloudflare Workers that host cannot be a private address. On a host that can
  reach private networks, set `restrictPds: true` and list the PDS hosts, or filter egress: this
  package checks names, not what they resolve to.
- Treat a `validated: false` result as untrusted JSON, and check its URLs like record data.

## What is supported

| Declaration                         | Behaviour                                                                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `source#repoRecords`                | `listRecords` on the repository's PDS; follows cursors up to `limit` (default 50); `order` `rkeyDesc` / `rkeyAsc`         |
| `source#query` → `#endpoint`        | any public HTTPS origin, or only `allowedOrigins`                                                                         |
| `source#query` → `#didService`      | the service in the DID document (`did:plc`, `did:web`)                                                                    |
| `source#query` → `#pds`             | the PDS of `repo`, or of the owner                                                                                        |
| query `params`                      | strings, integers, booleans and arrays of them; `#ownerDid`, `#routeRecord`, `#latestRecord` (the record's URI) as values |
| `content#recordRef` with `uri`      | `getRecord` on that repository's PDS                                                                                      |
| `recordRef` → `#routeRecord`        | the record at `routeParams[param ?? 'rkey']`; `#documentFilter`; an unknown filter is not found                           |
| `recordRef` → `#latestRecord`       | the highest record key of the collection                                                                                  |
| `binding#records`                   | records in source order; `itemPage`; `view` passed through                                                                |
| `binding#records`, `view: upcoming` | events not yet over, soonest first; for RSVPs the event is read and returned as `subject`                                 |
| `binding#documents`                 | `site.standard.document` of `publication`, newest `publishedAt` first; `limit` counts matching documents                  |
| `binding#items`                     | the array at `path` of a query output, in output order                                                                    |
| `generatedChildren.maxItems`        | caps the list; else the source's `limit`; else 50                                                                         |
| `input.freshness.maxAge`            | cache lifetime of that input                                                                                              |

Validated methods (`methods` in `src/contracts.ts`): `app.bsky.actor.getProfile`, `getProfiles`,
`app.bsky.feed.getAuthorFeed`, `getLikes`, `getPosts`, `getPostThread`,
`com.atproto.repo.describeRepo`, `getRecord`, `listRecords`, `rsvp.atmo.event.listAuthored`,
`tools.atmo.api.getGithubProfile`, `getGithubContributors`, `getListenbrainzNowPlaying`,
`getListenbrainzRecentListens`, `getRssFeed`. Their parameters are checked before the request and
their output after it.

Validated collections (`collections`): `app.bsky.actor.profile`, `app.bsky.feed.post`,
`community.lexicon.calendar.event`, `community.lexicon.calendar.rsvp`, `site.standard.document`,
`site.standard.publication`.

Any other method or collection still loads, with `validated: false` (records:
`validation: 'unknown'`). Parsed data keeps fields the lexicon does not name.

### Fallback origins

`fallbackOrigins: { 'https://public.api.bsky.app': ['https://api.bsky.app'] }` tries the
alternatives in order when the stored origin fails with a network error, timeout, 5xx or 429; at
most three origins per request. An empty answer, a refused request and an invalid answer are final.
The result names the origin that answered and lists the failed attempts in `diagnostics`. A cursor
only goes back to the origin that issued it.

## Not supported

- Writes, sign-in, private data, service proxying.
- Handles in `repo` fields: they need a DID (the lexicon says so as well). Handles in AT URIs are
  resolved (above).
- `did:web` with a port.
- DNS checks: an origin has to be a public-looking HTTPS host name on the default port. IP
  literals, `localhost`, `.local`, `.internal`, names that carry an IP address
  (`10.0.0.1.example.com`, `10-0-0-1.example.com`) and wildcard DNS zones such as `nip.io`,
  `sslip.io` and `localtest.me` are refused, and redirects are not followed. The name is not
  resolved here, so any other name that points at a private address passes; see "On a server".
  Only an origin listed in `allowedOrigins` may have a port.
- Verifying records: `listRecords` and `getRecord` answers are taken from the PDS as they are. No
  signature or repository proof is checked, so a record is as trustworthy as its PDS.
- Moderation, links and rendering of items: the application's.
- Refreshing in the background: a stale entry is read again on the next call.

## Development

```sh
pnpm check       # types, and that the package bundles for the browser
pnpm test        # recorded responses, no network
pnpm record      # record test/recordings again from the live services (see test/scenarios.ts)
pnpm smoke       # live: every source of the four @blento/atmo-page fixtures
pnpm generate    # validators for lexicons/ into src/lexicons/
```

`lexicons/tools` is copied from the tools-atmo repository with
`node scripts/vendor-tools-atmo.mjs <tools-atmo>/lexicons` (it hoists nested objects, which
atcute's generator refuses). `lexicons/rsvp` and `lexicons/community` are the atmo.rsvp query and
the calendar records it returns.

`src/legacy` is the resolver for the old `app.blento.source` shapes (`resolve`, `resolveNodes`,
`MemoryCacheAdapter`), exported as `@blento/sources/legacy` for `apps/web`, so the main entry point
does not depend on `@blento/schema`. Delete it with `@blento/schema`.
