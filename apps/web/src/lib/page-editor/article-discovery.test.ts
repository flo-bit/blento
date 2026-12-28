import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GET } from '../../routes/api/article-discovery/+server.ts';
import {
	articleInput,
	likelyArticleInput,
	publicFeedUrl,
	singleArticleInput
} from './article-input.ts';
import { lookupArticles } from './article-lookup.ts';

const origin = 'https://garden.example';
const did = 'did:plc:abcdefghijklmnopqrstuvwx';
const publication = `at://${did}/site.standard.publication/garden`;
const alternate = '<link href="/feed" type="application/atom+xml" rel="alternate">';
const xml =
	'<?xml version="1.0"?>\n<!-- Updates --> <feed xmlns="http://www.w3.org/2005/Atom"></feed>';
const upstream = vi.fn<typeof fetch>();
const html = (head: string) =>
	new Response(`<head>${head}</head>`, { headers: { 'content-type': 'text/html' } });
const signal = new AbortController().signal;
function request(address: string, site = 'same-origin') {
	const url = new URL('https://atmo.page/api/article-discovery');
	url.searchParams.set('url', address);
	const request = new Request(url, {
		headers: { 'x-atmo-discovery': 'articles', 'sec-fetch-site': site, cookie: 'private=1' }
	});
	return GET({ url, request } as Parameters<typeof GET>[0]);
}

beforeEach(() => vi.stubGlobal('fetch', upstream));
afterEach(() => {
	vi.unstubAllGlobals();
	upstream.mockReset();
});

it('offers local hints without network requests and leaves other content alone', () => {
	for (const value of [
		'alice.leaflet.pub',
		'https://writing.pckt.blog/a',
		`${origin}/blog`,
		`${origin}/rss.xml`,
		publication
	])
		expect(likelyArticleInput(value)).toBe(true);
	for (const value of [
		'garden',
		'@garden.example',
		'https://example.com/photo',
		`at://${did}/app.bsky.feed.post/a`
	])
		expect(likelyArticleInput(value)).toBe(false);
	expect(articleInput('@garden.example')).toMatchObject({ actor: 'garden.example' });
	expect(articleInput('https://bsky.app/profile/garden.example')).toMatchObject({
		actor: 'garden.example'
	});
	expect(upstream).not.toHaveBeenCalled();
});

it.each([
	'http://127.1',
	'https://2130706433',
	'http://[::1]',
	'https://localhost',
	'https://a.internal',
	'https://a.lan',
	'https://10-1-2-3.example.org',
	'https://a.sslip.io',
	'https://user:pass@garden.example',
	'https://garden.example:444',
	'file:///home',
	`${origin}/${'a'.repeat(2048)}`
])('rejects unsafe input before any request: %.36s', async (value) => {
	expect(articleInput(value)).toBeUndefined();
	expect((await request(value)).status).toBe(400);
	expect(upstream).not.toHaveBeenCalled();
});

it('does not expose a cross-site endpoint or pass on private feed queries', async () => {
	expect((await request(origin, 'cross-site')).status).toBe(403);
	expect(upstream).not.toHaveBeenCalled();
	expect(publicFeedUrl(`${origin}/?feed=rss2`)).toBe(`${origin}/?feed=rss2`);
	expect(publicFeedUrl(`${origin}/feed?key=private`)).toBeUndefined();
});

it.each([
	'https://another.example/',
	'http://localhost/admin',
	`${origin}:8443/private`,
	'https://user@garden.example/'
])('checks each redirect to %s', async (location) => {
	upstream.mockResolvedValueOnce(Response.redirect(location));
	expect((await request(origin)).status).toBe(502);
	expect(upstream).toHaveBeenCalledTimes(1);
});

it.each([
	['/post/1', ''],
	['/', '<meta content="article" property="og:type">'],
	[
		'/blog',
		'<link rel="site.standard.document" href="at://did:plc:someone/site.standard.document/key">'
	],
	['/', '<script type="application/ld+json">{"@type":"BlogPosting"}</script>']
])('keeps individual articles with site-wide alternates: %s %s', async (path, head) => {
	upstream.mockResolvedValueOnce(html(`<title>Notes &amp; flowers</title>${alternate}${head}`));
	const response = await request(origin + path);
	expect(await response.json()).toEqual({
		kind: 'article',
		url: origin + path,
		...(head.includes('site.standard.document') && {
			document: 'at://did:plc:someone/site.standard.document/key'
		}),
		title: 'Notes & flowers'
	});
	expect(upstream).toHaveBeenCalledTimes(1);
});

