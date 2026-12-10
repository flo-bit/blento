import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import { FakeRepo } from '../write/fake-repo.ts';
import { markStored, saveSite } from '../write/save.ts';
import { pageIssues, siteIssues } from '@atmo-dev/kit/page';
import {
	addExternal,
	addPage,
	checkPath,
	cleanPath,
	companionsOf,
	deletePage,
	externalLink,
	inNavigation,
	linksTo,
	isHome,
	itemNode,
	itemPageOf,
	PAGE_KINDS,
	markPaths,
	moveNavigation,
	navigationOf,
	navigationProblems,
	openPostsElsewhere,
	openPostsHere,
	pageProblems,
	postLists,
	readItemLook,
	removeNavigation,
	renameNavigation,
	setHome,
	slugify,
	startSite,
	FIRST_KINDS,
	toggleNavigation,
	writeItemLook
} from './pages.ts';
import { route, type PageEntry } from '@atmo-dev/kit/page';
import { pageKind } from './stack.ts';
import { PAGE, SITE, emptyDoc, readSettings, sectionsOf, type EditorDoc } from './tree.ts';

/** The kit's fixture sites (`@atmo-dev/kit/page/fixtures`). */
const FIXTURES = new URL(
	'../',
	pathToFileURL(
		createRequire(import.meta.url).resolve('@atmo-dev/kit/page/fixtures/bento/bundle.json')
	)
);

const did = 'did:plc:alice';
const keys = ['3mfaaaaaaaa2a', '3mfaaaaaaaa2b', '3mfaaaaaaaa2c', '3mfaaaaaaaa2d', '3mfaaaaaaaa2e'];

function bento(): EditorDoc {
	const doc = emptyDoc(did);
	markPaths(doc);
	return doc;
}

const valid = (doc: EditorDoc) => {
	for (const page of doc.pages) expect(pageIssues(page.value, did), page.rkey).toEqual([]);
	expect(siteIssues(doc.site.value, did)).toEqual([]);
};

