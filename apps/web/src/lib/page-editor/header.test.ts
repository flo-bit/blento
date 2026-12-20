import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import {
	addExternal,
	blankDocument,
	FakeRepo,
	pageUri,
	renameNavigation
} from '@atmo-dev/kit/page-editor/core';
import { readHeader } from '#lib/page/header.ts';
import {
	addMenuPage,
	customHeader,
	restoreHeader,
	setHeader,
	showHeader,
	showProfile
} from './header.ts';
import { layoutCode, readLayout } from '../page/layout-link.ts';
import { useLayout } from './layout-link.ts';
import { setType } from './appearance.ts';
import { starter } from '#lib/home/iterations/starter.ts';
import { legacyProjects } from '#lib/home/iterations/legacy-projects.fixture.ts';
import { revive } from '#lib/home/iterations/revive.ts';
import { layoutDefault } from '#lib/home/iterations/preview-choice.ts';

vi.mock('$app/state', () => ({
	page: { data: {}, params: {}, url: new URL('https://example.org/') }
}));
vi.mock('$app/server', async (original) => ({
	...(await original<object>()),
	query: () => Object.assign(() => Promise.reject(new Error('offline')), { __: { type: 'query' } })
}));
const { loadView } = await import('#lib/atmo/view.server.ts');
const { default: Site } = await import('#lib/atmo/view/Site.svelte');
const { EditorState } = await import('./editor.svelte.ts');
const { openEditor } = await import('./document.ts');

afterEach(() => {
	vi.unstubAllGlobals();
});

it('adds Blank or a native starter and its media without replacing the site or the previous page', async () => {
	const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(new FakeRepo(did).host(), doc), async () => doc);
	ed.start('links', 'violet');
	ed.setSiteText('name', 'My studio');
	const theme = ed.doc.site.value.theme;
	const original = ed.home?.value.sections;
	addMenuPage(ed, 'Work');
	expect(ed.sections).toEqual([]);
	const first = ed.page.value.path;
	const load = async () => new Blob(['test'], { type: 'image/webp' });
	const projects = await starter('carousel', layoutDefault('carousel'), 'https://atmo.page', load);
	legacyProjects(projects.doc);
	expect(addMenuPage(ed, 'Work', projects.doc)).toBeUndefined();
	const copy = await starter('gallery', layoutDefault('gallery'), 'https://atmo.page', load);
	const added = addMenuPage(ed, 'Work', revive(copy.doc, copy.images));
	expect(ed.doc.tasks.length).toBeGreaterThan(0);
	expect(ed.doc.tasks.every((task) => task.page === added)).toBe(true);
	expect(ed.page.value.path).not.toBe(first);
	expect(ed.content.map((node) => node.preset)).toContain('gallery');
	expect(ed.profile).toBeUndefined();
	expect(ed.doc.site.value.theme).toEqual(theme);
	expect(ed.doc.site.value.name).toBe('My studio');
	expect(ed.home?.value.sections).toEqual(original);
	ed.undo();
	expect(ed.pages).toHaveLength(2);
	expect(ed.doc.tasks).toHaveLength(0);
	ed.redo();
	expect(ed.pages).toHaveLength(3);
	expect(ed.doc.tasks).toHaveLength(copy.doc.tasks.length);
});

it.each(['carousel', 'blog'] as const)(
	'adds %s as a single page in one undo step',
	async (layout) => {
		const doc = blankDocument('did:plc:aaaaaaaaaaaaaaaaaaaaaaaa', '3lcqwrgw7yy22');
		const ed = new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
		const copy = await starter(
			layout,
			layoutDefault(layout),
			'https://atmo.page',
			async () => new Blob(['test'], { type: 'image/webp' })
		);
		const key = addMenuPage(ed, 'Work', revive(copy.doc, copy.images));
		expect(key).toBeTruthy();
		expect(ed.pages).toHaveLength(2);
		expect(ed.content.map((node) => node.preset)).toContain(
			layout === 'carousel' ? 'split' : 'list'
		);
		expect(ed.doc.tasks.every((task) => task.page === key)).toBe(true);
		ed.undo();
		expect(ed.pages).toHaveLength(1);
		expect(ed.doc.tasks).toHaveLength(0);
	}
);