it('verifies a blog alternate and a Standard.site well-known using only bounded reads', async () => {
	upstream.mockImplementation(async (url) => {
		switch (new URL(String(url)).pathname) {
			case '/':
				return html(`<title>Garden</title>${alternate}`);
			case '/feed':
				return new Response(xml, { headers: { 'content-type': 'application/atom+xml' } });
			case '/.well-known/site.standard.publication':
				return new Response(publication + '\n');
			default:
				throw Error('unexpected path');
		}
	});
	const response = await request(origin);
	expect(await response.json()).toEqual({
		kind: 'site',
		url: origin + '/',
		title: 'Garden',
		publication,
		feed: origin + '/feed'
	});
	expect(response.headers.get('cache-control')).toBe('private, no-store');
	expect(upstream).toHaveBeenCalledTimes(3);
	for (const [, init] of upstream.mock.calls) {
		expect(init?.signal).toBeInstanceOf(AbortSignal);
		expect(init?.redirect).toBe('manual');
		expect(new Headers(init?.headers).get('cookie')).toBeNull();
	}
});

it('handles direct RSS and Atom but not arbitrary XML or unsafe alternates', async () => {
	for (const body of [xml, '<rss version="2.0"><channel/></rss>']) {
		upstream.mockResolvedValueOnce(new Response(body));
		expect(await (await request(origin + '/updates')).json()).toMatchObject({
			kind: 'feed',
			feed: origin + '/updates'
		});
	}
	upstream.mockResolvedValueOnce(new Response('<sitemap/>'));
	expect(await (await request(origin + '/feed.xml')).json()).toMatchObject({ kind: 'link' });
	upstream
		.mockResolvedValueOnce(html(alternate.replace('/feed', 'http://127.0.0.1/admin')))
		.mockResolvedValueOnce(new Response('not a publication'));
	expect(await (await request(origin)).json()).toMatchObject({ kind: 'link' });
	expect(upstream.mock.calls.map(([url]) => String(url))).not.toContain('http://127.0.0.1/admin');
});

it('preserves the original link and fragment, including when discovery fails', async () => {
	const href = origin + '/entry#text';
	upstream
		.mockResolvedValueOnce(
			Response.json({ kind: 'article', url: origin + '/entry', title: 'Garden' })
		)
		.mockRejectedValueOnce(Error());
	expect(await lookupArticles(href, signal)).toEqual({ link: { href, title: 'Garden' } });
	expect(upstream.mock.calls[0][0]).toBe(
		`/api/article-discovery?url=${encodeURIComponent(origin + '/entry')}`
	);
	expect(await lookupArticles(href, signal)).toMatchObject({ link: { href } });
});

it('only hands off one whole public article input', () => {
	for (const input of [origin, '@garden.example', did, publication, 'garden.example/feed.xml'])
		expect(singleArticleInput(input)).toBeDefined();
	for (const input of [
		`${origin}/\nprivate`,
		`${origin}/https://other.example`,
		`${origin}/?url=https://other.example`,
		`${origin}/?token=private`,
		`@garden.example\r\n`,
		`${origin}/ ${origin}`
	])
		expect(singleArticleInput(input)).toBeUndefined();
	expect(upstream).not.toHaveBeenCalled();
});

it('never starts a publication lookup from a cancelled discovery response', async () => {
	const controller = new AbortController();
	upstream.mockImplementationOnce(async () => {
		controller.abort();
		return Response.json({ kind: 'site', url: origin, publication });
	});
	await expect(lookupArticles(origin, controller.signal)).rejects.toMatchObject({
		name: 'AbortError'
	});
	expect(upstream).toHaveBeenCalledTimes(1);
});

