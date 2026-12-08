/**
 * The `@blento/sources` context for one page render (docs/phase-2.md, PR 2). Server only.
 *
 * - Cache: Workers KV `USER_DATA_CACHE`, keys `sources:1:…`. It is bound in every environment
 *   already and holds the app's other short-lived per-user data (`github:`, `rss:`, …), so no new
 *   resource has to be created before a deploy. Without KV (plain `vite dev`) each render gets the
 *   package's memory cache.
 * - `allowedOrigins`: the AppView, api.atmo.tools, atmo.rsvp and stream.place. `#endpoint` and
 *   `#didService` queries go nowhere else, so a page record cannot make the Worker call arbitrary
 *   hosts (or itself). PDS reads go to the host the DID document names, as the README says.
 * - `restrictPds` stays off: on Workers a fetch cannot reach private addresses, and a repository
 *   may live on any public PDS.
 * - `minMaxAge: 60`: `maxAge: 0` in a record cannot turn the cache off.
 */
import {
	ATMO_RSVP,
	BSKY_APPVIEW,
	kvCache,
	TOOLS_ATMO,
	type DepRecorder,
	type KnownRecords,
	type ResolveContext,
	type SourceCache
} from '@blento/sources';
import { PUBLIC_HANDLE_RESOLVER_URL } from '$app/env/public';
import { BSKY_API_URL, PLC_URL } from '#lib/atproto/settings.ts';
import { cachedDocument, rememberDocument } from '#lib/atproto/did-documents.ts';

export const STREAM_PLACE = 'https://stream.place';

const origin = (url: string) => {
	try {
		return new URL(url).origin;
	} catch {
		return undefined;
	}
};

/** The origins `#endpoint` queries may call. */
export function allowedOrigins(): string[] {
	// Stored sources name the public AppView; an override of it (an isolated network) is added.
	const list = [BSKY_APPVIEW, BSKY_API_URL, TOOLS_ATMO, ATMO_RSVP, STREAM_PLACE];
	// An isolated network (the fixture stand-in, Snowglobe) answers as PLC and PDS on a local
	// origin; listing it is what lets the resolver reach it.
	if (PLC_URL !== 'https://plc.directory') list.push(PLC_URL);
	return [...new Set(list.map(origin).filter((value): value is string => !!value))];
}

const DOCUMENT_KEY = /^sources:1:(https:\/\/.+(?:\/did:[a-z]+:[^/]+|\/did\.json))$/;

/**
 * The KV cache, with DID documents also kept per isolate and shared with the legacy reads
 * (`getPDS`, `#lib/atproto/did-documents.ts`): one resolution per DID for a whole render, and
 * across renders in the same isolate. Both use the same keys and entries in KV.
 */
export function sharedCache(cache: SourceCache | undefined): SourceCache | undefined {
	if (!cache) return undefined;
	return {
		get: async (key) => {
			const url = DOCUMENT_KEY.exec(key)?.[1];
			return (url && (await cachedDocument(url, false))) || cache.get(key);
		},
		set: (key, entry, ttl) => {
			const url = DOCUMENT_KEY.exec(key)?.[1];
			if (url) rememberDocument(url, entry);
			return cache.set(key, entry, ttl);
		}
	};
}

export function sourceContext(options: {
	did: string;
	platform?: App.Platform;
	routeParams?: Record<string, string>;
	known?: KnownRecords;
	/** Gets every dependency the render reads (`deps.server.ts`). */
	deps?: DepRecorder;
}): ResolveContext {
	const kv = options.platform?.env?.USER_DATA_CACHE;
	const waitUntil = options.platform?.ctx?.waitUntil?.bind(options.platform.ctx);
	return {
		ownerDid: options.did,
		routeParams: options.routeParams,
		cache: sharedCache(kv ? kvCache(kv as never, { waitUntil }) : undefined),
		allowedOrigins: allowedOrigins(),
		minMaxAge: 60,
		plcDirectory: PLC_URL,
		handleResolver: PUBLIC_HANDLE_RESOLVER_URL || BSKY_API_URL,
		known: options.known,
		deps: options.deps,
		// "Upcoming" lists keep past events: the page is the same whenever it is rendered, and the
		// cards drop what is over in the browser (planning/page-cache.md §7.3).
		keepPast: true
	};
}
