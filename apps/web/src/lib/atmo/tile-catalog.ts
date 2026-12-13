// Browser-only adapter to the store's public, moderated API. No account or PDS credentials.
import type { TilePointer } from '@atmo-dev/kit/tiles-data';
import { tilePointer, tileStore } from '../page/webtile.ts';

export type App = { pointer: TilePointer; name: string; author: string };
function appOf(value: unknown): App | undefined {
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
	return {
		pointer,
		name: app.name.trim().slice(0, 100),
		author: handle ? `@${handle.slice(0, 253)}` : pointer.did
	};
}

async function catalog(
	method: 'getApp' | 'search' | 'listPopular',
	params: Record<string, string>,
	signal: AbortSignal
) {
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
	return (await response.json()) as { app?: unknown; apps?: unknown[] };
}

export async function searchTiles(text: string, signal: AbortSignal) {
	const q = text.trim().slice(0, 100);
	const { apps } = await catalog(
		q ? 'search' : 'listPopular',
		q ? { q, limit: '12' } : { limit: '12' },
		signal
	);
	return (Array.isArray(apps) ? apps : []).slice(0, 12).flatMap((entry) => appOf(entry) ?? []);
}

/** Check the store's current moderation decision, then pin the actual download to that revision. */
export async function allowedTile(pointer: TilePointer, signal: AbortSignal) {
	const { app } = await catalog('getApp', { uri: pointer.uri }, signal);
	const found = appOf(app);
	if (
		!found ||
		found.pointer.uri !== pointer.uri ||
		(pointer.cid && found.pointer.cid !== pointer.cid)
	)
		return;
	return found;
}
