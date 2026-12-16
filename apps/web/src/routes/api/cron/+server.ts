import { getPlatform } from '#lib/server/platform.ts';
import { timingSafeEqual } from 'node:crypto';
import { contrail, ensureInit } from '#lib/contrail/index.ts';
import { pruneD1Sessions } from '@svelte-atproto/oauth/server/stores/cloudflare';
import { renderTick } from '#lib/atmo/store/triggers.ts';
import type { RequestHandler } from './$types';

function safeEqual(a: string, b: string): boolean {
	const aBuf = new TextEncoder().encode(a);
	const bBuf = new TextEncoder().encode(b);
	if (aBuf.length !== bBuf.length) return false;
	return timingSafeEqual(aBuf, bBuf);
}

export const POST: RequestHandler = async ({ request }) => {
	const platform = getPlatform();
	const secret = request.headers.get('X-Cron-Secret') ?? '';
	const expected = platform!.env.CRON_SECRET ?? '';
	if (!expected || !safeEqual(secret, expected)) {
		return new Response('Unauthorized', { status: 401 });
	}

	const db = platform!.env.DB;
	await ensureInit(db);
	// The triggers run even when the ingest fails: the timer must keep copies (and the asset
	// chunks they name) renewed. The failure is still reported (a 500) after them.
	let ingestError: unknown;
	try {
		await contrail.ingest({}, db);
	} catch (error) {
		ingestError = error;
	}

	// Re-render triggers of the page store (lib/atmo/store/triggers.ts), after the ingest so the
	// renders see what it wrote: changed site records, gone accounts, due sites.
	const { RENDER_DB, RENDER_QUEUE, PAGES } = platform.env;
	if (RENDER_DB && RENDER_QUEUE) {
		try {
			const tick = await renderTick({
				index: db,
				db: RENDER_DB,
				queue: RENDER_QUEUE as never,
				kv: PAGES as never
			});
			console.log(
				`render triggers: new=${tick.new} changed=${tick.changed} revived=${tick.revived}` +
					` timer=${tick.timer} version=${tick.version} gone=${tick.gone}` +
					`${tick.behind ? ' behind' : ''}` +
					`${tick.capped ? ' capped' : ''}`
			);
		} catch (error) {
			console.error('render triggers failed', error);
		}
	}

	// Once a day (the cron runs every five minutes): drop OAuth sessions nobody used for 400 days.
	const now = new Date();
	const oauthDb = platform.env.OAUTH_DB;
	if (oauthDb && now.getUTCHours() === 3 && now.getUTCMinutes() < 5) {
		await pruneD1Sessions(oauthDb).catch((error) => console.error('OAuth session prune', error));
	}

	if (ingestError) throw ingestError;
	return new Response('OK');
};
