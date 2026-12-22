import { resolveObjectURL } from 'node:buffer';
import { it, expect, vi } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo, memoryDraftStore } from '@atmo-dev/kit/page-editor/core';
import { render } from 'svelte/server';
import { bridgeCards } from '../page/bridge/cards.ts';
import { createCardRegistry } from '../page/registry.ts';
import { leaves, pageSections } from '../page/layout.ts';
import { PAGE_HOST } from '../page/context.ts';
import MediaView from '../page-blocks/media/View.svelte';
import { EditorState } from './editor.svelte.ts';
import { cellOf, contentOf, openEditor } from './document.ts';
import { cardOf, duplicateCard, transfer, destinations } from './compose.ts';
import { leafOf } from './bridge.ts';
import { readCanvas, refOf } from '../page/canvas.ts';
import { cardSlot } from '../page/card.ts';
import { pastedLinks } from './paste-links.ts';
import { draftImages } from './drafts.ts';
import { elementOf } from './registry.ts';
import { eligibleLooks, explicitLook } from '../page/look.ts';

const owner = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
function fixture() {
	const repo = new FakeRepo(owner);
	const host = repo.host();
	const store = memoryDraftStore();
	const images = draftImages();
	host.drafts = {
		...store,
		set: async (key, value) => store.set(key, await images.pack(value)),
		get: async (key) => images.unpack(await store.get(key))
	};
	const open = (doc = blankDocument(owner, '3lcqwrgw7yy22')) =>
		new EditorState(openEditor(host, doc), async () => doc);
	const ed = open();
	ed.start('bento');
	return { ed, repo, open };
}

it('moves a link from Grid to Canvas and back without orphaning hosts or changing its placement', async () => {
	const { ed, open } = fixture();
	const grid = ed.content[0].id;
	const href = 'https://example.org/studio';
	ed.addFromUrl(href);
	const link = cardOf(ed)!;
	const canvas = ed.addSection('grid', 'canvas');
	const page = ed.open;
	expect(transfer(ed, link, { page, section: canvas, point: { x: 120, y: 340 } }, 'move')).toBe(
		link.node.id
	);
	const onBoard = ed.page.value;
	const hosts = () =>
		readCanvas(ed.find(canvas)!.node).scene.objects.flatMap((o) =>
			o.kind === 'host' ? [o.ref] : []
		);
	expect(hosts()).toEqual([refOf(link.node.id)]);
	const back = cardOf(ed)!;
	expect(destinations(ed, back).map((o) => o.section)).toContain(grid);
	expect(transfer(ed, back, { page, section: grid }, 'move')).toBe(link.node.id);
	expect(hosts()).toEqual([]);
	expect(ed.find(link.node.id)?.node).toEqual(link.node);
	ed.undo();
	expect(ed.page.value).toEqual(onBoard);
	ed.redo();
	expect(hosts()).toEqual([]);
	await ed.core.drafts.flush();
	const restored = open();
	await restored.restoreDrafts();
	expect(restored.page.value).toEqual(ed.page.value);
});
it('round trips a mixed Grid through Tiles, Carousel and List without losing either placement or pending media', async () => {
	const { ed, open } = fixture();
	const section = () => ed.content[0];
	ed.addFromUrl('https://example.org/studio');
	ed.addFromUrl('https://youtu.be/abcd1234XYZ');
	ed.addImageFile(new File(['image'], 'photo.png', { type: 'image/png' }));
	const before = section();
	const tasks = ed.doc.tasks;
	expect(tasks).toHaveLength(1);
	const ids = before.children!.map((n) => n.id);
	for (const mode of ['gallery', 'carousel', 'links', 'grid'] as const) {
		ed.setLayout(section(), mode);
		expect(section().preset).toBe(mode);
		expect(section().children!.map((n) => n.id)).toEqual(ids);
		expect(ed.doc.tasks).toEqual(tasks);
	}
	expect(section().children).toEqual(before.children);
	ed.setLayout(section(), 'gallery');
	const tiles = section();
	ed.beginAdd('local', tiles);
	ed.setLayout(tiles, 'carousel');
	const carousel = section();
	expect(ed.addFromUrl('https://example.org/stale')).toHaveProperty('error');
	ed.endAdd();
	ed.setLayout(tiles, 'gallery', 'Masonry');
	expect(section()).toBe(carousel);
	ed.undo();
	expect(section()).toEqual(tiles);
	ed.redo();
	await ed.core.drafts.flush();
	const restored = open();
	await restored.restoreDrafts();
	expect(restored.content[0]).toEqual(carousel);
	expect(restored.doc.tasks.map((t) => t.node)).toEqual(tasks.map((t) => t.node));
});

