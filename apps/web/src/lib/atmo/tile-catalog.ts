// Browser-only adapter to the store's public, moderated API (tools.atmo.apps.*, see the
// atmo-apps lexicons). No account or PDS credentials, and nothing is sent but the query.
import type { TilePointer } from '@atmo-dev/kit/tiles-data';
import { tilePointer, tileStore, tileUrl } from '../page/webtile.ts';

export type App = {
	pointer: TilePointer;
	name: string;
	/** `@handle`, or the DID when the store has no handle for it. */
	author: string;
	description?: string;
	/** From the store's image CDN; https only. */
	screenshot?: string;
	icon?: string;
	categories: string[];
	/** Its page on apps.atmo.tools. */
	url: string;
};

const https = (value: unknown) => {
	if (typeof value !== 'string' || value.length > 2000) return;
	try {
		return new URL(value).protocol === 'https:' ? value : undefined;
	} catch {
		return;
	}
};

/**
 * An app from the store, or nothing for one a label covers (the store's own rule: never show a
 * covered app's name or pictures before the reader chose to) and for anything malformed.
 */
export function appOf(value: unknown): App | undefined {
	if (!value || typeof value !== 'object') return;
	const app = value as Record<string, unknown>;
	if (
		app.covered ||
		(app.labels !== undefined && (!Array.isArray(app.labels) || app.labels.length))
	)
		return;
	const pointer = tilePointer(app);
	if (!pointer?.cid || typeof app.name !== 'string' || !app.name.trim()) return;
	const author = app.author as { did?: unknown; handle?: unknown } | undefined;
	const handle =
		author?.did === pointer.did && typeof author.handle === 'string' ? author.handle : '';
	const categories = Array.isArray(app.categories)
		? app.categories
				.filter((c): c is string => typeof c === 'string' && /^[a-z0-9-]{1,32}$/.test(c))
				.slice(0, 8)
		: [];
	return {
		pointer,
		name: app.name.replace(/\s+/g, ' ').trim().slice(0, 100),
		author: handle ? `@${handle.slice(0, 253)}` : pointer.did,
		...(typeof app.description === 'string' &&
			app.description.trim() && { description: app.description.trim().slice(0, 300) }),
		...(https(app.screenshot) && { screenshot: https(app.screenshot) }),
		...(https(app.icon) && { icon: https(app.icon) }),
		categories,
		url: tileUrl(pointer)
	};
}

type Method = 'getApp' | 'search' | 'listTrending' | 'listPopular' | 'listNew';
async function catalog(method: Method, params: Record<string, string>, signal: AbortSignal) {
	const response = await fetch(
		`${tileStore}/xrpc/tools.atmo.apps.${method}?${new URLSearchParams(params)}`,
		{
			credentials: 'omit',
			redirect: 'error',
			referrerPolicy: 'no-referrer',
			signal: AbortSignal.any([signal, AbortSignal.timeout(8000)])
		}
	);
	if (!response.ok) throw new Error('Mini-app unavailable');
	return (await response.json()) as { app?: unknown; apps?: unknown[]; cursor?: unknown };
}

export type Listing = 'listTrending' | 'listPopular' | 'listNew';
export type Page = { apps: App[]; cursor?: string };

/** One page of a listing or a search, covered and malformed apps left out. */
export async function browseTiles(
	{
		list = 'listTrending',
		q = '',
		category,
		cursor,
		limit = 24
	}: { list?: Listing; q?: string; category?: string; cursor?: string; limit?: number },
	signal: AbortSignal
): Promise<Page> {
	const text = q.trim().slice(0, 100);
	const params: Record<string, string> = { limit: String(limit) };
	if (text) params.q = text;
	if (category) params.category = category.slice(0, 32);
	if (cursor) params.cursor = cursor.slice(0, 512);
	const result = await catalog(text ? 'search' : list, params, signal);
	const apps = (Array.isArray(result.apps) ? result.apps : [])
		.slice(0, 50)
		.flatMap((entry) => appOf(entry) ?? []);
	return {
		apps,
		...(typeof result.cursor === 'string' && result.cursor && { cursor: result.cursor })
	};
}

export async function searchTiles(text: string, signal: AbortSignal) {
	return (await browseTiles({ list: 'listPopular', q: text, limit: 12 }, signal)).apps;
}

/** Categories that at least two of these apps share, most used first. */
export function sharedCategories(apps: App[], max = 8) {
	const counts = new Map<string, number>();
	for (const app of apps)
		for (const category of new Set(app.categories))
			counts.set(category, (counts.get(category) ?? 0) + 1);
	return [...counts]
		.filter(([, count]) => count >= 2)
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
		.slice(0, max)
		.map(([name]) => name);
}

// The store's decision is asked once per page view and tile, not on every restart.
const checked = new Map<string, Promise<App | undefined>>();

/** Check the store's current moderation decision, then pin the actual download to that revision. */
export function allowedTile(pointer: TilePointer, signal: AbortSignal) {
	const key = `${pointer.uri} ${pointer.cid ?? ''}`;
	let found = checked.get(key);
	if (!found) {
		found = (async () => {
			const { app } = await catalog('getApp', { uri: pointer.uri }, new AbortController().signal);
			const allowed = appOf(app);
			if (
				!allowed ||
				allowed.pointer.uri !== pointer.uri ||
				(pointer.cid && allowed.pointer.cid !== pointer.cid)
			)
				return;
			return allowed;
		})();
		checked.set(key, found);
		// A failure is not remembered: a later attempt asks again.
		found.catch(() => checked.delete(key));
	}
	return new Promise<App | undefined>((resolve, reject) => {
		if (signal.aborted) return reject(signal.reason);
		signal.addEventListener('abort', () => reject(signal.reason), { once: true });
		found.then(resolve, reject);
	});
}

/** For tests: forget what the store said. */
export function forgetTiles() {
	checked.clear();
}