it.each(['compact', 'center', 'side'] as const)(
	'restores a hidden %s profile and local menu without changing their order or contents',
	async (style) => {
		const doc = blankDocument('did:plc:aaaaaaaaaaaaaaaaaaaaaaaa', '3lcqwrgw7yy22');
		const repo = new FakeRepo(doc.did);
		const ed = new EditorState(openEditor(repo.host(), doc), async () => doc);
		ed.start('links');
		const home = ed.open;
		addMenuPage(ed, 'About');
		ed.openPage(home);
		if (style === 'side') ed.setProfile(ed.page, 'side');
		else ed.setProfile(ed.page, 'top', style);
		ed.showPicture(ed.page, false);
		setHeader(ed, { layout: 'rail', fade: true }, false);
		const before = ed.sections;
		const look = readHeader(ed.page.value.theme);
		const menu = ed.menu;
		ed.setProfile(ed.page, 'none');
		setHeader(ed, { layout: 'none', fade: true }, false);
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		expect(ed.profileOf(ed.page)).toBe('none');
		showProfile(ed);
		expect(readHeader(ed.page.value.theme)?.layout).toBe('none');
		showHeader(ed);
		expect(ed.sections).toEqual(before);
		expect(readHeader(ed.page.value.theme)).toEqual(look);
		expect(customHeader(ed.page)).toBe(true);
		expect(ed.menu).toEqual(menu);
		ed.undo();
		expect(readHeader(ed.page.value.theme)?.layout).toBe('none');
		ed.undo();
		expect(ed.profileOf(ed.page)).toBe('none');
	}
);

it('only reads supported header presentation fields', () => {
	expect(readHeader({ header: { layout: 'unknown', fade: true } })).toBeUndefined();
	expect(readHeader({ header: { layout: 'rail', fade: 'yes', style: 'unsafe' } })).toEqual({
		layout: 'rail'
	});
});

it('renames only generated page labels and saves custom labels and external links unchanged', async () => {
	const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const repo = new FakeRepo(did);
	const ed = new EditorState(openEditor(repo.host(), doc), async () => doc);
	ed.start('bento');
	const home = ed.open;
	addMenuPage(ed, 'Studio visits');
	const uri = pageUri(ed.doc, ed.open);
	ed.edit((draft) => {
		addExternal(draft, 'Studio visits', 'https://shop.example.org/');
	});
	const external = { label: 'Studio visits', uri: 'https://shop.example.org/' };
	ed.rename(ed.page, '🪶'.repeat(65));
	expect(ed.menu[1].label).toBe('🪶'.repeat(64));
	ed.rename(ed.page, '');
	expect(ed.menu[1].label).toBe('studio-visits');
	ed.rename(ed.page, 'Studio hours');
	expect(ed.menu[1].label).toBe('Studio hours');
	ed.edit((draft) => renameNavigation(draft, 1, 'Visit'));
	ed.rename(ed.page, 'Open studio');
	expect(ed.page.value.title).toBe('Open studio');
	expect(ed.page.value.path).toBe('/studio-visits');
	ed.rename(ed.home!, 'Journal');
	const menu = [
		{ label: 'Journal', uri: pageUri(ed.doc, home) },
		{ label: 'Visit', uri },
		external
	];
	expect(ed.menu).toEqual(menu);
	await ed.core.refreshWritable();
	expect((await ed.core.save()).error).toBeFalsy();
	expect(repo.records.get('page.atmo.site/self')!.value.navigation).toEqual(menu);
});

it('adding a first menu keeps a legacy name-only bar intact', () => {
	const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(new FakeRepo(did).host(), doc), async () => doc);
	ed.start('links');
	ed.setSiteText('description', 'Not displayed in the bar');
	const home = ed.open;
	ed.edit((draft) => {
		draft.pages[0].value.theme = { header: { layout: 'bar' } };
	});
	addMenuPage(ed, 'About');
	ed.openPage(home);
	expect(readHeader(ed.page.value.theme)).toEqual({ layout: 'bar' });
	expect(ed.menu).toHaveLength(2);
});