it('moves a player into a List at the chosen index and restores its Grid placement on Undo', () => {
	const { ed } = fixture();
	ed.addFromUrl('https://open.spotify.com/track/abc');
	const player = cardOf(ed)!;
	const section = ed.addSection('links');
	ed.addFromUrls(['https://example.org/one', 'https://example.org/two']);
	const before = ed.page.value;
	const current = cardOf(ed, player.node.id)!;
	expect(destinations(ed, current).map((option) => option.section)).toContain(section);
	expect(transfer(ed, current, { page: ed.open, section, index: 1 }, 'move')).toBe(player.node.id);
	const row = ed.find(section)!.node.children![1];
	expect(row).toEqual({ ...player.node, placement: undefined });
	ed.undo();
	expect(ed.page.value).toEqual(before);
});

it('pastes only complete lists of public addresses, not prose or credentials', () => {
	const url = 'https://example.org/studio';
	const record = `at://${owner}/example.test.record/123`;
	expect(pastedLinks(` ${url}\r\n\t${record}  `)).toEqual([url, record]);
	for (const other of [
		'notes',
		'javascript:void(0)',
		'https://name:secret@example.org',
		'https://bad\\url'
	]) {
		expect(pastedLinks(`${url}\n${other}`)).toBeNull();
	}
});

it('adds mixed cards in order, as one undoable and restorable edit', async () => {
	const { ed, open } = fixture();
	const before = ed.page.value;
	const urls = [
		'https://example.org/one',
		'https://www.youtube.com/watch?v=abcdefghijk',
		'https://example.org/two'
	];
	expect(ed.addFromUrls(urls)).toHaveProperty('id');
	const cards = ed.section!.children!.slice(-3);
	expect(cards.map((card) => ed.typeOf(card)?.cardType)).toEqual(['link', 'youtubeVideo', 'link']);
	for (const arrangement of ['default', 'wide'] as const) {
		const cells = cards.map((card) => cellOf(card, arrangement));
		expect(new Set(cells.map(({ x, y }) => `${x},${y}`)).size).toBe(3);
	}
	const after = ed.page.value;
	ed.undo();
	expect(ed.page.value).toEqual(before);
	ed.redo();
	expect(ed.page.value).toEqual(after);
	await ed.core.drafts.flush();
	const next = open();
	await next.restoreDrafts();
	expect(next.page.value).toEqual(after);
});

it('adds a Music batch in order without image tasks or nested embeds, even after reload', async () => {
	const { ed, open } = fixture();
	const before = ed.page.value;
	const album = 'https://plyr.fm/album/alb_aaaaaaaaaaaaaaaaaaaaaaaa.3example';
	const cover = 'https://example.org/cover.jpg';
	const nested = 'https://example.org/share?next=https://youtu.be/abcd1234XYZ';
	ed.beginAdd('local', ed.section);
	expect(ed.addFromUrls([album, cover, nested], true)).toHaveProperty('id');
	const check = (editor: EditorState) => {
		expect(editor.doc.tasks).not.toContainEqual(expect.objectContaining({ kind: 'uploadImage' }));
		const cards = editor.content[0].children!;
		expect(cards.map((card) => editor.typeOf(card)?.cardType)).toEqual([
			'plyr-fm-collection',
			'link',
			'link'
		]);
		expect(cards.map((card) => editor.settingsOf(card).href)).toEqual([
			album.replace('/album/', '/embed/album/'),
			cover,
			nested
		]);
	};
	check(ed);
	ed.undo();
	expect(ed.page.value).toEqual(before);
	ed.redo();
	await ed.core.drafts.flush();
	const next = open();
	await next.restoreDrafts();
	check(next);
	// The ordinary paste path still recognizes images and prepares their upload.
	expect(next.addFromUrls([album, cover])).toHaveProperty('id');
	expect(next.doc.tasks).toContainEqual(
		expect.objectContaining({ kind: 'uploadImage', url: cover })
	);
});