it('keeps signed URLs local and ignores cancelled handoffs', async () => {
	const href = `${origin}/feed?token=private`;
	expect(await lookupArticles(href, signal)).not.toHaveProperty('link');
	await expect(lookupArticles(origin, AbortSignal.abort())).rejects.toMatchObject({
		name: 'AbortError'
	});
	expect(upstream).not.toHaveBeenCalled();
});

it.each(['https://notes.substack.com/p/one', 'https://medium.com/@notes/one', origin + '/one'])(
	'extracts only preview data for %s',
	async (url) => {
		upstream.mockResolvedValueOnce(
			html(
				'<title>One</title><meta name="description" content="A summary"><meta property="og:image" content="/cover.jpg">'
			)
		);
		expect(await (await request(url)).json()).toEqual({
			kind: 'article',
			url,
			title: 'One',
			description: 'A summary',
			image: new URL('/cover.jpg', url).href
		});
	}
);

it('drops private images, signed destination URLs and unverifiable native references', async () => {
	upstream.mockResolvedValueOnce(
		html(
			'<title>One</title><meta property="og:image" content="https://garden.example/image?token=private">'
		)
	);
	expect(await (await request(origin + '/article')).json()).not.toHaveProperty('image');
	for (const suffix of ['?sk=secret', '#access_token=secret', '?signature=x'])
		expect(await lookupArticles(origin + '/article' + suffix, signal)).not.toHaveProperty('link');
	expect(upstream).toHaveBeenCalledTimes(1);
});

it.each(['/note', '/someone-else'])(
	'checks the document points back to the public page: %s',
	async (path) => {
		const document = `at://${did}/site.standard.document/note`;
		const url = origin + '/note';
		upstream
			.mockResolvedValueOnce(Response.json({ kind: 'article', url, title: 'Web', document }))
			.mockResolvedValueOnce(
				Response.json({
					id: did,
					service: [{ id: '#atproto_pds', serviceEndpoint: 'https://pds.example' }]
				})
			)
			.mockResolvedValueOnce(
				Response.json({
					uri: document,
					cid: 'bafyreif73ynrbkkvjgpcvxnjb3o7cqyxlhhgkdadawprno7oifqt5msvyy',
					value: {
						$type: 'site.standard.document',
						site: origin,
						path,
						title: 'Native',
						textContent: 'Never copy this'
					}
				})
			);
		const result = await lookupArticles(url, signal);
		expect(result.link).toEqual(
			path === '/note' ? { href: url, title: 'Native', document } : { href: url, title: 'Web' }
		);
	}
);

it.each(['failed', 'partial'])(
	'keeps verified publication links and RSS on a %s document read',
	async (mode) => {
		const owner = `did:plc:${(mode === 'failed' ? 'b' : 'c').repeat(24)}`;
		const uri = `at://${owner}/site.standard.publication/news`;
		const cid = 'bafyreif73ynrbkkvjgpcvxnjb3o7cqyxlhhgkdadawprno7oifqt5msvyy';
		upstream.mockImplementation(async (input) => {
			const url = String(input);
			if (url.includes('/api/article-discovery'))
				return Response.json({
					kind: 'site',
					url: origin,
					publication: uri,
					feed: origin + '/feed',
					title: 'News'
				});
			if (url.includes('resolveHandle')) return Response.json({ did: owner });
			if (url.includes('plc.directory'))
				return Response.json({
					id: owner,
					service: [{ id: '#atproto_pds', serviceEndpoint: 'https://pds.example' }]
				});
			const pub = {
				uri,
				cid,
				value: { $type: 'site.standard.publication', name: 'News', url: origin }
			};
			if (url.includes('getRecord')) return Response.json(pub);
			if (url.includes('collection=site.standard.publication'))
				return Response.json({ records: [pub] });
			if (mode === 'failed') return new Response(null, { status: 503 });
			return Response.json({
				cursor: 'older',
				records: Array.from({ length: 100 }, (_, i) => ({
					uri: `at://${owner}/site.standard.document/story${i}`,
					cid,
					value: { $type: 'site.standard.document', site: origin, title: 'Other article' }
				}))
			});
		});
		const direct = await lookupArticles(uri, signal);
		expect(direct.link).toEqual({ href: origin, title: 'News' });
		expect(direct.message).toBe('Publications unavailable');
		expect(direct.publications).toBeUndefined();
		const website = await lookupArticles(origin, signal);
		expect(website.feed).toBe(origin + '/feed');
		expect(website.link?.title).toBe('News');
		expect(website.publications).toBeUndefined();
		await expect(lookupArticles('garden.example', signal)).resolves.toEqual(website);
		upstream.mockClear();
		await expect(lookupArticles('@garden.example', signal)).rejects.toThrow();
		expect(
			upstream.mock.calls.some(([url]) => String(url).includes('/api/article-discovery'))
		).toBe(false);
	}
);

