/** Public types of `@blento/sources`: the caller's context, results and diagnostics. */
import type { lexicons } from '@atmo-dev/kit/page';
import type { KnownMethod, Output } from './contracts.ts';
import type { DepRecorder } from './deps.ts';

/**
 * The source declarations, as loosely as TypeScript needs them to infer a result type. Stored
 * values (the generated `page.atmo` types) are assignable; the exact shape is checked at runtime
 * against the lexicon.
 */
export interface RepoRecordsSource {
	$type: 'page.atmo.source#repoRecords';
	collection: string;
	repo?: string;
	limit?: number;
	order?: string;
}
export interface QuerySource<M extends string = string> {
	$type: 'page.atmo.source#query';
	target: { $type: string };
	method: M;
	params?: unknown;
}
export interface RouteRecordSource {
	$type: 'page.atmo.source#routeRecord';
	collection: string;
	param?: string;
	repo?: string;
	filter?: { $type: string };
}
export interface LatestRecordSource {
	$type: 'page.atmo.source#latestRecord';
	collection: string;
	repo?: string;
}
export interface OwnerDidSource {
	$type: 'page.atmo.source#ownerDid';
}
export interface RecordRefSource {
	$type: 'page.atmo.content#recordRef';
	uri?: string;
	context?: { $type: string };
}

/** Everything `resolveSource` accepts. Anything else resolves to `unavailable` (`unsupported`). */
export type AnySource =
	| RepoRecordsSource
	| QuerySource
	| RouteRecordSource
	| LatestRecordSource
	| OwnerDidSource
	| RecordRefSource;

export type Input = lexicons.PageAtmoDefs.Input;
export type GeneratedChildren = lexicons.PageAtmoDefs.GeneratedChildren;

/** A record the caller already holds, as `getRecord` or `listRecords` would return it. */
export interface KnownRecord {
	uri: string;
	cid?: string;
	value: unknown;
}

/**
 * Records the application has already read (from its own index, or for another purpose), so the
 * resolver does not read them again. Not counted against the budget.
 */
export interface KnownRecords {
	/** Single records. `#recordRef`, `#routeRecord` and record references answer from these. */
	records?: readonly KnownRecord[];
	/**
	 * Complete listings of one collection in one repository. `#repoRecords` and `#latestRecord`
	 * answer from these (ordered by record key) instead of `listRecords`. Hand in a collection
	 * only when the list has every record.
	 */
	collections?: readonly { repo: string; collection: string; records: readonly KnownRecord[] }[];
}

/** A cached response body. Plain JSON, so any key-value store can hold it as a string. */
export interface CacheEntry {
	data: unknown;
	/** ISO time of the network read. */
	fetchedAt: string;
	/** Epoch milliseconds. Entries past it are ignored, so a store without expiry still works. */
	expiresAt: number;
}

/** The pluggable cache. Keys are opaque strings; `ttl` is in seconds. Errors count as a miss. */
export interface SourceCache {
	get(key: string): Promise<CacheEntry | undefined | null> | CacheEntry | undefined | null;
	set(key: string, entry: CacheEntry, ttl: number): Promise<void> | void;
}

export interface Budget {
	/** One request. Default 10 000. */
	requestTimeoutMs: number;
	/** One response body. Default 2 000 000. */
	maxResponseBytes: number;
	/** Pages followed for one collection or list. Default 10. */
	maxPages: number;
	/** Records asked for per `listRecords` page, 1 to 100. Default 100. */
	pageSize: number;
	/** Network requests through one context object, cache hits not counted. Default 100. */
	maxRequests: number;
}

/**
 * What the caller knows and allows. Use one context object per page render: identical requests
 * made through the same object are shared, in flight and afterwards.
 */
export interface ResolveContext {
	/** DID of the repository that holds the page. */
	ownerDid: string;
	/** Path parameters of the current route, for `#routeRecord` (for example `{ rkey }`). */
	routeParams?: Readonly<Record<string, string>>;
	/** Default: the global `fetch`. */
	fetch?: typeof fetch;
	/** Default: a memory cache that lives as long as this context object. */
	cache?: SourceCache;
	signal?: AbortSignal;
	now?: () => Date;
	/**
	 * True: `view: 'upcoming'` keeps events that are over, so the result does not depend on when
	 * it is resolved; the renderer filters by the time the page is shown, then applies
	 * `maxItems`. The list is soonest first and not cut by `maxItems` (only by the source's
	 * `limit`): a cut made before knowing the time could drop the nearest upcoming events.
	 * Default false.
	 */
	keepPast?: boolean;
	/**
	 * Origins that `#endpoint` and `#didService` queries may call. Absent: any public HTTPS origin
	 * on the default port. A listed origin is used as given, port included. A PDS found in a DID
	 * document only has to be a public HTTPS origin, unless `restrictPds` is set.
	 */
	allowedOrigins?: readonly string[];
	/**
	 * Compatible services to try, in order, when a query's own origin fails (network error,
	 * timeout, 5xx, 429). Keyed by the stored origin. Never used for an empty answer, a refused
	 * request, or a request that continues a cursor.
	 */
	fallbackOrigins?: Readonly<Record<string, readonly string[]>>;
	/**
	 * True: `allowedOrigins` also limits the PDS hosts (and `did:web` hosts) found through DID
	 * documents, so `#pds`, `#repoRecords` and `#recordRef` only read from listed hosts. Default
	 * false: a repository may live on any public host.
	 */
	restrictPds?: boolean;
	/** Default `https://plc.directory`. */
	plcDirectory?: string;
	/**
	 * Origin of a `com.atproto.identity.resolveHandle` service, used for AT URIs that name their
	 * repository by handle (`at://alice.example.com/…`) in `#recordRef` and in query parameters.
	 * Default `https://public.api.bsky.app`. Answers are cached for an hour.
	 */
	handleResolver?: string;
	/** Records the caller already holds; see `KnownRecords`. */
	known?: KnownRecords;
	/** Seconds a response stays fresh when the input names no `freshness.maxAge`. Default 300. */
	defaultMaxAge?: number;
	/**
	 * Lower bound in seconds for every lifetime, whatever an input or caller asks for. A server
	 * sets this (for example 60) so that `maxAge: 0` cannot turn the cache off. Default 0.
	 * Lifetimes are capped at one day.
	 */
	minMaxAge?: number;
	budget?: Partial<Budget>;
	/**
	 * Gets every dependency the resolver reads, with its status (`deps.ts`): records and
	 * listings (handed-in `known` records too), queries by what they read, the clock of
	 * `upcoming` lists. Absent: nothing is recorded.
	 */
	deps?: DepRecorder;
}