it.each([
	[
		'https://open.spotify.com/intl-de/track/abc?si=123',
		'spotify-list-embed',
		'https://open.spotify.com/track/abc'
	],
	[
		'https://open.spotify.com/embed/playlist/abc/',
		'spotify-list-embed',
		'https://open.spotify.com/playlist/abc'
	],
	[
		'https://music.apple.com/gb/album/title/123?i=456',
		'apple-music-embed',
		'https://music.apple.com/gb/song/456'
	],
	[
		'https://embed.music.apple.com/us/song/song-name/123',
		'apple-music-embed',
		'https://music.apple.com/us/song/123'
	],
	[
		'https://music.apple.com/de/playlist/pl.ab-c',
		'apple-music-embed',
		'https://music.apple.com/de/playlist/pl.ab-c'
	],
	['https://m.soundcloud.com/a/sets/b#t=23', 'soundcloud-embed', 'https://soundcloud.com/a/sets/b'],
	[
		'https://artist.bandcamp.com/track/a-b',
		'bandcamp-embed',
		'https://artist.bandcamp.com/track/a-b'
	],
	['http://www.plyr.fm/track/123/', 'plyr-fm', 'https://plyr.fm/track/123']
])('recognizes %s in paste and Music and keeps its player through save', async (url, kind, uri) => {
	const { ed, repo } = fixture();
	expect(ed.detect(url, true)).toEqual(ed.detect(url));
	expect(ed.addFromUrl(url)).toHaveProperty('id');
	const node = ed.find(ed.selected!)!.node;
	expect(ed.typeOf(node)?.cardType).toBe(kind);
	expect(node.content).toMatchObject({ uri });
	expect(leafOf(node, ed.doc, undefined, undefined)?.item.cardType).toBe(kind);
	await ed.core.refreshWritable();
	expect((await ed.core.save()).error).toBeFalsy();
	const record = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
	expect(validateRecord(record)).toEqual([]);
	expect(JSON.stringify(record)).toContain(uri);
});

it('drops an old embed title on music replacement but keeps the authored caption', () => {
	const { ed } = fixture();
	ed.addFromUrl('https://open.spotify.com/track/xyz');
	const id = ed.selected!;
	const node = () => ed.find(id)!.node;
	const content = node().content;
	if (content?.$type !== 'page.atmo.content#embed') throw Error('Expected player');
	ed.core.run('replaceNode', {
		page: ed.open,
		node: { ...node(), label: 'On repeat', content: { ...content, title: 'Old song' } }
	});
	expect(
		ed.changeMusic(node(), 'https://plyr.fm/album/alb_aaaaaaaaaaaaaaaaaaaaaaaa.3example')
	).toBeUndefined();
	expect(node().content).not.toHaveProperty('title');
	expect(node().label).toBe('On repeat');
	ed.undo();
	expect(node().content).toMatchObject({ title: 'Old song' });
});

it.each(['auto', 'album', 'vinyl'])(
	'replaces only the music source and retains compatible %s, placement and Undo',
	async (look) => {
		const { ed, open } = fixture();
		const album = 'https://plyr.fm/album/alb_aaaaaaaaaaaaaaaaaaaaaaaa.3example';
		ed.addFromUrl(album);
		const id = ed.selected!;
		const current = () => ed.find(id)!.node;
		ed.setLook(current(), look);
		const original = current();
		for (const bad of [
			'',
			'not a link',
			'https://open.spotify.com/track/',
			'https://example.org/open.spotify.com/album/abc',
			'https://user@open.spotify.com/track/abc',
			'https://music.apple.com/us/album/demo/123?i=bad',
			'https://music.apple.com/us/album/demo/123?i=',
			'https://music.apple.com/us/playlist/demo'
		]) {
			expect(ed.changeMusic(original, bad)).toBeTruthy();
			expect(current()).toBe(original);
		}
		expect(ed.changeMusic(original, album + '2')).toBeUndefined();
		expect(explicitLook(current().style)).toBe(look);
		expect(ed.changeMusic(original, album)).toBeTruthy();
		expect(ed.changeMusic(current(), 'plyr.fm/track/1')).toBeUndefined();
		expect(explicitLook(current().style)).toBe(look === 'album' ? undefined : look);
		const track = current();
		expect(ed.changeMusic(track, 'open.spotify.com/track/xyz')).toBeUndefined();
		const spotify = current();
		expect(spotify.placement).toEqual(original.placement);
		expect(explicitLook(spotify.style)).toBeUndefined();
		expect(ed.settingsOf(spotify)).toMatchObject({ spotifyType: 'track', spotifyId: 'xyz' });
		ed.undo();
		expect(current()).toEqual(track);
		ed.redo();
		await ed.core.drafts.flush();
		const next = open();
		await next.restoreDrafts();
		expect(next.find(id)!.node).toEqual(spotify);
	}
);

