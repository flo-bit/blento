import { readFileSync } from 'node:fs';
import { FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { EditorState } from '#lib/page-editor/editor.svelte.ts';
import { openEditor } from '#lib/page-editor/document.ts';
import { afterEach, expect, it, vi } from 'vitest';
import { layoutDocument } from '#lib/home/iterations/edit-draft.ts';
import { designs, suggested } from '#lib/page-editor/design/catalog.ts';
import { storedTheme } from '#lib/home/iterations/preview-theme.ts';
import { layoutDefault } from '#lib/home/iterations/preview-choice.ts';
import { block, grid, place, words, written } from '#lib/home/iterations/preview-content.ts';
import { repairGrid } from '#lib/atmo/repair.ts';
import { starterView } from '#lib/home/iterations/starter.ts';
import { gridPictures, viewStory } from '#lib/components/qr/story.ts';
import { reviewPage } from '#lib/page-editor/preview-images.ts';
import { fitGrid } from '#lib/page/miniature.ts';
import { osaka, snapshotField } from '#lib/page/cards/atlas/snapshot.ts';
import { fitMedia } from '#lib/page/miniature-media.ts';
import { miniParts } from '#lib/page/cards/miniature-parts.ts';
import { miniatureArt } from '#lib/page/cards/miniature-art.ts';
import { cardImages, layoutNode } from './layouts.ts';
import { localAssets } from './local-assets.ts';
import { readShare } from './read.ts';
import { renderPreviews } from './preview.ts';
import { aspect, drawShareCard, withoutImages } from './render.ts';
import { shareCard, shareVersion } from './share.ts';
import { shareTheme } from './theme.ts';
import { cardKey, serveShareCard } from './serve.server.ts';
import starters from './starter-images.json';

const origin = 'https://atmo.page';
const did = 'did:example:owner';
const source = vi.hoisted(() => vi.fn());
const appAssets = vi.hoisted(() => vi.fn());
vi.mock('#lib/atmo/view.server.ts', () => ({ loadShareSource: source }));
vi.mock('./assets.server.ts', () => ({ appAssets }));
vi.mock('./budget.server.ts', () => ({
	claim: async () => async () => {},
	clientKind: () => 'social'
}));
afterEach(() => vi.unstubAllGlobals());

const cid = (path: string) =>
	Object.keys(starters).find((key) => starters[key as keyof typeof starters].endsWith(path))!;
const blob = (key: string) => ({
	$type: 'blob' as const,
	ref: { $link: key },
	size: 123,
	mimeType: 'image/webp'
});
function starter(layout: 'grid' | 'gallery' | 'music' = 'grid') {
	const doc = layoutDocument(layout, layoutDefault(layout), origin);
	const site = doc.site.value;
	site.icon = { image: blob(cid('mina.webp')) };
	const page = doc.pages[0].value;
	const section = page.sections![layout === 'music' ? 0 : 1];
	const nodes = section.children!;
	for (const node of nodes) {
		const task = doc.tasks.find((t) => t.kind === 'uploadImage' && t.node === node.id);
		if (task?.kind !== 'uploadImage') continue;
		const image = blob(cid(new URL(task.url).pathname));
		if (task.field === snapshotField) {
			const { mapSnapshot } = node.style as { mapSnapshot: object };
			Object.assign(mapSnapshot, { media: { image } });
		} else node.content = { $type: 'page.atmo.content#image', image };
	}
	doc.tasks = [];
	return { doc, site, page, section, nodes };
}
const assets = () =>
	localAssets((key) => readFileSync(`static${starters[key as keyof typeof starters]}`));

it('takes the two actual Osaka arrangements from a single section, before and after publication', async () => {
	const { doc, site, page } = starter();
	const card = shareCard({ site, page });
	expect(card.layout).toBe('bento');
	const wide = card.content.grid!;
	const phone = readShare({ site, page }, true).grid!;
	const cells = ({ cells }: typeof wide) =>
		cells.map(({ x, y, w, h, card }) => [card.kind, x, y, w, h]);
	expect(cells(wide)).toEqual([
		['photo', 0, 0, 4, 4],
		['map', 4, 0, 4, 3],
		['button', 4, 3, 4, 1],
		['drawing', 0, 4, 2, 2],
		['clock', 2, 4, 2, 2],
		['photo', 4, 4, 4, 2]
	]);
	expect(cells(phone)).toEqual([
		['photo', 0, 0, 8, 5],
		['button', 0, 5, 8, 2],
		['map', 0, 7, 5, 6],
		['drawing', 5, 7, 3, 3],
		['clock', 5, 10, 3, 3],
		['photo', 0, 13, 8, 4]
	]);
	expect(wide.cells[0].card).toMatchObject({
		label: 'Shinsekai',
		frame: { zoom: 108, x: 565, y: 630 }
	});
	expect(wide.cells[2].card).toMatchObject({
		text: 'Ride to Osaka Castle',
		surface: 'accent',
		filled: true
	});
	expect(wide.cells[4].card).toMatchObject({ face: 'stacked', zone: 'Tokyo' });
	const { view } = starterView(doc, { media: (url) => url });
	for (const child of view.sections)
		if (child.type === 'grid')
			for (const leaf of child.children)
				if (leaf.body.kind === 'image')
					leaf.body.src = `https://pds.invalid/xrpc/com.atproto.sync.getBlob?did=${did}&cid=${leaf.body.src}`;
	const owner = viewStory(view, site.icon?.image);
	expect(owner.grid).toEqual(phone);
	expect(owner.avatar).toBe(cid('mina.webp'));
	expect(JSON.stringify(wide)).not.toMatch(
		/https?:|blob:|latitude|34\.6525|135\.5063|svg|directions/
	);
	const { card: button } = wide.cells[2];
	expect(miniParts(button, 360, 80, card.theme)).toContainEqual(
		expect.objectContaining({ text: 'Ride to Osaka Castle' })
	);
	expect(wide.cells[1].card).toMatchObject({ image: { cid: osaka.cid } });
	expect(phone.cells[2].card).toMatchObject({ image: { cid: osaka.cid } });
	expect(cardImages(card)).toHaveLength(4);
	expect(shareCard({ site, page }, 'gallery').layout).toBe('gallery');
	expect(shareCard({ site, page, document: { title: 'Post' } }).layout).toBe('editorial');
	expect(shareCard({ site: { ...site, theme: { shareCard: 'profile' } }, page }).layout).toBe(
		'profile'
	);
});

it('uses independent card, button and label shapes, panel colors, outline and paper marks', () => {
	const { site, page } = starter();
	const grid = readShare({ site, page }).grid!;
	const button = grid.cells[2].card;
	const design = (name: string) => storedTheme(suggested(designs.find((d) => d.name === name)!));
	const blueprint = design('Blueprint');
	const theme = shareTheme(blueprint);
	expect(theme.grid).toMatchObject({ radius: 0, rule: 'double' });
	expect(theme.finish).toMatchObject({
		buttonRadius: 0,
		labelRadius: 0,
		stroke: theme.ink,
		marks: 'ticks'
	});
	expect(theme.panel).not.toBe(theme.paper);
	const parts = miniParts(button, 360, 80, theme);
	expect(parts[0]).toMatchObject({ fill: theme.accent });
	expect(parts.filter((p) => p.kind === 'rect' && p.w === 1).length).toBeGreaterThan(30);
	expect(parts).toContainEqual(expect.objectContaining({ art: 'arrow' }));
	expect(parts).toContainEqual(expect.objectContaining({ fill: theme.ink, radius: 0 }));
	expect(parts.at(-1)).toMatchObject({ color: theme.paper, body: false });
	const override = shareTheme(blueprint, { cardRadius: 'lg' });
	expect(override.grid.radius).toBeGreaterThan(0);
	expect(override.finish.buttonRadius).toBe(0);
	expect(shareTheme(blueprint, { buttonRadius: 'full' }).finish.buttonRadius).toBeGreaterThan(0);
	expect(shareTheme(blueprint, { surface: 'flat' }).border).toBe(0);
	const minimal = design('Minimal');
	expect(shareTheme(minimal)).toMatchObject({
		border: 1,
		panel: '#ffffff',
		finish: { opacity: 0.14, marks: undefined }
	});
	expect(shareTheme(minimal, { scheme: 'dark', surface: 'flat' })).toMatchObject({
		border: 0,
		panel: '#1d1d20'
	});
	const soft = shareTheme(design('Candy'));
	expect(soft.finish).toMatchObject({ stroke: soft.secondary, marks: undefined });
	expect(soft.finish.labelRadius).toBeGreaterThan(0);
	expect(miniParts(button, 360, 80, soft)[1]).toMatchObject({
		fill: soft.ink,
		radius: expect.any(Number)
	});
	const inner = miniParts(button, 360, 80, soft)[1];
	expect(inner.kind === 'rect' && inner.radius).toBeGreaterThan(0);
	expect(shareTheme(design('Candy'), { surface: 'bordered' }).shadow).toBeUndefined();
	expect(shareTheme(site.theme).finish.marks).toBe('leader');
});

function mixed() {
	const { doc, site, page } = starter();
	const social = (id: string, uri: string) => ({
		id,
		kind: 'leaf',
		content: { $type: 'page.atmo.content#link', uri },
		presentation: { $type: 'page.atmo.presentation#icon' }
	});
	page.sections![1] = grid('mixed', [
		place(social('github', 'https://github.com/mina'), [0, 0, 4, 3], [0, 0, 2, 2]),
		place(social('sky', 'https://bsky.app/profile/mina.example'), [4, 0, 4, 3], [2, 0, 2, 2]),
		place(
			{
				id: 'blog',
				kind: 'leaf',
				content: {
					$type: 'page.atmo.content#link',
					uri: 'https://www.example.com/posts?private=1',
					title: 'My blog about cameras',
					image: { image: blob(cid('harbor.webp')) }
				}
			},
			[0, 3, 8, 4],
			[4, 0, 4, 2]
		),
		place(
			words('intro', 'I take photos of night trains and write about them.'),
			[0, 7, 8, 3],
			[0, 2, 8, 2]
		),
		place(
			{
				id: 'video',
				kind: 'leaf',
				content: {
					$type: 'page.atmo.content#embed',
					provider: 'youtube',
					uri: 'https://www.youtube.com/watch?v=WhWc3b3KhnY'
				}
			},
			[0, 10, 4, 3],
			[0, 4, 4, 2]
		),
		place(
			{
				id: 'post',
				kind: 'leaf',
				content: {
					$type: 'page.atmo.content#recordRef',
					uri: 'at://did:example:owner/app.bsky.feed.post/abc'
				}
			},
			[4, 10, 4, 3],
			[4, 4, 4, 2]
		)
	]);
	return { doc, site, page };
}

it('keeps brand marks and the attached owner photo, without a remote poster or split host', async () => {
	const { doc, site, page } = mixed();
	const card = shareCard({ site, page });
	const phone = readShare({ site, page }, true).grid;
	expect(viewStory(starterView(doc, { media: (url) => url }).view).grid).toEqual(phone);
	expect(phone?.cells.map((c) => c.card)).toMatchObject([
		{ kind: 'social', platform: 'github' },
		{ kind: 'social', platform: 'bluesky', hex: '1185FE' },
		{
			kind: 'link',
			title: 'My blog about cameras',
			host: 'example.com',
			image: { cid: cid('harbor.webp') }
		},
		{ kind: 'text' },
		{ kind: 'player', provider: 'YouTube', face: 'video', title: '' },
		{ kind: 'fallback', text: 'Bluesky' }
	]);
	const tree = JSON.stringify(layoutNode(card));
	expect(tree).toContain('icon:github:ffffff');
	expect(tree).toContain('icon:bluesky:ffffff');
	expect(tree).toContain('mini:play');
	expect(tree).toContain('#ff0033');
	expect(JSON.stringify(phone)).not.toMatch(/https?:|private=1|ytimg|WhWc3b3KhnY/);
	expect(cardImages(card)).toContainEqual({ cid: cid('harbor.webp') });
	expect((await drawShareCard(card, assets())).complete).toBe(true);
});

it('uses the old template, even when Auto itself chooses Bento, for mostly unsupported grids', () => {
	const { doc, site, page } = mixed();
	const children = page.sections![1].children!;
	const post = children[5];
	page.sections![1] = grid('thin', [
		...Array.from({ length: 4 }, (_, x) =>
			place({ ...children[x % 3], id: `link-${x}` }, [x * 2, 0, 2, 2], [x * 2, 0, 2, 2])
		),
		...Array.from({ length: 6 }, (_, i) =>
			place(
				{ ...post, id: `post-${i}` },
				[(i % 2) * 4, 2 + Math.floor(i / 2) * 3, 4, 3],
				[(i % 2) * 4, 2 + Math.floor(i / 2) * 2, 4, 2]
			)
		)
	]);
	const card = shareCard({ site, page });
	expect(card.layout).toBe('bento');
	expect(card.content.grid).toBeUndefined();
	expect(JSON.stringify(layoutNode(card))).toContain('icon:github');
	expect(cardImages(card)).toContainEqual({ cid: cid('harbor.webp') });
	expect(shareCard({ site, page }, 'bento')).toEqual(card);
	expect(shareCard({ site, page }, 'links').layout).toBe('links');
	expect(readShare({ site, page }, true).grid).toBeUndefined();
	expect(viewStory(starterView(doc, { media: (url) => url }).view).grid).toBeUndefined();
	page.sections![1] = grid('sparse', [
		place(words('note', 'Just one note'), [0, 0, 4, 2], [0, 0, 2, 1])
	]);
	expect(shareCard({ site, page }).layout).toBe('profile');
	expect(viewStory(starterView(doc, { media: (url) => url }).view).grid).toBeUndefined();
});

it('repairs both legacy arrangements on a copy, matching the published view and its OG key', async () => {
	const { doc, site, page, nodes } = starter();
	page.sections![1] = grid('overlap', [
		place({ ...nodes.find((n) => n.id === 'preview-fuji')!, id: 'c' }, [0, 7, 8, 4], [4, 2, 4, 3]),
		place({ ...nodes.find((n) => n.id === 'preview-city')!, id: 'a' }, [0, 0, 8, 5], [0, 0, 4, 6]),
		place({ ...nodes.find((n) => n.id === 'preview-map')!, id: 'b' }, [0, 7, 8, 4], [4, 2, 4, 3])
	]);
	const original = structuredClone(page);
	const source = { site, page, repair: repairGrid };
	const card = shareCard(source);
	const phone = readShare(source, true).grid;
	expect(page).toEqual(original);
	expect(card.content.grid?.cells.map(({ x, y }) => [x, y])).toEqual([
		[0, 0],
		[4, 0],
		[4, 3]
	]);
	expect(phone?.cells.map(({ y }) => y)).toEqual([0, 5, 9]);
	expect(shareCard({ site, page }).content.grid).not.toEqual(card.content.grid);
	repairGrid(page.sections![1].children!);
	expect(await shareVersion(shareCard({ site, page }))).toBe(await shareVersion(card));
	expect(viewStory(starterView(doc, { media: (url) => url }).view).grid).toEqual(phone);
});

it('uses the opening photo section in both projections, with natural ratios, ordered crops and a fixed media budget', async () => {
	const { doc, site, page, section, nodes } = starter('gallery');
	const owner = () => viewStory(starterView(doc, { media: (url) => url }).view, site.icon?.image);
	const get = () => shareCard({ site, page });
	const card = get();
	const media = card.content.media!;
	expect(card.layout).toBe('gallery');
	expect(media).toMatchObject({
		kind: 'gallery',
		layout: 'Justified',
		gap: 8,
		columns: 2,
		rounded: false
	});
	expect(owner().media).toEqual(readShare({ site, page }, true).media);
	expect(cardImages(card)).toEqual([card.content.avatar, ...card.content.photos.slice(0, 5)]);
	const natural = (key: string) =>
		aspect(readFileSync(`static${starters[key as keyof typeof starters]}`));
	const [wave, lily, stairs, coast] = fitMedia(media, 1000, 1000, 10, natural).cells;
	expect(wave.w / lily.w).toBeCloseTo(2.26, 1);
	expect(wave.h).toBeCloseTo(lily.h);
	expect(stairs.y).toBeCloseTo(coast.y);
	expect(stairs.w).toBeLessThan(coast.w);
	expect(aspect((await drawShareCard(card, assets())).bytes)).toBeCloseTo(1200 / 630);
	const version = await shareVersion(card);
	const options = (block: Record<string, unknown>) => Object.assign(section.style!, { block });
	options({ layout: 'Grid', columns: 3, frameHeight: 125, gapPx: 20, captions: false });
	nodes.reverse();
	Object.assign(nodes[0].style!, { imageFrame: { ratio: 'landscape', zoom: 160, x: 123, y: 778 } });
	nodes[0].label = 'Caption hidden';
	const changed = get();
	expect(await shareVersion(changed)).not.toBe(version);
	expect(changed.content.media).toMatchObject({ columns: 3, gap: 20, ratio: 0.8 });
	expect(changed.content.media?.cards[0]).toMatchObject({
		image: { cid: cid('sunset.webp') },
		frame: { zoom: 160, x: 123, y: 778 }
	});
	expect(JSON.stringify(changed)).not.toContain('Caption hidden');
	expect(owner().media).toMatchObject({ columns: 2, phone: true });
	for (const layout of ['cover', 'profile', 'bento', 'editorial'] as const)
		expect(shareCard({ site, page }, layout).layout).toBe(layout);
	for (const layout of ['Masonry', 'Filmstrip', 'Slideshow']) {
		options({ layout });
		const media = get().content.media!;
		expect(media.layout).toBe(layout);
		expect(
			fitMedia(media, 1000, 680, 8, natural).cells.every((cell) => cell.w > 0 && cell.h > 0)
		).toBe(true);
	}
	section.preset = 'carousel';
	options({ size: 'Large' });
	const rail = get().content.media!;
	expect(rail.kind).toBe('carousel');
	const slides = fitMedia(rail, 1100, 500, 0, natural).cells;
	expect(slides.map((c) => c.x)).toEqual([0, 442, 884]);
	expect(slides[0].h).toBe(slides[0].w);
	const phone = fitMedia(owner().media!, 968, 1240, 14, natural).cells;
	expect(phone[0].w).toBeGreaterThan(phone[1].w);
	expect(phone[1].y).toBeGreaterThan(phone[0].y);
});

it('never promotes sparse, hidden, generated or unsupported content or fetches a new batch after failures', async () => {
	const { doc, site, page, section, nodes } = starter('gallery');
	const read = () => readShare({ site, page }, true).media;
	const profile = page.sections![0];
	const unknown = block('unsupported', 'split', [words('note', 'Intro')]);
	page.sections = [profile, unknown, section];
	expect(read()).toBeUndefined();
	page.sections = [profile, { ...section, children: [] }, section];
	expect(read()).toBeDefined();
	page.sections = [profile, { ...section, generatedChildren: {} }, section] as typeof page.sections;
	expect(read()).toBeUndefined();
	page.sections = [profile, section];
	Object.assign(nodes[1].style!, { section: { hidden: true } });
	expect(JSON.stringify(read())).not.toContain(cid('portrait.webp'));
	expect(viewStory(starterView(doc, { media: (url) => url }).view).media).toEqual(read());
	const image = vi.fn(() => undefined);
	const card = shareCard({ site, page });
	const failed = await drawShareCard(card, localAssets(image));
	expect(failed.complete).toBe(false);
	expect(image.mock.calls.length).toBeLessThanOrEqual(6);
	expect(withoutImages(card, new Set(card.content.photos.map((p) => 'blob:' + p.cid))).layout).toBe(
		'profile'
	);
	section.children = nodes.slice(0, 2);
	expect(read()).toBeUndefined();
	section.children = [unknown, ...nodes];
	expect(read()).toBeUndefined();
});

it('does not jump over a labeled empty or hidden-only opening to a later Grid', () => {
	const { doc, site, page, section, nodes } = starter();
	const owner = () => viewStory(starterView(doc, { media: (url) => url }).view);
	const hidden = {
		...nodes[0],
		style: { ...nodes[0].style, section: { hidden: true } },
		label: 'PRIVATE'
	};
	for (const first of [
		block('empty', 'gallery', []),
		block('empty', 'carousel', []),
		grid('empty', [])
	]) {
		page.sections = [first, section];
		first.label = 'Opening';
		for (const children of [[], [hidden]]) {
			first.children = children;
			const published = owner();
			const records = readShare({ site, page }, true);
			for (const story of [records, published]) {
				expect(story.grid).toBeUndefined();
				expect(story.media).toBeUndefined();
				expect(JSON.stringify(story)).not.toContain('PRIVATE');
			}
		}
		const legacy = readShare({ site, page, repair: repairGrid }, true);
		delete first.label;
		expect(owner().grid).toBeDefined();
		expect(legacy.grid).toEqual(owner().grid);
		expect(readShare({ site, page }, true).grid).toEqual(owner().grid);
		for (const placement of [hidden.placement, undefined]) {
			first.children = [{ id: 'empty', kind: 'leaf', placement }];
			expect(owner().grid).toBeDefined();
			expect(readShare({ site, page }, true).grid).toEqual(owner().grid);
		}
	}
});

it('filters unrenderable leaves before taking the opening five, but not a visible fallback', () => {
	const { doc, site, page, section, nodes } = starter('gallery');
	const owner = () => viewStory(starterView(doc, { media: (url) => url }).view);
	const expected = owner().media;
	expect(expected?.cards).toHaveLength(5);
	const unknown = {
		...nodes[0],
		id: 'unknown',
		content: { $type: 'unknown' },
		fallback: undefined
	};
	section.children = [unknown, ...nodes] as typeof nodes;
	expect(readShare({ site, page }, true).media).toEqual(expected);
	expect(owner().media).toEqual(expected);
	Object.assign(unknown, { fallback: { title: 'Visible text' } });
	expect(readShare({ site, page }, true).media).toBeUndefined();
	expect(owner().media).toBeUndefined();
});

it('uses the card theme, not a combination of finish options, for Carousel mounts', () => {
	const { site, page, section } = starter('gallery');
	section.preset = 'carousel';
	const photo = readShare({ site, page }).media!.cards[0];
	const tape = (theme: ReturnType<typeof shareTheme>) =>
		miniParts(photo, 300, 300, theme).some(
			(part) => part.kind === 'rect' && part.fill === theme.secondary && part.opacity === 0.65
		);
	const custom = {
		surface: 'elevated',
		designFinish: { weight: 700, texture: 'grain', shadow: 'lift' }
	};
	expect(tape(shareTheme(custom))).toBe(false);
	const scrapbook = { ...custom, designName: 'Scrapbook' };
	expect(tape(shareTheme({}, scrapbook))).toBe(true);
	expect(tape(shareTheme(scrapbook, { surface: 'flat' }))).toBe(false);
	expect(tape(shareTheme(scrapbook, { designFinish: { weight: 700, shadow: 'block' } }))).toBe(
		false
	);
});

it('keeps the release and its edition, never its URL, and does not print the grid masthead twice', () => {
	const { doc, site, page, nodes } = starter('music');
	const grid = readShare({ site, page }, true).grid!;
	expect(grid.cells).toHaveLength(1);
	expect(grid.cells[0].card).toMatchObject({
		kind: 'player',
		face: 'album',
		title: 'demos',
		artist: 'David Hawk',
		provider: 'plyr.fm'
	});
	expect(viewStory(starterView(doc, { media: (url) => url }).view).grid).toEqual(grid);
	expect(JSON.stringify(grid)).not.toContain('alb_');
	Object.assign(nodes[2].content!, { uri: 'https://plyr.fm/album/alb_another' });
	// A provider cue alone is not enough to replace the entire preview.
	expect(shareCard({ site, page }).content.grid).toBeUndefined();
});

it('prefers published player metadata and keeps colons in real titles, not URI payloads', () => {
	const { doc, site, page, nodes } = starter('music');
	const record = nodes[2];
	const release = () => {
		const grid = readShare({ site, page }, true).grid;
		expect(viewStory(starterView(doc, { media: (url) => url }).view).grid).toEqual(grid);
		return grid?.cells[0].card;
	};
	Object.assign(record, { fallback: { title: 'What: a song' } });
	expect(release()).toMatchObject({ title: 'What: a song', edition: 'Album' });
	expect(release()).not.toHaveProperty('artist');
	delete record.fallback;
	Object.assign(record.content!, { uri: 'https://plyr.fm/album/alb_another' });
	for (const title of ['What: a song', 'Chat: live', 'Data: remix', 'Beat: live']) {
		Object.assign(record.content!, { title });
		expect(release()).toMatchObject({ title });
	}
	for (const title of [
		'Go https://example.com',
		'blob:local',
		'data:audio/mp3;base64,abc',
		'at://did:example:owner/song/1',
		'ftp://example.com'
	]) {
		Object.assign(record.content!, { title });
		expect(release()).toBeUndefined();
	}
});

it('only uses attached owner artwork and real captions on players', async () => {
	const { doc, site, page } = starter();
	const art = blob(cid('harbor.webp'));
	const clip = {
		id: 'clip',
		kind: 'leaf',
		content: {
			$type: 'page.atmo.card#video',
			video: { ...blob(cid('fuji.webp')), mimeType: 'video/mp4' }
		},
		fallback: { title: 'Night ride', image: { image: art } }
	};
	const youtube = written('yt', 'youtubeVideo', { youtubeId: 'WhWc3b3KhnY', title: 'Spring' });
	const song = written('song', 'plyr-fm', {
		href: 'https://plyr.fm/embed/track/1',
		title: 'Transit'
	});
	const playlist = written(
		'record',
		'plyr-fm-collection',
		{ href: 'https://plyr.fm/embed/playlist/pls_abc', title: 'Late shifts' },
		{ style: { look: 'album' } }
	);
	page.sections![1] = grid(
		'players',
		[clip, youtube, song, playlist].map((item, i) =>
			place(item, [0, i * 4, 8, 4], [(i % 2) * 4, Math.floor(i / 2) * 3, 4, 3])
		)
	);
	const card = shareCard({ site, page });
	expect(card.content.grid?.cells.map((c) => c.card)).toMatchObject([
		{ provider: 'Video', title: 'Night ride', image: { cid: cid('harbor.webp') } },
		{ provider: 'YouTube', title: 'Spring' },
		{ provider: 'plyr.fm', title: 'Transit' },
		{ provider: 'plyr.fm', title: 'Late shifts', edition: 'Playlist', face: 'album' }
	]);
	expect(viewStory(starterView(doc, { media: (url) => url }).view).grid).toEqual(
		readShare({ site, page }, true).grid
	);
	expect(cardImages(card)).toEqual([card.content.avatar, { cid: cid('harbor.webp') }]);
	expect(JSON.stringify(card.content.grid)).not.toMatch(/https?:|\.mp4|WhWc3b3KhnY|pls_abc/);
	expect((await drawShareCard(card, assets())).complete).toBe(true);
});

it('keeps unsaved grid changes out of a confirmed owner snapshot', () => {
	const { doc } = starter();
	doc.site.cid = cid('mina.webp');
	doc.pages[0].cid = cid('city.webp');
	const ed = new EditorState(openEditor(new FakeRepo(doc.did).host(), doc), async () => doc);
	const before = structuredClone(ed.publishedDetails?.story?.grid);
	expect(before?.cells[1].card).toMatchObject({ kind: 'button', text: 'Ride to Osaka Castle' });
	const button = ed.find('preview-ride')!.node;
	expect(ed.editCard(button, { ...ed.settingsOf(button), text: 'PRIVATE CHANGE' })).toBeUndefined();
	expect(JSON.stringify(ed.doc)).toContain('PRIVATE CHANGE');
	expect(ed.publishedDetails?.story?.grid).toEqual(before);
});

it.each(['grid', 'gallery', 'carousel', 'music'] as const)(
	'renders the same Takumi JPEG for %s review and the cacheable public endpoint',
	async (layout) => {
		const { site, page, section } = starter(layout === 'carousel' ? 'gallery' : layout);
		if (layout === 'carousel') section.preset = 'carousel';
		const owner = { site, page, handle: 'mina.example' };
		const render = assets();
		const preview = await renderPreviews(owner, render, true);
		const card = shareCard(owner);
		const version = await shareVersion(card);
		const key = cardKey(did, version);
		source.mockResolvedValue(owner);
		appAssets.mockResolvedValue(render);
		const bucket = { get: vi.fn(async () => null), put: vi.fn(async () => {}) };
		const response = await serveShareCard({
			did,
			path: '/',
			request: new Request(`${origin}/${did}/og.jpg?v=${version}`),
			platform: { env: { OG_IMAGES: bucket, DB: {} } } as unknown as App.Platform
		});
		expect(response.headers.get('etag')).toBe(`"${version}"`);
		const bytes = Buffer.from(await response.arrayBuffer());
		expect(bytes.length).toBeLessThan(400000);
		expect(preview.images[0].src).toBe('data:image/jpeg;base64,' + bytes.toString('base64'));
		expect(bucket.put).toHaveBeenCalledWith(key, expect.any(Uint8Array), expect.anything());
	}
);

it('never substitutes other sections, hidden records, or stale snapshots, and retains missing media cells', async () => {
	const { site, page, section, nodes } = starter();
	const hidden = {
		...section,
		style: { section: { hidden: true } },
		children: [{ ...nodes[0], content: { $type: 'page.atmo.content#text', text: 'PRIVATE' } }]
	};
	const map = nodes.find((n) => n.id === 'preview-map')!;
	const snapshot = {
		key: '1:34.6525:135.5063:12:watercolor',
		media: { image: blob(cid('beetle.webp')) }
	};
	Object.assign(map.style!, { mapSnapshot: snapshot });
	const opening = {
		sections: [hidden, page.sections![0], { ...section, children: [] }, section, hidden]
	};
	const card = shareCard({ site, page: opening });
	expect(JSON.stringify(card)).not.toContain('PRIVATE');
	expect(cardImages(card)).toContainEqual({ cid: cid('beetle.webp') });
	expect(JSON.stringify(layoutNode(card))).toContain('© OpenStreetMap (ODbL)');
	expect(JSON.stringify(layoutNode(card))).toContain('© OpenMapTiles');
	const failed = withoutImages(card, new Set(cardImages(card).map((ref) => `blob:${ref.cid}`)));
	expect(failed.content.grid?.cells).toHaveLength(6);
	expect(cardImages(failed)).toEqual([card.content.avatar]);
	expect(JSON.stringify(layoutNode(failed))).toContain('mini:wash');
	const broken = await drawShareCard(
		card,
		localAssets(() => undefined)
	);
	expect(broken.complete).toBe(false);
	snapshot.key += 'outdated';
	expect(cardImages(shareCard({ site, page }))).not.toContainEqual({ cid: cid('beetle.webp') });
	for (const first of [
		{ preset: 'links', children: [nodes[0]] },
		{ ...section, preset: 'canvas' },
		{ ...section, style: { board: { version: 1 } } }
	])
		expect(readShare({ site, page: { sections: [first, section] } }).grid).toBeUndefined();
	expect(
		shareCard({ site, page: { ...page, theme: { header: { layout: 'none' } } } }).content.avatar
	).toBeUndefined();
	expect(
		shareCard({ site, page: { sections: [{ ...section, style: { width: 'narrow' } }] } }).content
			.grid?.rows
	).toBe(17);
});

it('reuses owner snapshots by exact camera, independent of caption, for OG and both Stories', () => {
	const { doc, site, page, nodes } = starter();
	const map = nodes.find((node) => node.id === 'preview-map')!;
	const key = '1:48.86:2.35:11:standard';
	const owner = cid('harbor.webp');
	Object.assign(map.content!, { latitude: '48.86', longitude: '2.35', zoom: 11, name: 'Paris' });
	const check = (expected?: string) => {
		for (const grid of [
			shareCard({ site, page }).content.grid,
			readShare({ site, page }, true).grid,
			viewStory(starterView(doc, { media: (url) => url }).view).grid
		]) {
			const card = grid!.cells.find(({ card }) => card.kind === 'map')!.card;
			expect(card.kind === 'map' && card.image?.cid).toBe(expected);
			const parts = miniParts(card, 350, 220, shareCard({ site, page }).theme);
			expect(parts.some((part) => part.kind === 'art')).toBe(!expected);
		}
	};
	check();
	const hint = { key, media: { image: blob(owner) } };
	Object.assign(map.style!, { mapSnapshot: hint });
	check(); // Still Watercolor.
	Object.assign(map.style!, { look: 'standard' });
	check(owner);
	map.label = 'My neighborhood';
	check(owner);
	Object.assign(map.content!, { zoom: 10 });
	check();
	Object.assign(map.content!, { zoom: 11 });
	hint.media.image = blob(osaka.cid);
	check(); // Even a relabeled hint cannot reuse the bundled pixels for Paris.
});

it('keys actual wide placements and crops, not the clock or mobile-only changes', async () => {
	const { site, page, nodes } = starter();
	const version = () => shareVersion(shareCard({ site, page }));
	const before = await version();
	const node = nodes.find((n) => n.id === 'preview-city')!;
	const position = node.placement as { wide: { x: number }; default: { y: number } };
	position.default.y += 3;
	expect(await version()).toBe(before);
	position.wide.x += 1;
	expect(await version()).not.toBe(before);
	position.wide.x -= 1;
	Object.assign(node.style!, { imageFrame: { x: 10, y: 770, zoom: 145 } });
	expect(await version()).not.toBe(before);
});

it('bounds dense, very tall and sparse grids, including unknown and deliberately hidden children', () => {
	const { site, section, nodes } = starter();
	const photos = Array.from({ length: 400 }, (_, i) => ({
		...nodes[0],
		id: `image-${i}`,
		content: { $type: 'page.atmo.content#image', image: blob(Object.keys(starters)[i % 20]) },
		placement: {
			$type: 'page.atmo.placement#gridCell',
			default: { x: i % 8, y: 500 + Math.floor(i / 8), width: 1, height: 1 }
		}
	}));
	const read = (children: unknown[]) =>
		shareCard({ site, page: { sections: [{ ...section, children }] } });
	// Sixteen different photos would leave a majority of empty cells.
	expect(read(photos).content.grid).toBeUndefined();
	const dense = read(
		photos.reverse().map((node, i) => ({ ...node, content: photos[i % 5].content }))
	);
	expect(dense.content.grid?.cells).toHaveLength(16);
	expect(cardImages(dense)).toHaveLength(5);
	const one = read([
		{ ...photos[0], content: { $type: 'unknown' } },
		{ ...photos[1], style: { section: { hidden: true } }, label: 'PRIVATE' }
	]);
	expect(one.content.grid).toBeUndefined();
	expect(JSON.stringify(one)).not.toContain('PRIVATE');
	const unknown = { ...nodes.at(-1), content: { $type: 'unknown' }, fallback: undefined };
	expect(read([...nodes.slice(0, -1), unknown]).content.grid?.cells).toHaveLength(nodes.length - 1);
	const visible = { ...unknown, label: undefined, fallback: { title: 'Still visible' } };
	expect(read([...nodes.slice(0, -1), visible]).content.grid?.cells).toContainEqual(
		expect.objectContaining({
			card: expect.objectContaining({ kind: 'fallback', text: 'Still visible' })
		})
	);
	const tall = read([
		{
			...photos[0],
			placement: {
				$type: 'page.atmo.placement#gridCell',
				default: { x: 0, y: 10, width: 3, height: 10000 }
			}
		},
		place({ ...photos[1] }, [3, 10, 2, 2], [3, 10, 2, 2]),
		place({ ...photos[2] }, [3, 12, 2, 2], [3, 12, 2, 2])
	]).content.grid!;
	expect(tall.rows).toBe(10);
	expect(fitGrid(tall, 760, 560, 8, 14).height).toBe(560);
	expect(read([]).content.grid).toBeUndefined();
	const anonymous = shareCard({ site: {}, page: { sections: [section] } });
	expect(anonymous.content.name).toBe('');
	expect(JSON.stringify(layoutNode(anonymous))).not.toContain('atmo.page');
	expect(miniatureArt('drawing', 'https://bad.invalid/"/><script>', false)).not.toMatch(
		/script|bad.invalid/
	);
});

it('keeps private replacement photos anonymous and never reads a slot, link, or untrusted story URL', async () => {
	const initial = layoutDocument('grid', layoutDefault('grid'), origin);
	const doc = JSON.parse(
		JSON.stringify(initial).replaceAll(`${origin}/home/preview/`, `blob:${origin}/`)
	);
	const fetch = vi.fn(async () => new Response(null, { status: 404 }));
	vi.stubGlobal('fetch', fetch);
	const page = await reviewPage(doc, doc.pages[0], false);
	expect(JSON.stringify(page)).not.toContain('blob:');
	const site = doc.site.value;
	const image = vi.fn(() => undefined);
	const preview = await renderPreviews({ site, page }, localAssets(image), true);
	expect(preview.images[0]).toMatchObject({ layout: 'bento', pendingPhotos: true });
	expect(image).not.toHaveBeenCalled();
	const { doc: confirmed } = starter();
	const story = viewStory(starterView(confirmed, { media: (url) => url }).view);
	story.avatar = 'https://bad.invalid/';
	const signal = new AbortController().signal;
	await gridPictures(`${did}/other`, story, signal);
	expect(fetch).not.toHaveBeenCalled();
	await gridPictures(did, story, signal);
	expect(fetch).toHaveBeenCalledTimes(3);
	expect(fetch).toHaveBeenCalledWith(
		expect.stringContaining(`/img/feed_thumbnail/plain/${did}/${cid('city.webp')}@jpeg`),
		{ credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error', signal }
	);
});
