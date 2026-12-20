import { json } from '@sveltejs/kit';
import { articleUrl } from '#lib/page-editor/article-input.ts';
import { discoverArticle } from '#lib/page-editor/article-discovery.server.ts';

const headers = { 'Cache-Control': 'private, no-store' };

// Guest editor too. Require a same-origin scripted request, not a crawlable URL or an
// embeddable GET. Never pass the incoming cookies, headers or SvelteKit fetch upstream.
export async function GET({ request, url }) {
	const site = request.headers.get('sec-fetch-site');
	if (request.headers.get('x-atmo-discovery') !== 'articles' || (site && site !== 'same-origin'))
		return json({}, { status: 403, headers });
	const target = articleUrl(url.searchParams.get('url') ?? '');
	if (!target) return json({}, { status: 400, headers });
	try {
		return json(await discoverArticle(target.href, request.signal), { headers });
	} catch {
		return json({}, { status: 502, headers });
	}
}