describe('paths', () => {
	it('cleans and slugs what people type', () => {
		expect(cleanPath(' about/ ')).toBe('/about');
		expect(cleanPath('//a//b/')).toBe('/a/b');
		expect(cleanPath('my page')).toBe('/my-page');
		expect(slugify('Über meine Projekte!')).toBe('/uber-meine-projekte');
		expect(slugify('???')).toBe('');
	});

	it('takes the format’s grammar and refuses the rest', () => {
		const doc = bento();
		expect(checkPath(doc, '/about')).toEqual({});
		expect(checkPath(doc, '/notes/2026')).toEqual({});
		expect(checkPath(doc, '/a b').error).toBeDefined();
		expect(checkPath(doc, '/about/').error).toBeDefined();
		expect(checkPath(doc, 'about').error).toBeDefined();
		expect(checkPath(doc, '/a/../b').error).toBeDefined();
		expect(checkPath(doc, '/*').error).toBeDefined();
		expect(checkPath(doc, '/a?b').error).toBeDefined();
		expect(checkPath(doc, `/${'a'.repeat(600)}`).error).toBeDefined();
	});

	it('refuses `/`, parameters outside post pages, and reserved first segments', () => {
		const doc = bento();
		expect(checkPath(doc, '/').error).toMatch(/home/);
		expect(checkPath(doc, '/writing/:rkey').error).toBeDefined();
		expect(checkPath(doc, '/writing/:rkey', { item: true }).error).toBeUndefined();
		expect(checkPath(doc, '/writing', { item: true }).error).toBeDefined();
		expect(checkPath(doc, '/:rkey', { item: true }).error).toBeDefined();
		expect(checkPath(doc, '/a/:x/:y', { item: true }).error).toBeDefined();
		for (const path of ['/edit', '/api/x', '/p', '/login', '/xrpc', '/.well-known', '/_app/x']) {
			expect(checkPath(doc, path).error, path).toMatch(/taken/);
		}
		expect(checkPath(doc, '/Edit').error).toMatch(/taken/);
		expect(checkPath(doc, '/editor')).toEqual({});
		// Static files, and an account's app routes, which win on a site's own domain too.
		expect(checkPath(doc, '/og-default.png').error).toMatch(/taken/);
		expect(checkPath(doc, '/alice.test/edit').error).toMatch(/taken/);
		expect(checkPath(doc, '/alice.test/blog').error).toMatch(/taken/);
		expect(checkPath(doc, '/alice.test/notes')).toEqual({});
		expect(checkPath(doc, '/notes/edit')).toEqual({});
		// The old blog and the event pages still win on a site's own domain: refused, with
		// everything under them.
		expect(checkPath(doc, '/blog').error).toMatch(/old blog/);
		expect(checkPath(doc, '/blog/:rkey', { item: true }).error).toMatch(/old blog/);
		for (const path of [
			'/event/create',
			'/Event/Create',
			'/event/create/x',
			'/event/r',
			'/event/r/x'
		]) {
			expect(checkPath(doc, path).error, path).toMatch(/event pages/);
		}
		expect(checkPath(doc, '/event/r/:rkey', { item: true }).error).toMatch(/event pages/);
		// Nothing else under /event is an app route any more.
		expect(checkPath(doc, '/event')).toEqual({});
		expect(checkPath(doc, '/events')).toEqual({});
		expect(checkPath(doc, '/event/rsvp')).toEqual({});
		expect(checkPath(doc, '/event/creation')).toEqual({});
		expect(checkPath(doc, '/event/:rkey', { item: true })).toEqual({});
	});

	it('refuses collisions, case and parameter names included', () => {
		const doc = bento();
		const about = addPage(doc, { title: 'About', path: '/about' }, keys[0]);
		expect(checkPath(doc, '/about').error).toMatch(/About/);
		expect(checkPath(doc, '/About').error).toBeDefined();
		expect(checkPath(doc, '/about', { page: about })).toEqual({});
		addPage(doc, { title: 'Blog', path: '/writing', kind: 'posts' }, keys[1], keys[2]);
		expect(checkPath(doc, '/writing/:id', { item: true }).error).toBeDefined();
		expect(() => addPage(doc, { title: 'Again', path: '/about' }, keys[3])).toThrow();
	});

	it('keeps stored paths it would refuse now, and refuses them once changed', () => {
		const doc = bento();
		const page = addPage(doc, { title: 'Old', path: '/old' }, keys[0]);
		page.value.path = '/edit';
		expect(pageProblems(doc)).toHaveLength(1);
		markPaths(doc);
		expect(pageProblems(doc)).toEqual([]);
		page.value.path = '/login';
		expect(pageProblems(doc)).toHaveLength(1);
	});
});

