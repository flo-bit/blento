import { dev } from '$app/env';
import { json } from '@sveltejs/kit';
import { exploreOption } from '#lib/page-blocks/stickers/records.ts';

// Run Atmo Stickers on its default port and start this app with
// VITE_LOCAL_STICKERS=true to opt in. Never fall through to production locally.
const local = 'http://127.0.0.1:5328';
const production = 'https://stickers.atmo.pink';
const headers = { 'cache-control': 'no-store' };

export async function GET({ url, platform }: { url: URL; platform?: Pick<App.Platform, 'env'> }) {
	const catalog = import.meta.env.VITE_LOCAL_STICKERS;
	const origin = dev
		? catalog === 'true'
			? local
			: catalog === 'hosted'
				? production
				: null
		: url.hostname === 'atmo.page'
			? production
			: null;
	if (!origin) return json({ items: [] }, { headers });
	const target = new URL('/api/explore', origin);
	const start = Number(url.searchParams.get('start'));
	if (!Number.isInteger(start) || start < 0 || start > 1_000_000)
		return json({ items: [] }, { status: 400, headers });
	target.searchParams.set('q', (url.searchParams.get('q') ?? '').trim().slice(0, 160));
	target.searchParams.set('start', String(start));
	try {
		// A fresh anonymous GET, never the incoming request or its cookies. Workers
		// support manual redirects; reject any redirect instead of following it.
		const service = !dev && platform?.env.STICKER_CATALOG;
		const options = { redirect: 'manual', signal: AbortSignal.timeout(3500) } as const;
		const response = service
			? await service.fetch(target.href, options)
			: await fetch(target, { ...options, credentials: 'omit' });
		if (!response.ok) throw new Error();
		const page = await response.json();
		if (page.unavailable || !Array.isArray(page.items)) throw new Error();
		const items = page.items.slice(0, 30).flatMap((item: unknown) => {
			const result = exploreOption(
				item,
				(did, cid) => `https://cdn.bsky.app/img/feed_thumbnail/plain/${did}/${cid}@webp`
			);
			if (!result) return [];
			if (origin === local) {
				const [, , did, , rkey] = result.uri.split('/');
				result.previewUrl = `${local}/sticker/${encodeURIComponent(did)}/${encodeURIComponent(rkey)}/${result.sticker ? 'sticker' : 'inline'}`;
			}
			return [result];
		});
		const cursor =
			Number.isInteger(page.next) && page.next > start && page.next <= 1_000_000
				? String(page.next)
				: undefined;
		return json({ items, cursor }, { headers });
	} catch {
		return json({ items: [] }, { status: 503, headers });
	}
}
