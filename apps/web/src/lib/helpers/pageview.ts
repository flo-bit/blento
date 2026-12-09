/**
 * Page views are counted where a page is served (hooks.server.ts), not in `load`: a page from the
 * page cache (and later a stored copy) never runs `load`. The render names the page in an
 * internal header that travels with the cached response; the serve path reads it, counts the
 * view and removes the header.
 */
import { logPageview } from './analytics.ts';

export const PAGEVIEW_HEADER = 'x-atmo-pageview';

export interface PageviewTag {
	did: string;
	handle: string;
	page: string;
}

/** The header value for `setHeaders` (ASCII only: every part is URI-encoded). */
export function pageviewHeader(tag: PageviewTag): Record<string, string> {
	const value = [tag.did, tag.handle, tag.page].map(encodeURIComponent).join(' ');
	return { [PAGEVIEW_HEADER]: value };
}

export function parsePageview(value: string | null): PageviewTag | undefined {
	const parts = value?.split(' ');
	if (parts?.length !== 3) return undefined;
	try {
		const [did, handle, page] = parts.map(decodeURIComponent);
		return did ? { did, handle, page } : undefined;
	} catch {
		return undefined;
	}
}

/**
 * Counts a served page view once and returns the response without the internal header. Only
 * full page loads count: data requests, sub-requests and errors do not.
 */
export function countPageview(
	event: { request: Request; isDataRequest: boolean; isSubRequest: boolean },
	response: Response,
	platform: App.Platform | undefined
): Response {
	if (!response.headers.has(PAGEVIEW_HEADER)) return response;
	const tag = parsePageview(response.headers.get(PAGEVIEW_HEADER));
	let out = response;
	try {
		response.headers.delete(PAGEVIEW_HEADER);
	} catch {
		// Immutable headers (a cached response): copy them.
		out = new Response(response.body, response);
		out.headers.delete(PAGEVIEW_HEADER);
	}
	if (
		tag &&
		event.request.method === 'GET' &&
		!event.isDataRequest &&
		!event.isSubRequest &&
		// A 304 from the page store is a view of a copy the browser already has.
		(response.status === 200 || response.status === 304)
	) {
		logPageview(platform, { ...tag, request: event.request });
	}
	return out;
}