describe('adding and deleting pages', () => {
	it('adds a grid page with a title, a path and a menu that leads home', () => {
		const doc = bento();
		const about = addPage(doc, { title: 'About', path: '/about' }, keys[0]);
		expect(about.value).toMatchObject({
			$type: PAGE,
			site: `at://${did}/${SITE}/self`,
			path: '/about',
			title: 'About',
			preset: 'bento'
		});
		expect(about.cid).toBeNull();
		expect(navigationOf(doc)).toEqual([
			{ label: 'Home', uri: `at://${did}/${PAGE}/${doc.pages[0].rkey}` },
			{ label: 'About', uri: `at://${did}/${PAGE}/${keys[0]}` }
		]);
		valid(doc);
	});

	it('adds a Posts page whose posts open on a post page', () => {
		const doc = bento();
		const blog = addPage(doc, { title: 'Blog', path: '/writing', kind: 'posts' }, keys[0], keys[1]);
		const [list] = postLists(blog);
		const item = itemPageOf(doc, list)!;
		expect(item.rkey).toBe(keys[1]);
		expect(item.value.path).toBe('/writing/:rkey');
		expect(itemNode(item)).toBeDefined();
		// Post pages are not in the menu.
		expect(inNavigation(doc, item)).toBe(false);
		expect(inNavigation(doc, blog)).toBe(true);
		valid(doc);
	});

	it('starts a page as Bento, Links, Sections or Posts', () => {
		const doc = bento();
		expect(PAGE_KINDS.map((kind) => kind.id)).toEqual(['bento', 'links', 'sections', 'posts']);
		const links = addPage(doc, { title: 'Links', path: '/links', kind: 'links' }, keys[0]);
		expect(links.value).toMatchObject({ preset: 'links', sections: [] });
		const more = addPage(doc, { title: 'More', path: '/more', kind: 'sections' }, keys[1]);
		expect(more.value).toMatchObject({ preset: 'sections', sections: [] });
		const grid = addPage(doc, { title: 'Grid', path: '/grid' }, keys[2]);
		expect(grid.value.preset).toBe('bento');
		expect(sectionsOf(grid.value).map((node) => node.id)).toEqual(['grid']);
		// The page kind the editor reads back.
		expect([links, more, grid].map((page) => pageKind(page.value))).toEqual([
			'links',
			'sections',
			'bento'
		]);
		valid(doc);
	});

	it('starts a blank site as the kind picked, once', () => {
		expect(FIRST_KINDS.map((kind) => kind.id)).toEqual([
			'bento',
			'links',
			'sections',
			'posts',
			'multipage'
		]);
		const kinds = (doc: EditorDoc) => sectionsOf(doc.pages[0].value).map((node) => node.id);
		for (const kind of ['bento', 'multipage'] as const) {
			const doc = bento();
			expect(doc.blank).toBe(true);
			const before = JSON.stringify(doc.pages[0].value);
			startSite(doc, kind);
			// As before: a Bento page with its profile at the side; the grid comes when it opens.
			expect(JSON.stringify(doc.pages[0].value)).toBe(before);
			expect(doc.blank).toBeUndefined();
			expect(doc.pages).toHaveLength(1);
		}
		const links = bento();
		startSite(links, 'links');
		expect(links.pages[0].value.preset).toBe('links');
		expect(kinds(links)).toEqual(['profile']);
		expect(readSettings(links, links.pages[0]).profile).toBe('top');
		const sections = bento();
		startSite(sections, 'sections');
		expect(pageKind(sections.pages[0].value)).toBe('sections');
		const posts = bento();
		startSite(posts, 'posts', keys[0]);
		expect(posts.pages[0].value.preset).toBe('list');
		expect(pageKind(posts.pages[0].value)).toBe('sections');
		expect(kinds(posts)).toEqual(['profile', 'posts']);
		expect(posts.pages.map((page) => page.value.path)).toEqual(['/', '/posts/:rkey']);
		expect(itemPageOf(posts, postLists(posts.pages[0])[0])?.rkey).toBe(keys[0]);
		for (const doc of [links, sections, posts]) valid(doc);
		// Asked once: a site that was started, or that has pages, is not started again.
		expect(() => startSite(posts, 'links')).toThrow();
	});

	it('deletes a page, its menu item, the post page only it used, and list links to it', () => {
		const doc = bento();
		const blog = addPage(doc, { title: 'Blog', path: '/writing', kind: 'posts' }, keys[0], keys[1]);
		const notes = addPage(doc, { title: 'Notes', path: '/notes', kind: 'posts' }, keys[2], keys[3]);
		expect(companionsOf(doc, blog).map((page) => page.rkey)).toEqual([keys[1]]);
		// The notes list opens its posts on the blog's post page as well: no longer the blog's alone.
		const [notesList] = postLists(notes);
		(notesList.generatedChildren as Record<string, unknown>).binding = {
			$type: 'page.atmo.binding#documents',
			itemPage: `at://${did}/${PAGE}/${keys[1]}`
		};
		expect(companionsOf(doc, blog)).toEqual([]);

		// Deleting the post page itself: both lists open their posts where they are published.
		const changed = deletePage(doc, keys[1]);
		expect(changed).toEqual([blog, notes]);
		expect(itemPageOf(doc, notesList)).toBeUndefined();

		deletePage(doc, keys[0]);
		expect(doc.pages.map((page) => page.rkey)).toEqual([doc.pages[0].rkey, keys[2], keys[3]]);
		expect(doc.deleted?.map((entry) => entry.rkey)).toEqual([keys[1], keys[0]]);
		expect(navigationOf(doc).map((item) => item.label)).toEqual(['Home', 'Notes']);
		expect(() => deletePage(doc, doc.pages[0].rkey)).toThrow();
		valid(doc);
	});

	it('picks another home page; the two swap addresses', () => {
		const doc = bento();
		const oldHome = doc.pages[0];
		const about = addPage(doc, { title: 'About', path: '/about' }, keys[0]);
		setHome(doc, keys[0]);
		expect(isHome(doc, about)).toBe(true);
		// The new home keeps its path (served at / as the home page); the old one takes it.
		expect(about.value.path).toBe('/about');
		expect(oldHome.value.path).toBe('/about');
		expect(oldHome.value.title).toBe('Home');
		expect(doc.pages[0]).toBe(about);
		expect(pageProblems(doc)).toEqual([]);
		valid(doc);
	});
});

