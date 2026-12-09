/**
 * In-process renders for the page store (planning/page-cache.md §1, §5). The build appends a
 * small module to the Worker (`scripts/append-render-queue.mjs`) that registers the Worker's own
 * `fetch` here, with a random token made when the isolate starts. A store render is a request
 * through that `fetch` carrying the token: the whole app renders it (hooks, layout, CSP), so the
 * stored HTML is what a visitor would get, for any host. The token never leaves the isolate, so
 * no request from outside can pose as one.
 */
import type { RenderDeps } from '../deps.server.ts';

export const INTERNAL_HEADER = 'x-atmo-internal';
/** Names one render, so the page's `load` can hand its dependencies back. */
export const RENDER_ID_HEADER = 'x-atmo-render-id';
/**
 * The site's own not-found page: the site's address with this header renders the 404 a visitor
 * gets for a path the site does not have. Honoured only on an internal render, so no site path
 * is reserved for it.
 */
export const NOT_FOUND_HEADER = 'x-atmo-not-found';

/** True when the store asked for the site's not-found page. */
export const wantsNotFound = (request: Request) =>
	isInternal(request) && request.headers.get(NOT_FOUND_HEADER) === '1';

interface Internal {
	token: string;
	render: (request: Request) => Promise<Response>;
}

const slot = globalThis as unknown as { __atmoInternal?: Internal };

/** The registered renderer, or undefined outside a built Worker (vite dev, tests). */
export const internal = (): Internal | undefined => slot.__atmoInternal;

/** For tests: a renderer of their own. */
export function setInternal(value: Internal | undefined) {
	slot.__atmoInternal = value;
}

/** True when `request` was made by the store itself in this isolate. */
export function isInternal(request: Request): boolean {
	const token = slot.__atmoInternal?.token;
	return !!token && request.headers.get(INTERNAL_HEADER) === token;
}

/** What each render's `load` reported, by render id. Entries are taken once. */
const reported = new Map<string, RenderReport>();

export interface RenderReport extends Partial<RenderDeps> {
	/** The DID whose site was rendered: the store refuses a render of any other (B1). */
	did: string;
	/** Internal links of the page: paths of the same site under the render's base. */
	links?: string[];
	/** The site's canonical URL, when it names one (a custom domain candidate). */
	canonical?: string;
	/** On the home page: every path of the site (`sitePaths`), for its not-found copy. */
	routes?: string[];
}

/** Adds to the report of this render; a report for another DID replaces it. */
export function report(request: Request, value: RenderReport) {
	const id = request.headers.get(RENDER_ID_HEADER);
	if (!id || !isInternal(request)) return;
	const found = reported.get(id);
	reported.set(id, found && found.did === value.did ? { ...found, ...value } : value);
	// Bounded: a render whose report is never taken (it threw) does not stay.
	if (reported.size > 1000) reported.delete(reported.keys().next().value!);
}

export function take(id: string): RenderReport | undefined {
	const value = reported.get(id);
	reported.delete(id);
	return value;
}
