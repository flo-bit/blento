import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { atmoWriteRefusal } from '../atmo/write/guard.ts';
import { blankDocument, FakeRepo, pageUri } from '@atmo-dev/kit/page-editor/core';
import { cardLooks, inheritedLook, explicitLook } from '../page/look.ts';
import { readNode } from '../page/bridge/item.ts';
import { leafOf, repositoryPreviews } from './bridge.ts';
import { cardOf, transfer } from './compose.ts';
import { elementOf } from './registry.ts';
import { EditorState } from './editor.svelte.ts';
import { openEditor } from './document.ts';
import { applyChoice, readChoice, rgb } from './design/catalog.ts';

vi.mock('$app/state', () => ({
	page: { data: {}, params: {}, url: new URL('https://example.org/') }
}));
vi.mock('$app/server', async (original) => ({
	...(await original<object>()),
	query: () => Object.assign(() => Promise.reject(new Error('offline')), { __: { type: 'query' } })
}));
const { loadView } = await import('../atmo/view.server.ts');
const { default: Site } = await import('../atmo/view/Site.svelte');
const { loadDocument } = await import('./load.server.ts');
const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const long = 'A very long button label with several words and punctuation!';

afterEach(() => vi.unstubAllGlobals());

function button(ed: EditorState) {
	const added = ed.addElement(elementOf('button')!, { text: long, href: 'https://example.org/' });
	if ('error' in added) throw new Error(added.error);
	return added.id;
}
function preview(ed: EditorState, id: string) {
	return (
		leafOf(ed.find(id)!.node, ed.doc, undefined, undefined, false, ed.page.value.theme)?.item
			.cardData.look ?? 'auto'
	);
}

it('resolves each level at read time and preserves unknown hints, undo and explicit Auto', () => {
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(new FakeRepo(did).host(), doc), async () => doc);
	ed.start('bento');
	const id = button(ed);
	const node = () => ed.find(id)!.node;
	const original = ed.sections;
	expect(preview(ed, id)).toBe('auto');
	ed.edit((draft) => {
		draft.pages[0].value.theme = { future: true, cardLooks: { future: 'new', text: 'quote' } };
	});
	ed.setDefaultLook('site', 'button', 'outline');
	expect(preview(ed, id)).toBe('outline');
	ed.setDefaultLook('page', 'button', 'auto');
	expect(preview(ed, id)).toBe('auto');
	ed.undo();
	expect(preview(ed, id)).toBe('outline');
	ed.redo();
	expect(preview(ed, id)).toBe('auto');
	ed.setDefaultLook('page', 'button', 'filled');
	expect(ed.sections).toEqual(original);
	expect(preview(ed, button(ed))).toBe('filled');
	ed.setLook(node(), 'minimal');
	ed.setDefaultLook('page', 'button');
	expect(ed.page.value.theme).toEqual({
		future: true,
		cardLooks: { future: 'new', text: 'quote' }
	});
	expect(preview(ed, id)).toBe('minimal');
	ed.setLook(node(), 'auto');
	expect(explicitLook(node().style)).toBe('auto');
	expect(preview(ed, id)).toBe('auto');
	ed.setLook(node());
	expect(explicitLook(node().style)).toBeUndefined();
	expect(preview(ed, id)).toBe('outline');
	ed.setDefaultLook('site', 'button');
	expect(preview(ed, id)).toBe('auto');
});

it('refreshes a loaded GitHub preview only when its resolved data source changes', () => {
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(new FakeRepo(did).host(), doc), async () => doc);
	ed.start('bento');
	const added = ed.addElement(elementOf('githubContributors')!, { owner: 'demo', repo: 'app' });
	if ('error' in added) throw new Error(added.error);
	const node = () => ed.find(added.id)!.node;
	const loaded = leafOf(node(), ed.doc, undefined, undefined)!;
	const key = () =>
		repositoryPreviews([leafOf(node(), ed.doc, loaded, undefined, false, ed.page.value.theme)]);
	expect(key()).toEqual([]);
	ed.setLook(node(), 'repository');
	expect(key()).toEqual([added.id]);
	ed.setLook(node(), 'people');
	expect(key()).toEqual([]);
	ed.setDefaultLook('site', 'githubContributors', 'repository');
	expect(key()).toEqual([]);
	ed.setLook(node());
	expect(key()).toEqual([added.id]);
	ed.setDefaultLook('page', 'githubContributors', 'people');
	expect(key()).toEqual([]);
	ed.setDefaultLook('page', 'githubContributors');
	expect(key()).toEqual([added.id]);
	ed.setLook(node(), 'auto');
	expect(key()).toEqual([]);
});