it.each(['gallery', 'carousel', 'links'] as const)(
	'keeps pasted players in %s through replacement, Undo and save',
	async (preset) => {
		const { ed, repo } = fixture();
		const target = ed.addSection('links', preset);
		ed.beginAdd('local', ed.section);
		const urls = [
			'https://open.spotify.com/playlist/abc',
			'https://music.apple.com/us/song/123',
			'https://soundcloud.com/a/b',
			'https://artist.bandcamp.com/track/a-b',
			'https://plyr.fm/track/123',
			'https://plyr.fm/album/alb_aaaaaaaaaaaaaaaaaaaaaaaa.3example',
			'https://youtu.be/abcd1234XYZ'
		];
		for (const url of urls) expect(ed.detect(url, true)).toEqual(ed.detect(url));
		const before = ed.page.value;
		expect(ed.addFromUrls(urls, true)).toHaveProperty('id');
		ed.undo();
		expect(ed.page.value).toEqual(before);
		ed.redo();
		const cards = () => ed.find(target)!.node.children!;
		const kinds = [
			'spotify-list-embed',
			'apple-music-embed',
			'soundcloud-embed',
			'bandcamp-embed',
			'plyr-fm',
			'plyr-fm-collection',
			'youtubeVideo'
		];
		expect(
			cards().map((card) => leafOf(card, ed.doc, undefined, undefined)?.item.cardType)
		).toEqual(kinds);
		const original = cards()[0];
		for (const [i, url] of urls.entries()) {
			if (i === 0 || i === urls.length - 1) continue;
			expect(ed.changeMusic(cards()[0], url)).toBeUndefined();
			expect(ed.typeOf(cards()[0])?.cardType).toBe(kinds[i]);
			expect(cards()[0].id).toBe(original.id);
			ed.undo();
			expect(cards()[0]).toEqual(original);
		}
		expect(ed.content).toHaveLength(2);
		const saved = cards();
		for (const mode of ['Masonry', 'Justified', 'Filmstrip', 'Slideshow', 'Grid'] as const) {
			ed.setLayout(ed.find(target)!.node, 'gallery', mode);
			expect(cards()).toEqual(saved);
		}
		ed.setLayout(ed.find(target)!.node, preset);
		expect(cards()).toEqual(saved);
		await ed.core.refreshWritable();
		expect((await ed.core.save()).error).toBeFalsy();
		const record = repo.records.get(`page.atmo.page/${ed.open}`)!.value;
		expect(validateRecord(record)).toEqual([]);
		const bridge = bridgeCards({
			did: owner,
			todo: [],
			platformHex: () => undefined,
			detectPlatform: () => null,
			view: () => import('#lib/atmo/view/Bridged.svelte')
		});
		const items = leaves(
			pageSections((record.sections as never[]).slice(-1), {
				cards: createCardRegistry(bridge.types),
				leaf: bridge.leaf,
				fallback: bridge.leaf
			})
		);
		expect(items.map((item) => item.item.cardType)).toEqual(kinds);
		expect(items.map((item) => item.id)).toEqual(saved.map((card) => card.id));
		const context = new Map([
			[PAGE_HOST, { did: owner, blobUrl: () => undefined, loaded: () => undefined }]
		]);
		for (const layout of ['Masonry', 'Justified', 'Filmstrip', 'Slideshow', 'Grid', 'Carousel']) {
			const html = render(MediaView, {
				props: {
					id: target,
					kind: layout === 'Carousel' ? 'carousel' : 'gallery',
					options: { layout },
					items,
					isMobile: false
				},
				context
			}).body;
			expect(html.match(/data-media-id=/g)).toHaveLength(kinds.length);
			expect(html).not.toContain('<iframe');
			expect(html).toContain('Apple Music');
		}
	}
);

