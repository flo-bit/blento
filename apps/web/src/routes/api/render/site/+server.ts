/**
 * Renders one site into the page store (lib/atmo/store/render.ts). Called by the queue consumer
 * in this isolate, or by an admin with `X-Render-Secret` (`{ did, paths? }`).
 */
import { json } from '@sveltejs/kit';
import { getPlatform } from '#lib/server/platform.ts';
import { renderSite } from '#lib/atmo/store/render.ts';
import { isRenderMessage } from '#lib/atmo/store/queue.ts';
import { allowed } from '../auth.ts';

export async function POST({ request }) {
	const platform = getPlatform();
	if (!allowed(request, platform.env.RENDER_SECRET, true)) {
		return new Response('Unauthorized', { status: 401 });
	}
	const { PAGES, DB } = platform.env;
	if (!PAGES || !DB) return new Response('No page store', { status: 503 });
	const message = await request.json().catch(() => null);
	if (!isRenderMessage(message)) return new Response('Bad message', { status: 400 });
	const result = await renderSite(
		message.did,
		{ kv: PAGES as never, db: DB },
		{
			platform,
			paths: message.paths,
			customDomains: message.customDomains
		}
	);
	console.log(
		`render store ${result.did} ${message.reason}: ${result.outcome}` +
			`${result.reason ? ` (${result.reason})` : ''} pages=${result.pages.length}` +
			` kv=${result.writes.kv} deps=${result.deps} ${result.ms}ms`
	);
	return json(result, { headers: { 'Cache-Control': 'private, no-store' } });
}
