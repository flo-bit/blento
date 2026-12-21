import { afterEach, expect, it, vi } from 'vitest';
import { discoverArticle } from './article-discovery.server.ts';
import { articleInput, publicFeedUrl, singleArticleInput } from './article-input.ts';

const signal = new AbortController().signal;
const origin = 'https://garden.example';
const xml = '<rss version="2.0"><channel><title>Garden</title></channel></rss>';
const alternate = (href: string, title = 'Garden') =>
	`<link rel="alternate" type="application/rss+xml" title="${title}" href="${href}">`;

function site(url: string, head: string | number, feed?: string) {
	const reads: string[] = [];
	vi.stubGlobal('fetch', async (input: URL) => {
		reads.push(input.href);
		if (input.href === url)
			return typeof head === 'number'
				? new Response('', { status: head })
				: new Response(`<head>${head}</head>`, { headers: { 'content-type': 'text/html' } });
		if (input.href === feed) return new Response(xml);
		if (input.pathname === '/redirect') return Response.redirect(origin + '/feed?opaque=value');
		return new Response('<html>Not a feed</html>');
	});
	return reads;
}
afterEach(() => vi.unstubAllGlobals());

it.each([
	['https://garden.wordpress.com/', '/feed/'],
	['https://garden.substack.com/', '/feed'],
	['https://medium.com/@garden', '/feed/@garden'],
	['https://medium.com/a-garden/', '/feed/a-garden'],
	['https://garden.medium.com/', '/feed'],
	['https://dev.to/green_garden', '/feed/green_garden'],
	['https://garden.ghost.io/', '/rss/'],
	['https://garden.blogspot.com/', '/feeds/posts/default'],
	['https://garden.tumblr.com/', '/rss'],
	['https://www.tumblr.com/garden', 'https://garden.tumblr.com/rss'],
	['https://garden.hashnode.dev/', '/rss.xml']
])('verifies a scoped fallback even if the profile is unavailable: %s', async (url, path) => {
	const feed = new URL(path, url).href;
	for (const head of [403, '<title>Garden</title>']) {
		const reads = site(url, head, feed);
		expect(await discoverArticle(url, signal)).toMatchObject({ kind: 'site', feed });
		expect(reads).toContain(feed);
		expect(reads.length).toBeLessThanOrEqual(3);
	}
});

it.each([
	['/blog', 'WordPress 6.9', '/blog/feed/'],
	['/blog/', '', '/blog/feed/'],
	['/', 'Ghost 6', '/rss/'],
	['/', 'Hugo 0.1', '/index.xml'],
	['/', 'Jekyll 4', '/feed.xml'],
	['/blog', 'Wix.com Website Builder', '/blog-feed.xml']
])('uses one fallback on a custom domain: %s %s', async (path, generator, suffix) => {
	const url = origin + path,
		feed = origin + suffix;
	const reads = site(url, `<meta name="generator" content="${generator}">`, feed);
	expect(await discoverArticle(url, signal)).toMatchObject({ kind: 'site', feed });
	expect(reads).toHaveLength(3);
});

it.each([
	['https://garden.example/blog/', '/blog?format=rss', ''],
	['https://garden.example/blog', '/blog/blog-feed.xml', `<style>${' '.repeat(70000)}</style>`],
	[
		'https://garden.example/',
		'/feed',
		'<link rel="preconnect" href="https://substackcdn.com"><meta property="og:type" content="article">'
	],
	['https://garden.substack.com/', '/feed', '<meta property="og:type" content="article">'],
	['https://garden.beehiiv.com/', 'https://rss.beehiiv.com/feeds/Garden_42.xml', ''],
	['https://garden.example/', '/feeds/posts/default?alt=rss', ''],
	['https://garden.example/', '/feed.xml', '<meta name="generator" content="WordPress">']
])('prefers verified public alternates: %s %s', async (url, path, prefix) => {
	const feed = new URL(path, url).href;
	const reads = site(url, prefix + alternate(path), feed);
	expect(await discoverArticle(url, signal)).toMatchObject({ kind: 'site', feed });
	expect(reads).toHaveLength(3);
});