export type DiagnosticCode =
	/** The declaration is of a type this package does not know. */
	| 'unsupported'
	/** The declaration or its parameters are malformed; nothing was requested. */
	| 'invalid'
	/** The destination is not allowed; nothing was requested. */
	| 'denied'
	/** The record, repository or service does not exist, or the record did not pass its filter. */
	| 'notFound'
	/** The service refused the request (4xx). */
	| 'rejected'
	| 'rateLimited'
	/** Network failure, timeout or 5xx. */
	| 'network'
	/** The answer is not JSON, too large, or does not match the method's lexicon. */
	| 'invalidResponse'
	/** More data exists than the runtime budget allowed to read. */
	| 'budgetExceeded'
	| 'aborted';

export interface Diagnostic {
	code: DiagnosticCode;
	message: string;
	/** The origin that was asked, when a request was made. */
	endpoint?: string;
}

export interface Loaded<T> {
	/** `partial`: usable data, but less than asked for; see `diagnostics`. */
	status: 'ok' | 'partial';
	data: T;
	/**
	 * What `data` is: the method NSID of a query, the collection NSID of records. Renderers pick
	 * their view by it.
	 */
	type: string;
	/**
	 * True: `data` passed the atcute validator for `type`. False: the method is not known to this
	 * package and `data` is whatever JSON the service sent; check it before use.
	 */
	validated: boolean;
	/** The origin that answered, which may be a fallback. */
	endpoint: string;
	fetchedAt: string;
	cached: boolean;
	/** Present when the service has more. Pass it back together with `endpoint`. */
	cursor?: string;
	diagnostics: Diagnostic[];
}

export interface Unavailable {
	status: 'unavailable';
	data?: undefined;
	diagnostics: Diagnostic[];
}

export type SourceResult<T = unknown> = Loaded<T> | Unavailable;

/** One record. `value` is typed only after `isRecord(entry, collection)`. */
export interface RecordEntry {
	uri: string;
	cid?: string;
	repo: string;
	collection: string;
	rkey: string;
	value: unknown;
	/**
	 * `valid` / `invalid`: checked against the collection's lexicon. `unknown`: this package has no
	 * validator for the collection.
	 */
	validation: 'valid' | 'invalid' | 'unknown';
}

export interface RecordList {
	records: RecordEntry[];
}

/** The data a source resolves to, as far as its type says. */
export type DataOf<S> = S extends { $type: 'page.atmo.source#query'; method: infer M }
	? M extends KnownMethod
		? Output<M>
		: unknown
	: S extends { $type: 'page.atmo.source#repoRecords' }
		? RecordList
		: S extends {
					$type:
						| 'page.atmo.source#routeRecord'
						| 'page.atmo.source#latestRecord'
						| 'page.atmo.content#recordRef';
			  }
			? RecordEntry
			: S extends { $type: 'page.atmo.source#ownerDid' }
				? string
				: unknown;

export interface SourceOptions {
	/** Continue a list. Pass the `endpoint` of the result the cursor came from as well. */
	cursor?: string;
	endpoint?: string;
	/** Seconds; 0 skips the cache. Default: `ctx.defaultMaxAge`. */
	maxAge?: number;
}

/** One generated child of a list. Links and rendering are the application's. */
export type BoundItem =
	| {
			kind: 'record';
			record: RecordEntry;
			/** For an RSVP in an `upcoming` list: the event it answers. */
			subject?: RecordEntry;
			/** Set when the binding names an item page: link there with `rkey` as the parameter. */
			itemPage?: { page: string; rkey: string };
	  }
	| { kind: 'item'; value: unknown };

export interface GeneratedItems {
	status: 'ok' | 'partial' | 'unavailable';
	items: BoundItem[];
	/** The binding's rendering hint, passed through. */
	view?: string;
	/** Method or collection NSID of the input. */
	type?: string;
	validated: boolean;
	diagnostics: Diagnostic[];
}