it('restricts inherited link variants to eligible sources and leaves fallback links alone', () => {
	const themes = {
		page: { cardLooks: { link: 'tickets' } },
		site: { cardLooks: { link: 'icon' } }
	};
	expect(inheritedLook('link', themes, 'https://tangled.org/name')).toBe('tickets');
	expect(inheritedLook('link', themes, 'https://tangled.org/name/repo')).toBe('icon');
	expect(inheritedLook('link', themes, 'https://example.org/')).toBe('icon');
	const ctx = {
		did,
		todo: [],
		detectPlatform: () => null,
		platformHex: () => undefined,
		lookThemes: themes
	};
	const fallback = {
		id: 'bad',
		kind: 'leaf',
		content: { $type: 'unknown' },
		fallback: { uri: 'https://example.org/' }
	};
	expect(readNode(fallback, ctx)?.leaf.item.cardData.look).toBeUndefined();
	const record = {
		...fallback,
		content: {
			$type: 'page.atmo.content#recordRef',
			uri: `at://${did}/app.bsky.feed.generator/test`
		}
	};
	expect(readNode(record, ctx)?.kind).toBe('recordLink');
	expect(readNode(record, ctx)?.leaf.item.cardData.look).toBeUndefined();
	const link = {
		id: 'a',
		kind: 'leaf',
		content: { $type: 'page.atmo.content#link', uri: 'https://example.org/' }
	};
	expect(readNode(link, ctx)?.leaf.item.cardData.look).toBe('icon');
	expect(
		readNode({ ...link, style: { look: 'future' } }, ctx)?.leaf.item.cardData.look
	).toBeUndefined();
});

it.each([
	['outline', 'minimal'],
	['pill', 'ticket']
])(
	'copies across pages, saves and reloads through FakeRepo and draws list %s and grid %s in SSR',
	checkPublishedDefaults
);

function mockIdentity() {
	vi.stubGlobal('fetch', async (request: RequestInfo | URL) => {
		const url = new URL(request instanceof Request ? request.url : String(request));
		if (url.pathname.endsWith('getProfile'))
			return Response.json({ did, handle: 'studio.example.org' });
		if (url.hostname === 'plc.directory')
			return Response.json({
				id: did,
				alsoKnownAs: ['at://studio.example.org'],
				service: [
					{
						id: '#atproto_pds',
						type: 'AtprotoPersonalDataServer',
						serviceEndpoint: 'https://pds.example.org'
					}
				]
			});
		return Response.json({ error: 'RecordNotFound' }, { status: 404 });
	});
}

it('publishes the new map fallback and explicit Standard without changing the map URL', async () => {
	mockIdentity();
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const repo = new FakeRepo(did);
	const ed = new EditorState(openEditor(repo.host(), doc), async () => doc);
	ed.start('bento');
	for (const look of [undefined, 'standard']) {
		const added = ed.addElement(elementOf('mapLocation')!, {
			lat: '52.517',
			lon: '13.39',
			zoom: 11,
			linkToGoogleMaps: true,
			look
		});
		if ('error' in added) throw Error(added.error);
	}
	expect((await ed.core.save()).error).toBeFalsy();
	const site = repo.get('page.atmo.site', 'self')!;
	const pages = ed.doc.pages.map((p) => ({
		uri: pageUri(ed.doc, p.rkey),
		value: repo.get('page.atmo.page', p.rkey)!
	}));
	const props = await loadView({
		did,
		path: '/',
		base: '',
		loaded: { site, pages, known: [], todo: [], migrated: true, complete: true }
	});
	const maps = props.view.sections
		.flatMap((section) => ('children' in section ? section.children : []))
		.flatMap((node) =>
			node.type === 'leaf' && node.item.cardType === 'mapLocation' ? [node.item.cardData.look] : []
		);
	expect(maps).toEqual(['watercolor', 'standard']);
	const { body } = await render(Site, { props });
	expect(body.match(/https:\/\/maps.google.com\/maps\?q=52.517%2C13.39/g)).toHaveLength(2);
});

it('saves custom design colors without replacing legacy typography, Looks or site metadata', async () => {
	mockIdentity();
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const repo = new FakeRepo(did);
	const ed = new EditorState(openEditor(repo.host(), doc), async () => doc);
	ed.start('bento');
	const id = button(ed);
	ed.setLook(ed.find(id)!.node, 'auto');
	ed.setDefaultLook('page', 'button', 'outline');
	const legacy = {
		preset: 'minimal-1',
		scheme: 'dark',
		bodyLeading: 'airy',
		cardLooks: { button: 'ticket', text: 'quote' },
		future: { keep: true }
	};
	ed.edit((draft) => {
		draft.site.value.name = 'Paper boat';
		draft.site.value.theme = legacy;
	});
	expect((await ed.core.save()).error).toBeFalsy();
	repo.log = [];
	const current = readChoice(ed.doc.site.value.theme, false);
	const overrides = { accent: rgb('524afe'), base: rgb('fceadd'), secondary: rgb('d9ff58') };
	ed.edit((draft) => {
		draft.site.value.theme = applyChoice(draft.site.value.theme, current, {
			...current,
			locked: true,
			overrides
		});
	});
	expect((await ed.core.save()).error).toBeFalsy();
	expect(repo.log.filter((call) => call.startsWith('putRecord'))).toEqual([
		'putRecord page.atmo.site/self'
	]);
	const next = await reopen(repo);
	expect(next.doc.site.value).toMatchObject({ name: 'Paper boat', theme: legacy });
	expect(readChoice(next.doc.site.value.theme, false)).toMatchObject({ locked: true, overrides });
	expect(cardLooks(next.page.value.theme).button).toBe('outline');
	expect(preview(next, id)).toBe('auto');
});