it('puts a first menu above an old centered profile and does not reveal hidden profiles', () => {
	const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(new FakeRepo(did).host(), doc), async () => doc);
	ed.start('links');
	const home = ed.open;
	ed.edit((draft) => {
		draft.pages[0].value.theme = { header: { layout: 'center', future: 1 } };
	});
	addMenuPage(ed, 'About');
	ed.openPage(home);
	expect(ed.page.value.theme).toMatchObject({
		header: { layout: 'center', separate: true, profile: 'center', future: 1 }
	});
	ed.edit((draft) => {
		draft.pages[0].value.theme = { header: { layout: 'floating' } };
	});
	const node = ed.profile;
	setHeader(ed, { layout: 'bar' });
	expect(ed.profile).toEqual(node);
	expect(ed.profileOf(ed.page)).toBe('none');
	ed.setProfile(ed.page, 'top');
	expect(ed.profileOf(ed.page)).toBe('top');
	expect(readHeader(ed.page.value.theme)?.layout).toBe('bar');
});

it('shares navigation but not profiles, including page exceptions, new pages and layout gifts', () => {
	const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(new FakeRepo(did).host(), doc), async () => doc);
	ed.start('bento');
	const home = ed.open;
	ed.setProfile(ed.page, 'top', 'center');
	const profile = ed.profile;
	setHeader(ed, { layout: 'bar' });
	expect(ed.profile).toEqual(profile);
	expect(readHeader(ed.page.value.theme)?.profile).toBe('center');
	const second = ed.addPage('Two');
	expect(readHeader(ed.page.value.theme)).toEqual({ layout: 'bar', separate: true });
	expect(ed.profile).toBeUndefined();
	setHeader(ed, { layout: 'floating' }, false);
	expect(customHeader(ed.page)).toBe(true);
	addMenuPage(ed, 'Three');
	expect(readHeader(ed.page.value.theme)?.layout).toBe('bar');
	setHeader(ed, { layout: 'rail', fade: true });
	ed.openPage(second!);
	expect(readHeader(ed.page.value.theme)?.layout).toBe('floating');
	restoreHeader(ed);
	expect(readHeader(ed.page.value.theme)).toEqual({ layout: 'rail', separate: true, fade: true });
	ed.openPage(home);
	expect(readHeader(ed.page.value.theme)).toMatchObject({ layout: 'rail', profile: 'center' });
	ed.setProfile(ed.page, 'none');
	setHeader(ed, { layout: 'none' });
	expect(ed.profileOf(ed.page)).toBe('none');
	expect(ed.profile).toEqual(profile);
	ed.setProfile(ed.page, 'side');
	expect(readHeader(ed.page.value.theme)?.layout).toBe('none');
	ed.addSection('links');
	const gift = layoutCode(ed.sections, {
		header: { layout: 'bar', separate: true, custom: true, profile: 'compact', bio: 'Private' }
	})!;
	expect(readLayout(gift)?.header).toEqual({ layout: 'bar', separate: true, profile: 'compact' });
	const theme = ed.doc.site.value.theme;
	expect(useLayout(ed, gift)).toBe(true);
	expect(ed.doc.site.value.theme).toEqual(theme);
	expect(readHeader(ed.page.value.theme)).toEqual({ layout: 'none', separate: true });
});

function offlineProfile(did: string) {
	vi.stubGlobal('fetch', async (request: RequestInfo | URL) => {
		const url = new URL(request instanceof Request ? request.url : String(request));
		if (url.hostname === 'plc.directory')
			return Response.json({
				id: did,
				alsoKnownAs: ['at://press.example.org'],
				service: [
					{
						id: '#atproto_pds',
						type: 'AtprotoPersonalDataServer',
						serviceEndpoint: 'https://pds.example.org'
					}
				]
			});
		if (url.pathname.endsWith('getProfile'))
			return Response.json({ did, handle: 'press.example.org' });
		return Response.json({ error: 'RecordNotFound' }, { status: 404 });
	});
}