it('keeps pasted artwork as plain links in a restricted Music destination', () => {
	const { ed } = fixture();
	ed.addSection('links', 'now');
	ed.beginAdd('local', ed.section);
	expect(
		ed.addFromUrls(['https://example.org/a.jpg', 'https://example.org/b.jpg'], true)
	).toHaveProperty('id');
	expect(ed.section?.children?.map((node) => ed.typeOf(node)?.cardType)).toEqual(['link', 'link']);
	expect(ed.doc.tasks).toEqual([]);
});

it('pins an explicit Auto player but leaves ordinary pasted collections inheriting Album', async () => {
	const { ed, open } = fixture();
	const href = 'https://plyr.fm/album/alb_aaaaaaaaaaaaaaaaaaaaaaaa.3example';
	ed.setDefaultLook('page', 'plyr-fm-collection', 'album');
	ed.addFromUrl(href);
	const inherited = ed.selected!;
	const found = ed.detect(href)!;
	ed.addElement(found.element, { ...found.settings, look: 'auto' });
	const player = ed.selected!;
	const check = (editor: EditorState) => {
		const look = (id: string) =>
			leafOf(
				editor.find(id)!.node,
				editor.doc,
				undefined,
				undefined,
				false,
				editor.page.value.theme
			)?.item.cardData.look ?? 'auto';
		expect(explicitLook(editor.find(inherited)!.node.style)).toBeUndefined();
		expect(look(inherited)).toBe('album');
		expect(explicitLook(editor.find(player)!.node.style)).toBe('auto');
		expect(look(player)).toBe('auto');
	};
	check(ed);
	ed.undo();
	expect(ed.find(player)).toBeUndefined();
	ed.redo();
	await ed.core.drafts.flush();
	const next = open();
	await next.restoreDrafts();
	check(next);
});

it.each(['pick', 'drop', 'standalone'])(
	'keeps an explicit Album %s in the insertion undo step and guest draft',
	async (mode) => {
		const { ed, open } = fixture();
		const href = 'https://plyr.fm/embed/album/alb_aaaaaaaaaaaaaaaaaaaaaaaa.3lcqwrgw7yy22';
		const before = ed.page.value;
		if (mode === 'standalone') ed.slot = cardSlot(ed.open);
		if (mode === 'drop') {
			ed.beginAdd('local', ed.section);
			ed.insertion = {
				...ed.insertion!,
				drop: { page: ed.open, section: ed.section!.id, point: { x: 1, y: 1 } }
			};
		}
		const result = ed.addElement(elementOf('plyr-fm-collection')!, {
			href,
			look: 'album',
			unrelated: 'discard'
		});
		ed.endAdd();
		if ('error' in result) throw new Error(result.error);
		const node = ed.find(result.id)!.node;
		expect(node.style).toMatchObject({ look: 'album' });
		expect(node.content).toEqual({
			$type: 'page.atmo.content#embed',
			provider: 'plyrfm',
			uri: href.replace('/embed/', '/')
		});
		expect(JSON.stringify(node)).not.toContain('discard');
		ed.undo();
		expect(ed.page.value).toEqual(before);
		ed.redo();
		await ed.core.drafts.flush();
		const next = open();
		await next.restoreDrafts();
		expect(next.find(result.id)?.node).toEqual(node);
	}
);

it('only offers Album on native collections and leaves older embed-only links alone', () => {
	const { ed } = fixture();
	const kind = 'plyr-fm-collection';
	const href = 'https://plyr.fm/embed/playlist/ab-12';
	expect(eligibleLooks(kind, href).map(({ id }) => id)).toEqual(['auto', 'artwork', 'vinyl']);
	expect(
		eligibleLooks(kind, 'https://plyr.fm/playlist/pls_aaaaaaaaaaaaaaaaaaaaaaaa.3abc').at(-1)?.id
	).toBe('album');
	expect(ed.addElement(elementOf(kind)!, { href, look: 'album' })).toHaveProperty('id');
	expect(explicitLook(ed.find(ed.selected!)!.node.style)).toBeUndefined();
});