async function checkPublishedDefaults(siteLook: string, pageLook: string) {
	mockIdentity();
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const repo = new FakeRepo(did);
	const ed = new EditorState(openEditor(repo.host(), doc), async () => doc);
	ed.start('bento');
	const home = ed.open;
	const id = button(ed);
	const custom = button(ed);
	ed.setLook(ed.find(custom)!.node, 'auto');
	ed.setDefaultLook('site', 'button', siteLook);
	ed.setDefaultLook('page', 'button', pageLook);
	ed.setDefaultLook('site', 'link', 'minimal');
	const link = ed.addElement(elementOf('link')!, {
		href: 'https://example.org/studio',
		title: 'Studio guide'
	});
	if ('error' in link) throw new Error(link.error);
	expect(preview(ed, link.id)).toBe('minimal');
	const copy = cardOf(ed, id)!;
	const override = cardOf(ed, custom)!;
	const page = ed.addPage('Archive')!;
	const section = ed.addSection('links');
	const copied = transfer(ed, copy, { page, section }, 'copy')!;
	const copiedOverride = transfer(ed, override, { page, section }, 'copy')!;
	expect(preview(ed, copied)).toBe(siteLook);
	expect(preview(ed, copiedOverride)).toBe('auto');
	await ed.core.refreshWritable();
	expect((await ed.core.save()).error).toBeFalsy();
	for (const [key, { value }] of repo.records) {
		const [collection, rkey] = key.split('/');
		expect(atmoWriteRefusal({ allowed: true, did, collection, rkey, record: value })).toBeNull();
	}
	const next = await reopen(repo);
	expect(cardLooks(next.doc.site.value.theme).button).toBe(siteLook);
	const site = repo.get('page.atmo.site', 'self')!;
	const pages = next.doc.pages.map((p) => ({
		uri: pageUri(next.doc, p.rkey),
		value: repo.get('page.atmo.page', p.rkey)!
	}));
	for (const [key, expected] of [
		[home, pageLook],
		[page, siteLook]
	]) {
		next.openPage(key);
		expect(preview(next, key === home ? id : copied)).toBe(expected);
		const props = await loadView({
			did,
			path: key === home ? '/' : '/archive',
			base: '',
			loaded: { site, pages, known: [], todo: [], migrated: true, complete: true }
		});
		const { body } = await render(Site, { props });
		expect(body).toContain(`data-action="${expected}"`);
		expect(body).toContain('data-action="auto"');
		expect(body).toContain(long);
		if (key === home) expect(body).toMatch(/<strong[^>]*>\s*Studio guide\s*<\/strong>/);
	}
	repo.log = [];
	next.setDefaultLook('site', 'button', 'filled');
	expect((await next.core.save()).error).toBeFalsy();
	expect(repo.log.filter((call) => call.startsWith('putRecord'))).toEqual([
		'putRecord page.atmo.site/self'
	]);
	repo.log = [];
	next.setDefaultLook('page', 'button', 'auto');
	expect((await next.core.save()).error).toBeFalsy();
	expect(repo.log.filter((call) => call.startsWith('putRecord'))).toEqual([
		`putRecord page.atmo.page/${page}`
	]);
	expect(cardLooks(repo.get('page.atmo.page', page)?.theme).button).toBe('auto');
}

async function reopen(repo: FakeRepo) {
	const entries = [...repo.records].map(([key, record]) => ({
		uri: `at://${did}/${key}`,
		...structuredClone(record)
	}));
	const loaded = await loadDocument(did, {
		get: async (collection, key) =>
			entries.find((entry) => entry.uri.endsWith(`/${collection}/${key}`)) ?? null,
		list: async (collection) =>
			entries.filter((entry) => entry.uri.startsWith(`at://${did}/${collection}/`))
	});
	if (loaded.kind !== 'document') throw new Error('Missing document');
	return new EditorState(openEditor(repo.host(), loaded.doc), async () => loaded.doc);
}