it('skips malformed, private and comment feeds, tries at most two public alternates and checks redirects', async () => {
	const url = origin + '/';
	const head =
		alternate('http://[') +
		alternate('/wrong', 'Comments Feed') +
		[
			'/comments/feed/',
			'https://other.example/rss',
			'/feed?token=private',
			'/redirect',
			'/updates',
			'/third'
		]
			.map((path) => alternate(path))
			.join('');
	const reads = site(url, head, origin + '/third');
	expect(await discoverArticle(url, signal)).toMatchObject({ kind: 'link' });
	expect(reads.sort()).toEqual(
		[
			url,
			origin + '/.well-known/site.standard.publication',
			origin + '/redirect',
			origin + '/updates'
		].sort()
	);
});

it.each([
	'https://medium.com/@garden/story',
	'https://dev.to/garden/story-10',
	'https://garden.substack.com/p/one',
	'https://garden.example/?p=42',
	'https://garden.tumblr.com/post/123',
	'https://medium.com/search',
	'https://dev.to/t/news'
])('does not convert articles or platform navigation to feeds: %s', async (url) => {
	const reads = site(url, alternate('/feed'), new URL('/feed', url).href);
	expect(await discoverArticle(url, signal)).not.toHaveProperty('feed');
	expect(reads).toEqual([url]);
});

it.each([
	['https://garden.example/author/river/', '/author/river/feed/'],
	['https://dev.to/river', '/feed/river'],
	['https://medium.com/@river', '/feed/@river']
])('ignores global feeds on author pages: %s', async (url, path) => {
	const feed = new URL(path, url).href;
	const reads = site(url, alternate('/feed') + alternate(path), feed);
	expect(await discoverArticle(url, signal)).toMatchObject({ kind: 'site', feed });
	expect(reads).not.toContain(new URL('/feed', url).href);
});

it.each([
	'https://garden.wordpress.com/?p=42',
	'https://medium.com/@garden/post',
	'https://dev.to/garden?token=private'
])('does not recover a failed post or private URL as a publication: %s', async (url) => {
	const reads = site(url, 403);
	await expect(discoverArticle(url, signal)).rejects.toThrow();
	expect(reads).toEqual(url.includes('private') ? [] : [url]);
});

it('keeps deep articles even when the template uses generic website metadata', async () => {
	const url = origin + '/blog/spring';
	const reads = site(
		url,
		'<meta property="og:type" content="website">' + alternate('/feed'),
		origin + '/feed'
	);
	expect(await discoverArticle(url, signal)).toMatchObject({ kind: 'article' });
	expect(reads).toEqual([url]);
});

it('does not guess a publication from an account or offer unverified XML', async () => {
	for (const url of [
		'https://substack.com/@garden',
		'https://hashnode.com/@garden',
		'https://garden.beehiiv.com/',
		'https://dev.to/garden'
	]) {
		const reads = site(url, '<title>Garden</title>');
		expect((await discoverArticle(url, signal)).feed).toBeUndefined();
		expect(reads.every((read) => new URL(read).hostname === new URL(url).hostname)).toBe(true);
	}
});

it('rejects private paths and arbitrary queries without changing handle semantics', () => {
	for (const path of [
		'/feed/private',
		'/feed%2Fprivate/code',
		'/private-feed/code',
		'/private/feed/id',
		'/feed?format=rss&key=secret'
	]) {
		expect(singleArticleInput(origin + path)).toBeUndefined();
		expect(publicFeedUrl(origin + path)).toBeUndefined();
	}
	expect(publicFeedUrl(origin + '/?format=rss&x=secret')).toBeUndefined();
	expect(articleInput('garden.hashnode.dev')).toEqual({ href: 'https://garden.hashnode.dev/' });
	expect(articleInput('@garden.hashnode.dev')).toEqual({ actor: 'garden.hashnode.dev' });
});