it.each(['track/trk_', 'album/alb_', 'playlist/pls_'])(
	'keeps the canonical plyr.fm %s id and Look when copying and reloading',
	async (prefix) => {
		const { ed, open } = fixture();
		const path = `${prefix}aaaaaaaaaaaaaaaaaaaaaaaa.3lcqwrgw7yy22`;
		expect(ed.addFromUrl(`https://plyr.fm/${path}`)).toHaveProperty('id');
		const original = ed.find(ed.selected!)!.node;
		expect(ed.typeOf(original)?.cardType).toBe(
			prefix.startsWith('track') ? 'plyr-fm' : 'plyr-fm-collection'
		);
		expect(explicitLook(original.style)).toBeUndefined();
		ed.setLook(original, 'vinyl');
		const copy = duplicateCard(ed, cardOf(ed)!)!;
		await ed.core.drafts.flush();
		const next = open();
		await next.restoreDrafts();
		const node = next.find(copy)!.node;
		expect(node.style).toMatchObject({ look: 'vinyl' });
		expect(next.settingsOf(node).href).toBe(`https://plyr.fm/embed/${path}`);
	}
);

it('places standalone batches in a new list and rolls back its wrapper with the links', () => {
	const { ed } = fixture();
	const before = ed.page.value;
	ed.slot = cardSlot(ed.open);
	expect(ed.addFromUrls(['https://example.org/one', 'at://unsupported'])).toBeNull();
	expect(ed.page.value).toEqual(before);
	expect(ed.addFromUrls(['https://example.org/one', 'https://example.org/two'])).toHaveProperty(
		'id'
	);
	expect(ed.content.map((s) => s.preset)).toEqual(['grid', 'links']);
	expect(ed.section?.children).toHaveLength(2);
	ed.undo();
	expect(ed.page.value).toEqual(before);
});

it('rolls back a batch if a later link cannot be added', () => {
	const { ed } = fixture();
	ed.addFromUrl('https://example.org/original');
	const before = ed.page.value;
	const selected = ed.selected;
	expect(ed.addFromUrls(['https://example.org/one', 'at://unsupported'])).toBeNull();
	expect(ed.page.value).toEqual(before);
	expect(ed.selected).toBe(selected);
	ed.undo();
	expect(ed.find(selected!)).toBeUndefined();
});

it.each(['undo', 'cancel'])('keeps a removed card after %s and a draft reload', async (action) => {
	const { ed, open } = fixture();
	ed.addFromUrl('https://example.org/studio');
	const id = ed.selected!;
	await ed.core.drafts.flush();
	if (action === 'undo') {
		ed.remove(id);
		expect(ed.find(id)).toBeUndefined();
		ed.undo();
	} else {
		const tx = ed.core.transaction();
		tx.run('removeNode', { page: ed.open, node: id });
		expect(ed.find(id)).toBeUndefined();
		await ed.core.drafts.flush();
		tx.cancel();
	}
	expect(ed.find(id)).toBeDefined();
	await ed.core.drafts.flush();
	const next = open();
	expect((await next.restoreDrafts()).stale).toEqual([]);
	expect(next.find(id)?.node).toEqual(ed.find(id)!.node);
});

it('keeps grid neighbors and both arrangements intact and rejects incompatible targets', () => {
	const { ed } = fixture();
	ed.addFromUrl('https://example.org/studio');
	const card = cardOf(ed)!;
	const original = card.node.placement;
	const id = duplicateCard(ed, card)!;
	for (const arrangement of ['default', 'wide'] as const) {
		const a = cellOf(card.node, arrangement);
		const b = cellOf(ed.find(id)!.node, arrangement);
		expect(b.x >= a.x + a.width || b.y >= a.y + a.height).toBe(true);
		expect(b.width + b.x).toBeLessThanOrEqual(8);
	}
	expect(ed.find(card.node.id)!.node.placement).toEqual(original);
	ed.undo();
	expect(ed.find(id)).toBeUndefined();
	ed.redo();
	expect(ed.find(id)).toBeDefined();
	ed.setSeveral(true);
	const section = ed.addSection('links', 'gallery');
	const current = cardOf(ed, id)!;
	expect(destinations(ed, current).some((o) => o.section === section)).toBe(true);
	ed.setBlock(ed.section!, { layout: 'Masonry' });
	expect(destinations(ed, current).some((o) => o.section === section)).toBe(true);
	expect(transfer(ed, current, { page: ed.open, section }, 'move')).toBe(id);
	expect(ed.find(id)!.parent!.id).toBe(section);
});

