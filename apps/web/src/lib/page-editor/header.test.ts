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
import { addMenuPage, setHeader } from './header.ts';
import { setType } from './appearance.ts';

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

it('saves page-local presentation and renders a single menu on the server', async () => {
	const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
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
	setHeader(ed, { layout: 'rail', fade: true });
	const original = ed.profile;
	setHeader(ed, { layout: 'none' });
	expect(ed.profile).toEqual(original);
	ed.undo();
	expect(readHeader(ed.page.value.theme)).toEqual({ layout: 'rail', fade: true });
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
	const props = await loadView({
		did,
		path: '/',
		base: '',
		loaded: { site, pages, known: [], todo: [], migrated: true, complete: true }
	});
	expect(props.view.header).toEqual({ layout: 'rail', fade: true });
	const { body } = await render(Site, { props });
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
});
