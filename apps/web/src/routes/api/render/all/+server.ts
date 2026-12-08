/**
 * The batch fill (planning/page-cache.md §5): every DID with Blento or `page.atmo` records in the
 * index is enqueued for a store render. Admin only (`X-Render-Secret`). `?after=<did>&limit=<n>`
 * enqueues one slice; the answer names the last DID, to continue from.
 */
import { json } from '@sveltejs/kit';
import { getPlatform } from '#lib/server/platform.ts';
import { enqueue, siteDids } from '#lib/atmo/store/queue.ts';
import { allowed } from '../auth.ts';

export async function POST({ request, url }) {
	const platform = getPlatform();
	if (!allowed(request, platform.env.RENDER_SECRET, false)) {
		return new Response('Unauthorized', { status: 401 });
	}
	const { RENDER_QUEUE, DB, RENDER_DB } = platform.env;
	if (!RENDER_QUEUE || !DB || !RENDER_DB) return new Response('No render queue', { status: 503 });
	const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 10_000, 1), 10_000);
	const dids = await siteDids(DB, { after: url.searchParams.get('after') ?? undefined, limit });
	const sent = await enqueue(RENDER_DB, RENDER_QUEUE, dids, 'batch');
	return json(
		{ found: dids.length, enqueued: sent, last: dids.at(-1) ?? null },
		{ headers: { 'Cache-Control': 'private, no-store' } }
	);
}
