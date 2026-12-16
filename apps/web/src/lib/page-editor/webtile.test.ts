import { afterEach, expect, it, vi } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { TILES } from '@blento/legacy-migrate';
import {
	allowedTile,
	browseTiles,
	forgetTiles,
	searchTiles,
	sharedCategories
} from '../atmo/tile-catalog.ts';
import { tilePointer, tileAddress, tileUrl } from '../page/webtile.ts';
import { registry } from './registry.ts';
import { openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { webTile } from './webtile.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const uri = `at://${did}/ing.dasl.masl/sun`;
const url = `https://apps.atmo.tools/app/${did}/sun`;
const cid = 'bafyreigov5irjf562ggc4ankcqokwmldnc33fvivudjflldtkl3ufj6qhe';
const app = { uri, cid, name: 'Sky dial' };
afterEach(() => {
	vi.unstubAllGlobals();
	forgetTiles();
});

it('takes only exact tile pointers and store pages, never placeholders or malformed pins', () => {
	for (const input of [uri, url, url + '?ref=friend', url.replaceAll(':plc:', '%3Aplc%3A')])
		expect(tileAddress(input)?.uri).toBe(uri);
	for (const input of [
		uri + '?cid=test',
		uri.replace(did, 'somebody.example.org'),
		url.replace('apps.', 'other.'),
		url + '/edit',
		url + '%2F',
		TILES.dino,
		TILES.tetris
	])
		expect(tileAddress(input)).toBeNull();
	expect(tilePointer({ uri, cid: 'bad' })).toBeNull();
	expect(tileUrl(tilePointer(app)!)).toBe(url);
});

it('round trips a native tile, replacement and Undo through the editor, List and first publish', async () => {
	const repo = new FakeRepo(did);
	const host = repo.host();
	host.cards = registry;
	const doc = blankDocument(did, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(host, doc), async () => doc);
	ed.start('bento');
	expect(ed.detect(uri)?.element.type).toBe(webTile);
	expect(ed.addFromUrl(url)).toHaveProperty('id');
	const id = ed.selected!;
	const node = () => ed.find(id)!.node;
	expect(node().content).toEqual({ $type: 'page.atmo.content#tile', uri });
	expect(ed.editCard(node(), { uri: uri + 'rise', title: 'Dawn' })).toBeUndefined();
	expect(node().fallback?.uri).toBe(url + 'rise');
	ed.undo();
	expect(node().fallback?.uri).toBe(url);
	ed.setLayout(ed.section!, 'links');
	expect(node().placement).toBeUndefined();
	expect(ed.editCard(node(), { uri, cid, title: 'Sky dial' })).toBeUndefined();
	await ed.core.refreshWritable();
	expect((await ed.core.save()).error).toBeFalsy();
	const record = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
	expect(validateRecord(record)).toEqual([]);
	expect(JSON.stringify(record)).toContain(cid);
	expect(webTile.read(node())).toEqual({ uri, cid, title: 'Sky dial' });
	expect(node().fallback).toMatchObject({ title: 'Sky dial', uri: url });
});

it('starts only the matching, unlabelled store revision and omits covered search results', async () => {
	const signal = new AbortController().signal;
	const mock = vi.fn();
	vi.stubGlobal('fetch', mock);
	const current = tilePointer(uri)!;
	for (const hidden of [
		{ ...app, uri: uri + 'rise' },
		{ ...app, covered: true },
		{ ...app, labels: ['!warn'] },
		{ ...app, cid: null },
		null
	]) {
		forgetTiles();
		mock.mockResolvedValueOnce(Response.json({ app: hidden }));
		expect(await allowedTile(current, signal)).toBeUndefined();
	}
	forgetTiles();
	mock.mockResolvedValueOnce(Response.json({ app }));
	expect(await allowedTile({ ...current, cid: 'b' + 'b'.repeat(58) }, signal)).toBeUndefined();
	mock.mockResolvedValueOnce(Response.json({ app }));
	expect((await allowedTile(current, signal))?.pointer).toEqual({ ...current, cid });
	// Asked once per page view: a restart does not ask the store again.
	const calls = mock.mock.calls.length;
	expect((await allowedTile(current, signal))?.name).toBe('Sky dial');
	expect(mock.mock.calls.length).toBe(calls);
	mock.mockResolvedValueOnce(Response.json({ apps: [app, { ...app, covered: true }] }));
	expect(await searchTiles('sun', signal)).toHaveLength(1);
	expect(mock).toHaveBeenLastCalledWith(
		'https://apps.atmo.tools/xrpc/tools.atmo.apps.search?limit=12&q=sun',
		expect.objectContaining({ credentials: 'omit', redirect: 'error' })
	);
});

it('browses the store with its own lists, categories and cursors, and keeps only safe fields', async () => {
	const signal = new AbortController().signal;
	const mock = vi.fn();
	vi.stubGlobal('fetch', mock);
	const shot = 'https://cdn.bsky.app/img/feed_thumbnail/plain/did/cid@webp';
	mock.mockResolvedValueOnce(
		Response.json({
			apps: [
				{ ...app, screenshot: shot, icon: 'javascript:alert(1)', categories: ['games', 'Bad Tag'] },
				{ ...app, uri: uri + '2', name: 'Pour', categories: ['games', 'music'] },
				{ ...app, uri: uri + '3', covered: true }
			],
			cursor: 'next'
		})
	);
	const page = await browseTiles({ list: 'listNew', category: 'games' }, signal);
	expect(mock).toHaveBeenLastCalledWith(
		'https://apps.atmo.tools/xrpc/tools.atmo.apps.listNew?limit=24&category=games',
		expect.objectContaining({ credentials: 'omit' })
	);
	expect(page.cursor).toBe('next');
	expect(page.apps).toHaveLength(2);
	expect(page.apps[0]).toMatchObject({ screenshot: shot, categories: ['games'], url });
	expect(page.apps[0].icon).toBeUndefined();
	expect(sharedCategories(page.apps)).toEqual(['games']);
	mock.mockResolvedValueOnce(Response.json({ apps: [] }));
	await browseTiles({ q: 'sand', cursor: 'next' }, signal);
	expect(mock).toHaveBeenLastCalledWith(
		'https://apps.atmo.tools/xrpc/tools.atmo.apps.search?limit=24&q=sand&cursor=next',
		expect.anything()
	);
});