it.each(['links', 'bento'] as const)(
	'adds the real home page to an empty %s menu in one undo step and renders the saved link',
	async (starter) => {
		const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
		offlineProfile(did);
		const doc = blankDocument(did, '3lcqwrgw7yy22');
		const repo = new FakeRepo(did);
		const ed = new EditorState(openEditor(repo.host(), doc), async () => doc);
		ed.start(starter);
		const home = ed.open;
		const uri = pageUri(ed.doc, home);
		const sections = ed.sections;
		// Choosing presentation alone could never create the missing navigation.
		setHeader(ed, { layout: 'center', fade: true });
		expect(ed.menu).toEqual([]);
		showHeader(ed);
		expect(ed.menu).toEqual([{ label: 'Home', uri }]);
		ed.undo();
		expect(ed.menu).toEqual([]);
		ed.redo();
		ed.edit((draft) => renameNavigation(draft, 0, 'Studio'));
		setHeader(ed, { layout: 'none', fade: true }, false);
		showHeader(ed);
		showHeader(ed);
		expect(ed.pages).toHaveLength(1);
		expect(ed.sections).toEqual(sections);
		expect(ed.menu).toEqual([{ label: 'Studio', uri }]);
		expect(readHeader(ed.page.value.theme)).toMatchObject({ layout: 'center', fade: true });
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		const site = repo.records.get('page.atmo.site/self')!.value;
		const pages = [{ uri, value: repo.records.get(`page.atmo.page/${home}`)!.value }];
		const props = await loadView({
			did,
			path: '/',
			base: '',
			loaded: { site, pages, known: [], todo: [], migrated: true, complete: true }
		});
		const { body } = await render(Site, { props });
		expect(body.match(/<nav\b/g)).toHaveLength(1);
		expect(body).toMatch(/<nav[^>]*>[^]*?href="\/"[^]*?Studio[^]*?<\/nav>/);
		expect(body).not.toContain('Edit header');
	}
);

