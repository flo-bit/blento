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
	type KnownRecords,
	type ResolveContext
} from '@blento/sources';
import { PUBLIC_HANDLE_RESOLVER_URL } from '$app/env/public';
import { BSKY_API_URL, PLC_URL } from '#lib/atproto/settings.ts';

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

export function sourceContext(options: {
	did: string;
	platform?: App.Platform;
	routeParams?: Record<string, string>;
	known?: KnownRecords;
}): ResolveContext {
	const kv = options.platform?.env?.USER_DATA_CACHE;
	const waitUntil = options.platform?.ctx?.waitUntil?.bind(options.platform.ctx);
	return {
		ownerDid: options.did,
		routeParams: options.routeParams,
		cache: kv ? kvCache(kv as never, { waitUntil }) : undefined,
		allowedOrigins: allowedOrigins(),
		minMaxAge: 60,
		plcDirectory: PLC_URL,
		handleResolver: PUBLIC_HANDLE_RESOLVER_URL || BSKY_API_URL,
		known: options.known
	};
}