it('does not fall through to website discovery when a bare-domain lookup is cancelled', async () => {
	const owner = `did:plc:${'d'.repeat(24)}`;
	const request = new AbortController();
	upstream.mockImplementation(async (input) => {
		const url = String(input);
		if (url.includes('resolveHandle')) return Response.json({ did: owner });
		if (url.includes('plc.directory'))
			return Response.json({
				id: owner,
				service: [{ id: '#atproto_pds', serviceEndpoint: 'https://pds.example' }]
			});
		if (url.includes('listRecords')) request.abort();
		return new Response(null, { status: 503 });
	});
	await expect(lookupArticles('garden.example', request.signal)).rejects.toMatchObject({
		name: 'AbortError'
	});
	expect(upstream.mock.calls.some(([url]) => String(url).includes('/api/article-discovery'))).toBe(
		false
	);
});

function articles() {
	return Response.json({
		records: [
			{
				uri: `at://${did}/site.standard.document/story`,
				cid: 'bafyreif73ynrbkkvjgpcvxnjb3o7cqyxlhhgkdadawprno7oifqt5msvyy',
				value: {
					$type: 'site.standard.document',
					site: publication,
					title: 'Garden story',
					publishedAt: '2026-03-01T10:00:00Z'
				}
			}
		]
	});
}

it('looks up an exact handle without needing a social profile', async () => {
	upstream
		.mockResolvedValueOnce(Response.json({ did }))
		.mockResolvedValueOnce(
			Response.json({
				id: did,
				service: [{ id: '#atproto_pds', serviceEndpoint: 'https://pds.example' }]
			})
		)
		.mockResolvedValueOnce(
			Response.json({
				records: [
					{
						uri: publication,
						cid: 'bafyreif73ynrbkkvjgpcvxnjb3o7cqyxlhhgkdadawprno7oifqt5msvyy',
						value: { $type: 'site.standard.publication', url: origin, name: 'Garden' }
					}
				]
			})
		);
	upstream.mockResolvedValueOnce(articles());
	expect(await lookupArticles('@garden.example', signal)).toEqual({
		publications: [{ name: 'Garden', uri: publication, url: origin }]
	});
	expect(upstream.mock.calls[0][0]).toBe(
		'https://public.api.bsky.app/xrpc/com.atproto.identity.resolveHandle?handle=garden.example'
	);
});

it('matches a discovered publication to its declared URL and falls back to RSS on mismatch', async () => {
	for (const url of [origin, 'https://other.example']) {
		upstream
			.mockResolvedValueOnce(
				Response.json({ kind: 'site', url: origin + '/', publication, feed: origin + '/feed' })
			)
			.mockResolvedValueOnce(
				Response.json({
					id: did,
					service: [{ id: '#atproto_pds', serviceEndpoint: 'https://pds.example' }]
				})
			)
			.mockResolvedValueOnce(
				Response.json({
					uri: publication,
					cid: 'bafyreif73ynrbkkvjgpcvxnjb3o7cqyxlhhgkdadawprno7oifqt5msvyy',
					value: { $type: 'site.standard.publication', url, name: 'Garden' }
				})
			);
		// The shared document read may already be cached by a previous lookup.
		upstream.mockImplementation(async (input) =>
			String(input).includes('listRecords')
				? articles()
				: Response.json({
						id: did,
						service: [{ id: '#atproto_pds', serviceEndpoint: 'https://pds.example' }]
					})
		);
		const found = await lookupArticles(origin, signal);
		if (url === origin)
			expect(found.publications).toEqual([{ name: 'Garden', uri: publication, url }]);
		else {
			expect(found.publications).toBeUndefined();
			expect(found.feed).toBe(origin + '/feed');
		}
	}
});