describe('navigation', () => {
	it('shows, hides, orders and renames pages', () => {
		const doc = bento();
		const about = addPage(doc, { title: 'About', path: '/about' }, keys[0]);
		addPage(doc, { title: 'Work', path: '/work' }, keys[1]);
		moveNavigation(doc, 2, 0);
		expect(navigationOf(doc).map((item) => item.label)).toEqual(['Work', 'Home', 'About']);
		renameNavigation(doc, 0, '  Projects  ');
		expect(navigationOf(doc)[0].label).toBe('Projects');
		toggleNavigation(doc, about, false);
		expect(inNavigation(doc, about)).toBe(false);
		toggleNavigation(doc, about, true);
		expect(navigationOf(doc).at(-1)?.label).toBe('About');
		removeNavigation(doc, 0);
		removeNavigation(doc, 0);
		removeNavigation(doc, 0);
		// No menu at all: no header.
		expect(doc.site.value.navigation).toBeUndefined();
	});

	it('takes web links only, through the write step’s link check', () => {
		expect(externalLink('github.com/alice')).toEqual({ uri: 'https://github.com/alice' });
		expect(externalLink('http://example.com').uri).toBe('http://example.com');
		for (const bad of [
			'javascript:alert(1)',
			'mailto:a@b.c',
			'data:text/html,x',
			'localhost',
			''
		]) {
			expect(externalLink(bad).error, bad).toBeDefined();
		}
		const doc = bento();
		expect(addExternal(doc, '', 'github.com/alice')).toBeUndefined();
		expect(navigationOf(doc)).toEqual([{ label: 'github.com', uri: 'https://github.com/alice' }]);
		expect(addExternal(doc, 'x', 'javascript:alert(1)')).toBeDefined();
		valid(doc);
	});

	it('keeps unknown fields of menu items, and stops a save on a broken one', () => {
		const doc = bento();
		doc.site.value.navigation = [
			{ label: 'A', uri: 'https://a.example', future: 1 },
			{ label: 'Gone', uri: `at://${did}/${PAGE}/${keys[4]}` }
		];
		moveNavigation(doc, 1, 0);
		expect(doc.site.value.navigation).toEqual([
			{ label: 'Gone', uri: `at://${did}/${PAGE}/${keys[4]}` },
			{ label: 'A', uri: 'https://a.example', future: 1 }
		]);
		expect(navigationProblems(doc)).toHaveLength(1);
		renameNavigation(doc, 1, ' ');
		expect(navigationProblems(doc)).toHaveLength(2);
	});
});

describe('post pages', () => {
	it('opens a list’s posts here and back, and sets how the post page looks', () => {
		const doc = bento();
		const blog = addPage(doc, { title: 'Blog', path: '/writing', kind: 'posts' }, keys[0]);
		const [list] = postLists(blog);
		expect(itemPageOf(doc, list)).toBeUndefined();
		const item = openPostsHere(doc, blog, list, keys[1]);
		expect(item.value.path).toBe('/writing/:rkey');
		expect(openPostsHere(doc, blog, list, keys[2])).toBe(item);
		expect(readItemLook(item)).toEqual({ width: 'narrow', profile: false });
		writeItemLook(item, { width: 'wide', profile: true });
		expect(readItemLook(item)).toEqual({ width: 'wide', profile: true });
		expect(validateRecord(item.value)).toEqual([]);
		openPostsElsewhere(list);
		expect(itemPageOf(doc, list)).toBeUndefined();
	});

	it('finds a list of posts inside a grid', () => {
		const doc = bento();
		const grid = doc.pages[0].value.sections as { id: string; children?: unknown[] }[];
		grid.push({
			id: 'grid',
			children: [
				{
					id: 'blog',
					kind: 'container',
					layout: { $type: 'page.atmo.layout#flow' },
					inputs: [
						{
							name: 'main',
							source: {
								$type: 'page.atmo.source#repoRecords',
								collection: 'site.standard.document'
							}
						}
					],
					generatedChildren: {
						input: 'main',
						binding: { $type: 'page.atmo.binding#documents' }
					}
				}
			]
		});
		expect(postLists(doc.pages[0]).map((node) => node.id)).toEqual(['blog']);
		// On the home page the post page gets a path of its own.
		const item = openPostsHere(doc, doc.pages[0], postLists(doc.pages[0])[0], keys[0]);
		expect(item.value.path).toBe('/posts/:rkey');
	});
});

