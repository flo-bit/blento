import { json } from '@sveltejs/kit';
import { fetchPreviewDocument, tags } from '#lib/helpers/link-preview.ts';
import { youtubeChannel } from '#lib/page/youtube-channel.ts';

const headers = { 'Cache-Control': 'private, no-store' };

/** A deliberate editor action, also for guests. No arbitrary URL, cookies or viewer-time lookup. */
export async function GET({ request, url }) {
	const site = request.headers.get('sec-fetch-site');
	if (request.headers.get('x-atmo-discovery') !== 'youtube' || (site && site !== 'same-origin'))
		return json({}, { status: 403, headers });
	const handle = url.searchParams.get('handle');
	if (!handle || !/^[A-Za-z0-9_.-]{1,30}$/.test(handle) || !/[A-Za-z0-9]/.test(handle))
		return json({}, { status: 400, headers });
	const source = `https://www.youtube.com/@${handle}`;
	try {
		const { text } = await fetchPreviewDocument(source, fetch, {
			signal: AbortSignal.any([request.signal, AbortSignal.timeout(6000)]),
			types: new Set(['text/html']),
			allowed: (hop) =>
				hop.origin === 'https://www.youtube.com' &&
				hop.pathname === `/@${handle}` &&
				!hop.username &&
				!hop.password
		});
		const head = text.split(/<\/head\s*>|<body\b/i, 1)[0].replace(/<!--[^]*?-->/g, '');
		for (const tag of tags(head, 'link')) {
			if (
				!tag.rel?.toLowerCase().split(/\s+/).includes('alternate') ||
				!/^application\/(?:rss|atom)\+xml$/i.test(tag.type) ||
				!tag.href
			)
				continue;
			const alternate = new URL(tag.href, source);
			if (alternate.pathname !== '/feeds/videos.xml' || alternate.protocol !== 'https:') continue;
			const channel = youtubeChannel(alternate.href);
			if (channel && 'id' in channel) return json(channel, { headers });
		}
	} catch {
		return json({}, { status: 502, headers });
	}
	return json({}, { status: 404, headers });
}