it('saves independent presentation and renders a single menu on the server', async () => {
	const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
	offlineProfile(did);
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const repo = new FakeRepo(did);
	const ed = new EditorState(openEditor(repo.host(), doc), async () => doc);
	ed.start('landing');
	ed.setSiteText('name', 'Lucent Press');
	ed.setSiteText('description', 'Independent essays');
	const home = ed.open;
	addMenuPage(ed, 'Editions');
	ed.openPage(home);
	ed.edit((draft) => {
		draft.pages.find((entry) => entry.rkey === home)!.value.theme = {
			header: { future: true },
			shareLayout: true
		};
		setType(draft, 'headingTracking', 'tight');
		setType(draft, 'bodyLeading', 'airy');
		setType(draft, 'textMeasure', 'narrow');
		setType(draft, 'buttonStyle', 'print');
		addExternal(draft, 'Shop', 'shop.example.org');
	});
	ed.setProfile(ed.page, 'top');
	setHeader(ed, { layout: 'rail', fade: true });
	const original = ed.profile;
	setHeader(ed, { layout: 'none' });
	expect(ed.profile).toEqual(original);
	ed.undo();
	expect(readHeader(ed.page.value.theme)).toEqual({ layout: 'rail', fade: true, separate: true });
	await ed.core.refreshWritable();
	expect((await ed.core.save()).error).toBeFalsy();
	const pages = ed.pages.map((entry) => ({
		uri: pageUri(ed.doc, entry.rkey),
		value: repo.records.get(`page.atmo.page/${entry.rkey}`)!.value
	}));
	expect(pages.find((entry) => entry.uri.endsWith(`/${home}`))?.value.theme).toMatchObject({
		header: { layout: 'rail', fade: true, future: true },
		shareLayout: true
	});
	const site = repo.records.get('page.atmo.site/self')!.value;
	expect(site.theme).toMatchObject({ menuHeader: { layout: 'rail', fade: true, separate: true } });
	expect(pages.every((entry) => readHeader(entry.value.theme)?.layout === 'rail')).toBe(true);
	const props = await loadView({
		did,
		path: '/',
		base: '',
		loaded: { site, pages, known: [], todo: [], migrated: true, complete: true }
	});
	expect(props.view.header).toEqual({ layout: 'rail', fade: true, separate: true });
	const { body, head } = await render(Site, { props });
	// Without an uploaded image: the page's designed card, by version.
	expect(head).toMatch(
		new RegExp(`property="og:image" content="[^"]*/${did}/og\\.jpg\\?v=[0-9a-f]{24}"`)
	);
	expect(head).not.toContain('/og-new.png');
	expect(head).not.toContain('property="og:url"');
	const image = (letter: string) => ({
		image: {
			$type: 'blob',
			ref: { $link: `bafkrei${letter.repeat(52)}` },
			mimeType: 'image/png',
			size: 100
		}
	});
	const portrait = image('a');
	const favicon = image('b');
	const openGraphImage = image('c');
	const custom = await loadView({
		did,
		path: '/',
		base: '',
		loaded: {
			site: {
				...site,
				canonicalUrl: 'https://lucent.example.org/',
				icon: portrait,
				openGraphImage,
				theme: { ...(site.theme as object), favicon }
			},
			pages,
			known: [],
			todo: [],
			migrated: true,
			complete: true
		}
	});
	const metadata = await render(Site, { props: custom });
	expect(metadata.head.match(/rel="canonical"/g)).toHaveLength(1);
	expect(metadata.head).toContain('rel="canonical" href="https://lucent.example.org"');
	expect(metadata.head).toContain('property="og:url" content="https://lucent.example.org"');
	expect(metadata.head).toContain(`rel="icon" href="${custom.view.icon}"`);
	expect(custom.view.icon).toContain(favicon.image.ref.$link);
	expect(custom.view.openGraphImage).toContain(`${openGraphImage.image.ref.$link}@jpeg`);
	expect(metadata.head).toContain(`property="og:image" content="${custom.view.openGraphImage}"`);
	expect(metadata.head).toContain(`name="twitter:image" content="${custom.view.openGraphImage}"`);
	expect(metadata.head).not.toContain('/og-new.png');
	expect(metadata.head).not.toContain('og.jpg');
	expect(custom.data.publication?.icon).toEqual(portrait.image);
	expect(custom.view.layoutCode).toEqual(props.view.layoutCode);
	expect(body.match(/<nav\b/g)).toHaveLength(1);
	expect(body).toContain('data-layout="rail"');
	expect(body).toContain('data-heading-tracking="tight"');
	expect(body).toContain('data-body-leading="airy"');
	expect(body).toContain('data-text-measure="narrow"');
	expect(body).toContain('data-button-style="print"');
	expect(body).toContain('Lucent Press');
	expect(body).toContain('href="/editions"');
	expect(body).toContain(
		'href="https://shop.example.org/" target="_blank" rel="noopener noreferrer"'
	);
	expect(body).not.toContain('Header and menu');
	expect(body).toContain('Independent essays');
	expect(body.indexOf('<nav')).toBeLessThan(body.indexOf('data-profile'));
	const hidden = await render(Site, {
		props: {
			...props,
			view: { ...props.view, header: { layout: 'center', separate: true, profile: 'hidden' } }
		}
	});
	expect(hidden.body).toContain('<nav');
	expect(hidden.body).not.toContain('data-profile');
	for (const layout of ['none', 'floating', 'bar', 'center', 'rail'] as const) {
		const html = async (separate?: true) =>
			(
				await render(Site, {
					props: { ...props, view: { ...props.view, header: { layout, separate } } }
				})
			).body;
		const modern = await html(true);
		expect(modern).toContain('Independent essays');
		expect(modern.includes('<nav')).toBe(layout !== 'none');
		const legacy = await html();
		expect(legacy.includes('Independent essays')).toBe(layout === 'center' || layout === 'rail');
		if (layout === 'center')
			expect(legacy.indexOf('data-profile')).toBeLessThan(legacy.indexOf('<nav'));
	}
});