describe('saving pages', () => {
	it('writes new pages, then the site; deletes a page last, swapped on its CID', async () => {
		const repo = new FakeRepo(did);
		const doc = bento();
		addPage(doc, { title: 'About', path: '/about' }, keys[0]);
		addPage(doc, { title: 'Blog', path: '/writing', kind: 'posts' }, keys[1], keys[2]);
		const first = await saveSite(doc, repo);
		expect(repo.log.filter((line) => line.startsWith('putRecord'))).toEqual([
			`putRecord ${PAGE}/${doc.pages[0].rkey}`,
			`putRecord ${PAGE}/${keys[0]}`,
			`putRecord ${PAGE}/${keys[1]}`,
			`putRecord ${PAGE}/${keys[2]}`,
			`putRecord ${SITE}/self`
		]);
		expect(first.deleted).toEqual([]);

		repo.log = [];
		markStored(doc);
		markPaths(doc);
		deletePage(doc, keys[1]);
		const second = await saveSite(doc, repo);
		// Nothing points at the blog any more before it goes: the site first, then both deletes.
		expect(repo.log.filter((line) => !line.startsWith('recordCid'))).toEqual([
			`putRecord ${SITE}/self`,
			`deleteRecord ${PAGE}/${keys[1]}`,
			`deleteRecord ${PAGE}/${keys[2]}`
		]);
		expect(second.deleted).toHaveLength(2);
		expect(repo.get(PAGE, keys[1])).toBeUndefined();
		expect(repo.get(PAGE, keys[0])).toBeDefined();
		expect(doc.deleted).toEqual([]);
	});

	it('a page deleted before it was ever saved is not deleted from the repository', async () => {
		const repo = new FakeRepo(did);
		const doc = bento();
		await saveSite(doc, repo);
		markStored(doc);
		addPage(doc, { title: 'About', path: '/about' }, keys[0]);
		deletePage(doc, keys[0]);
		repo.log = [];
		await saveSite(doc, repo);
		expect(repo.log.filter((line) => line.startsWith('deleteRecord'))).toEqual([]);
	});

	it('a page changed elsewhere is not deleted', async () => {
		const repo = new FakeRepo(did);
		const doc = bento();
		addPage(doc, { title: 'About', path: '/about' }, keys[0]);
		await saveSite(doc, repo);
		markStored(doc);
		repo.seed(PAGE, keys[0], { ...repo.get(PAGE, keys[0]), title: 'Changed' });
		deletePage(doc, keys[0]);
		await expect(saveSite(doc, repo)).rejects.toThrow('InvalidSwap');
		expect(repo.get(PAGE, keys[0])).toBeDefined();
	});

	it('refuses to save a path someone else would collide with', async () => {
		const repo = new FakeRepo(did);
		const doc = bento();
		const a = addPage(doc, { title: 'A', path: '/a' }, keys[0]);
		addPage(doc, { title: 'B', path: '/b' }, keys[1]);
		a.value.path = '/b';
		await expect(saveSite(doc, repo)).rejects.toThrow('cannot be saved');
		expect(repo.log.filter((line) => line.startsWith('putRecord'))).toEqual([]);
	});
});