it('moves a pending gallery photo across layouts and pages with colliding IDs, draft restore and real Kit save', async ({
	onTestFinished
}) => {
	const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
		const blob = resolveObjectURL(String(input));
		if (!blob) throw Error('Local images only');
		return new Response(await blob.arrayBuffer(), { headers: { 'Content-Type': blob.type } });
	});
	const { ed, repo, open } = fixture();
	const home = ed.open;
	const gallery = ed.addSection('links', 'gallery');
	const image = new File(
		[
			Buffer.from(
				'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
				'base64'
			)
		],
		'pixel.png',
		{ type: 'image/png' }
	);
	ed.addImageFile(image);
	const id = ed.selected!;
	const frame = { x: 100, y: 300, zoom: 175, ratio: 'original' as const };
	ed.setImageFrame(ed.find(id)!.node, frame);
	ed.setLabel(ed.find(id)!.node, 'First light');
	const urls = new Set<string>();
	onTestFinished(() => {
		fetch.mockRestore();
		for (const url of urls) URL.revokeObjectURL(url);
	});
	for (const t of ed.doc.tasks) if (t.kind === 'uploadImage') urls.add(t.url);
	const current = ed.find(id)!.node;
	expect(ed.editCard(current, { ...ed.settingsOf(current), alt: 'An orange sun' })).toBeUndefined();
	const original = cardOf(ed, id)!;
	expect(original.source).toBe(gallery);
	const next = ed.addPage('Archive')!;
	const list = ed.addSection('links');
	const target = { page: next, section: list };
	expect(transfer(ed, original, target, 'copy')).toBe(id);
	expect(ed.pageTasks).toMatchObject([{ node: id, page: ed.page.key ?? next }]);
	ed.openPage(home);
	const moved = transfer(ed, cardOf(ed, id)!, target, 'move')!;
	expect(moved).not.toBe(id);
	expect(ed.find(id)).toBeUndefined();
	expect(ed.pageTasks).toHaveLength(0);
	ed.undo();
	expect(ed.pageTasks).toHaveLength(1);
	expect(
		contentOf(ed.pages.find((p) => p.rkey === next)).find((s) => s.id === list)!.children
	).toHaveLength(1);
	ed.redo();
	ed.openPage(next);
	expect(ed.pageTasks.map((t) => t.node).sort()).toEqual([id, moved].sort());
	const linked = ed.find(id)!.node;
	expect(
		ed.editCard(linked, { ...ed.settingsOf(linked), href: 'https://example.org/light' })
	).toBeUndefined();
	const grid = ed.addSection('grid');
	expect(transfer(ed, cardOf(ed, moved)!, { page: next, section: grid }, 'move')).toBe(moved);
	expect(ed.find(moved)!.node).toMatchObject({
		label: 'First light',
		style: { imageFrame: frame },
		placement: { $type: 'page.atmo.placement#gridCell' }
	});
	await ed.core.drafts.flush();
	const restored = open();
	expect((await restored.restoreDrafts()).stale).toEqual([]);
	restored.openPage(next);
	expect(restored.pageTasks).toHaveLength(2);
	for (const t of restored.pageTasks) if (t.kind === 'uploadImage') urls.add(t.url);
	await restored.core.refreshWritable();
	expect((await restored.core.save()).error).toBeFalsy();
	const record = repo.records.get(`page.atmo.page/${next}`)!.value;
	expect(validateRecord(record)).toEqual([]);
	expect(JSON.stringify(record)).not.toContain('blob:');
	expect(JSON.stringify(record)).toContain('First light');
	expect(JSON.stringify(record)).toContain('An orange sun');
	expect(JSON.stringify(record)).toContain('https://example.org/light');
	expect(restored.find(moved)!.node.content?.$type).toBe('page.atmo.content#image');
	// Uploads replace local URLs with blobs. Reopening must not offer that saved draft again.
	const published = open(restored.doc);
	expect(await published.restoreDrafts()).toEqual({ applied: [], stale: [] });
	const back = transfer(restored, cardOf(restored, id)!, { page: home, section: gallery }, 'copy');
	expect(back).toBeDefined();
	restored.openPage(home);
	expect(restored.settingsOf(restored.find(back!)!.node)).toMatchObject({
		href: 'https://example.org/light',
		alt: 'An orange sun'
	});
});
