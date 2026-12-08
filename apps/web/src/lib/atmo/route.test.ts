import { describe, expect, it } from 'vitest';
import {
	itemHref,
	listOf,
	normalizePath,
	pageHref,
	route,
	sitePath,
	type PageEntry
} from './route.ts';

const uri = (rkey: string) => `at://did:plc:alice/page.atmo.page/${rkey}`;
const page = (rkey: string, path?: string): PageEntry => ({ uri: uri(rkey), value: { path } });
const pages = [
	page('3c', '/blog/:rkey'),
	page('3a', '/'),
	page('3b', '/blog'),
	page('3d', '/blog/about'),
	page('3f', '/blog/:id'),
	page('3e')
];

describe('route', () => {
	it('serves the home page at /', () => {
		expect(route(pages, uri('3a'), '/')?.page.uri).toBe(uri('3a'));
		// The home page is `site.home`, whatever its own path says.
		expect(route(pages, uri('3b'), '/')?.page.uri).toBe(uri('3b'));
	});

	it('prefers static paths, then the parameterised page with the lowest key', () => {
		expect(route(pages, uri('3a'), '/blog')?.page.uri).toBe(uri('3b'));
		expect(route(pages, uri('3a'), '/blog/about')?.page.uri).toBe(uri('3d'));
		expect(route(pages, uri('3a'), '/blog/3kxyz')).toEqual({
			page: pages[0],
			params: { rkey: '3kxyz' }
		});
	});

	it('finds nothing for unknown paths, deeper paths and pages without a path', () => {
		expect(route(pages, uri('3a'), '/nope')).toBeUndefined();
		expect(route(pages, uri('3a'), '/blog/a/b')).toBeUndefined();
		expect(route(pages, uri('3a'), '/blog/')).toBeUndefined();
		expect(route(pages, uri('3a'), '/undefined')).toBeUndefined();
	});
});

describe('paths', () => {
	it('normalises', () => {
		expect(normalizePath(undefined)).toBe('/');
		expect(normalizePath('')).toBe('/');
		expect(normalizePath('blog/')).toBe('/blog');
		expect(normalizePath('//blog//x')).toBe('/blog/x');
	});

	it('builds addresses under /p/<handle> and at the root', () => {
		expect(sitePath('/p/alice.test', '/')).toBe('/p/alice.test');
		expect(sitePath('/p/alice.test', '/blog')).toBe('/p/alice.test/blog');
		expect(sitePath('', '/')).toBe('/');
		expect(sitePath('', '/blog')).toBe('/blog');
	});

	it('links pages and items', () => {
		expect(pageHref(pages, uri('3a'), '/p/a.test', uri('3a'))).toBe('/p/a.test');
		expect(pageHref(pages, uri('3a'), '', uri('3b'))).toBe('/blog');
		// Item pages and pages without a path have no address of their own.
		expect(pageHref(pages, uri('3a'), '', uri('3c'))).toBeUndefined();
		expect(pageHref(pages, uri('3a'), '', uri('3e'))).toBeUndefined();
		expect(itemHref(pages, '/p/a.test', uri('3c'), '3k/x')).toBe('/p/a.test/blog/3k%2Fx');
		expect(itemHref(pages, '', uri('3b'), '3k')).toBeUndefined();
	});

	it('leads a post page back to the page listing its posts', () => {
		const list = (id: string, itemPage: string) => ({
			id,
			generatedChildren: { binding: { $type: 'page.atmo.binding#documents', itemPage } }
		});
		const site: PageEntry[] = [
			{
				uri: uri('3a'),
				value: { path: '/', sections: [{ id: 'g', children: [list('l', uri('3c'))] }] }
			},
			{ uri: uri('3b'), value: { path: '/blog', title: 'Blog', sections: [list('l', uri('3c'))] } },
			{ uri: uri('3c'), value: { path: '/blog/:rkey', sections: [] } },
			{ uri: uri('3d'), value: { path: '/notes/:rkey', sections: [] } }
		];
		// The list's own page wins over the home page's list card (nested in a grid).
		expect(listOf(site, uri('3a'), '/p/a.test', uri('3c'))).toEqual({
			href: '/p/a.test/blog',
			label: 'Blog'
		});
		// Only the home page lists them: back home.
		expect(listOf([site[0], site[2]], uri('3a'), '/p/a.test', uri('3c'))).toEqual({
			href: '/p/a.test',
			label: 'Home'
		});
		expect(listOf(site.slice(1), uri('3a'), '', uri('3c'))).toEqual({
			href: '/blog',
			label: 'Blog'
		});
		expect(listOf(site, uri('3a'), '', uri('3d'))).toBeUndefined();
	});
});

describe('hostile paths', () => {
	const hostile = [
		'javascript:alert(1)',
		'javascript:(alert)(32)//:rkey',
		'/javascript:alert(1)/:rkey',
		'//evil.com',
		'//evil.com/:rkey',
		'/\\evil.com',
		'data:text/html,<script>alert(1)</script>',
		'%2F%2Fevil.com',
		'/%2F%2Fevil.com',
		'JaVaScRiPt:alert(1)',
		' javascript:alert(1)',
		'java\tscript:alert(1)',
		'/blog/../../x',
		'https://evil.com'
	];
	const site = (path: string) => [page('3a', '/'), page('3x', path)];

	it.each(hostile)('never routes to or links %j', (path) => {
		const list = site(path);
		expect(pageHref(list, uri('3a'), '', uri('3x'))).toBeUndefined();
		expect(pageHref(list, uri('3a'), '/p/a.test', uri('3x'))).toBeUndefined();
		expect(itemHref(list, '', uri('3x'), '3k')).toBeUndefined();
		expect(route(list, uri('3a'), path)).toBeUndefined();
		expect(route(list, uri('3a'), normalizePath(path))).toBeUndefined();
	});

	it('keeps the home page at / whatever its path says', () => {
		const list = [page('3a', 'javascript:alert(1)')];
		expect(route(list, uri('3a'), '/')?.page.uri).toBe(uri('3a'));
		expect(pageHref(list, uri('3a'), '', uri('3a'))).toBe('/');
	});
});
