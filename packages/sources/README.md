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

| Field             | Default                    |                                                                         |
| ----------------- | -------------------------- | ----------------------------------------------------------------------- |
| `ownerDid`        | required                   | replaces `#ownerDid`; the repository when a source names none           |
| `routeParams`     | none                       | path parameters of the route, for `#routeRecord`                        |
| `fetch`           | global `fetch`             |                                                                         |
| `cache`           | memory, per context object | `{ get(key), set(key, entry, ttlSeconds) }`, sync or async              |
| `signal`          | none                       |                                                                         |
| `allowedOrigins`  | any public HTTPS origin    | origins `#endpoint` and `#didService` may call                          |
| `fallbackOrigins` | none                       | `{ [storedOrigin]: [alternatives] }`, tried in order on service failure |
| `defaultMaxAge`   | 300                        | seconds, when an input has no `freshness.maxAge`                        |
| `budget`          | see below                  |                                                                         |
| `plcDirectory`    | `https://plc.directory`    |                                                                         |
| `now`             | `new Date()`               | for cache expiry and `upcoming`                                         |

Budget: `requestTimeoutMs` 10 000, `maxResponseBytes` 2 000 000, `maxPages` 10 per list,
`pageSize` 100, `maxRequests` 100 per context object (cache hits are free).

A cache for Workers KV:

```ts
const cache = {
	get: (key) => kv.get(key, 'json'),
	// KV needs at least 60 seconds.
	set: (key, entry, ttl) => kv.put(key, JSON.stringify(entry), { expirationTtl: Math.max(60, ttl) })
};
```

Only answers that passed validation are cached, under the request URL (hashed when long).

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
| `binding#documents`                 | documents of `publication`, newest `publishedAt` first; `limit` counts matching documents                                 |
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
- Handles: `repo` and record URIs need a DID (the lexicon says so as well).
- `did:web` with a port.
- DNS checks: an origin has to be a public-looking HTTPS host name (no IP literals, `localhost`,
  `.local`, `.internal`), and redirects are not followed, but the name is not resolved here. A
  server that can reach private networks should pass `allowedOrigins` or filter egress.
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
`MemoryCacheAdapter`), still exported for `apps/web`. Delete it with `@blento/schema`.