describe('the Multipage fixture', () => {
	const bundle = JSON.parse(readFileSync(new URL('multipage/bundle.json', FIXTURES), 'utf8')) as {
		did: string;
		records: { uri: string; value: Record<string, unknown> }[];
	};
	const fixture = (): EditorDoc => {
		const site = bundle.records.find((record) => record.uri.endsWith(`${SITE}/self`))!;
		const home = String(site.value.home);
		const pages = bundle.records
			.filter((record) => record.uri.includes(`/${PAGE}/`))
			.map((record) => {
				const rkey = record.uri.split('/').pop()!;
				return { rkey, key: rkey, cid: `cid-${rkey}`, value: structuredClone(record.value) };
			})
			.sort((a, b) => Number(home.endsWith(b.rkey)) - Number(home.endsWith(a.rkey)));
		const doc: EditorDoc = {
			did: bundle.did,
			migrated: true,
			site: { cid: 'cid-site', value: structuredClone(site.value) },
			pages,
			todo: []
		};
		markPaths(doc);
		return doc;
	};

	it('reads its pages, menu and post page', () => {
		const doc = fixture();
		expect(pageProblems(doc)).toEqual([]);
		expect(navigationProblems(doc)).toEqual([]);
		expect(navigationOf(doc).map((item) => item.label)).toEqual([
			'Home',
			'About',
			'Blog',
			'GitHub'
		]);
		const blog = doc.pages.find((page) => page.value.path === '/blog')!;
		const item = itemPageOf(doc, postLists(blog)[0])!;
		expect(item.value.path).toBe('/blog/:rkey');
		// The home page's list card opens on the same post page.
		expect(itemPageOf(doc, postLists(doc.pages[0])[0])).toBe(item);
		expect(companionsOf(doc, blog)).toEqual([]);
	});

	it('round trip: a save without edits writes nothing', async () => {
		const doc = fixture();
		const before = JSON.stringify([doc.site.value, doc.pages.map((page) => page.value)]);
		markStored(doc);
		const repo = new FakeRepo(doc.did);
		const result = await saveSite(doc, repo);
		expect(result.written).toEqual([]);
		expect(result.deleted).toEqual([]);
		expect(JSON.stringify([doc.site.value, doc.pages.map((page) => page.value)])).toBe(before);
	});

	/** What each address serves, from the records as stored. */
	const served = (repo: FakeRepo, did: string) => {
		const site = repo.get(SITE, 'self')!;
		const pages: PageEntry[] = [...repo.records.entries()]
			.filter(([key]) => key.startsWith(`${PAGE}/`))
			.map(([key, record]) => ({ uri: `at://${did}/${key}`, value: record.value }));
		return (path: string) => route(pages, String(site.home), path)?.page.uri.split('/').pop();
	};
	const seeded = () => {
		const doc = fixture();
		const repo = new FakeRepo(doc.did);
		doc.site.cid = repo.seed(SITE, 'self', doc.site.value);
		for (const page of doc.pages) page.cid = repo.seed(PAGE, page.rkey, page.value);
		markStored(doc);
		return { doc, repo };
	};

	it('make home page: a save that stops before the site record leaves every page reachable', async () => {
		const { doc, repo } = seeded();
		const about = doc.pages.find((page) => page.value.path === '/about')!;
		const home = doc.pages[0];
		const blog = doc.pages.find((page) => page.value.path === '/blog')!;
		setHome(doc, about.rkey);
		repo.fail = (call) => call === `putRecord ${SITE}/self`;
		await expect(saveSite(doc, repo)).rejects.toThrow();
		// The pages are written, the site record is not: the old home is still served at /.
		const before = served(repo, doc.did);
		expect(before('/')).toBe(home.rkey);
		expect(before('/about')).toBe(about.rkey);
		expect(before('/blog')).toBe(blog.rkey);
		// The save is repeated and completes: About at /, the old home where About was.
		repo.fail = () => false;
		await saveSite(doc, repo);
		const after = served(repo, doc.did);
		expect(after('/')).toBe(about.rkey);
		expect(after('/about')).toBe(home.rkey);
		expect(after('/blog')).toBe(blog.rkey);
	});

	it('names the links that would lead nowhere after a delete', () => {
		const doc = fixture();
		const about = doc.pages.find((page) => page.value.path === '/about')!;
		const links = linksTo(doc, about);
		expect(links.map((link) => link.page)).toEqual([doc.pages[0]]);
	});

	it('editing the menu writes only the site record', async () => {
		const doc = fixture();
		markStored(doc);
		const repo = new FakeRepo(doc.did);
		repo.seed(SITE, 'self', doc.site.value);
		doc.site.cid = repo.records.get(`${SITE}/self`)!.cid;
		moveNavigation(doc, 3, 1);
		const result = await saveSite(doc, repo);
		expect(result.written).toEqual([`at://${doc.did}/${SITE}/self`]);
		expect((repo.get(SITE, 'self')!.navigation as { label: string }[]).map((i) => i.label)).toEqual(
			['Home', 'GitHub', 'About', 'Blog']
		);
	});
});
