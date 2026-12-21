import { readFileSync } from 'node:fs';
import type { PageNode } from '@atmo-dev/kit/page';
import { afterEach, expect, it, vi } from 'vitest';
import { layoutDocument } from '#lib/home/iterations/edit-draft.ts';
import { layoutDefault } from '#lib/home/iterations/preview-choice.ts';
import { block, written } from '#lib/home/iterations/preview-content.ts';
import { starterView } from '#lib/home/iterations/starter.ts';
import { gridPictures, viewStory } from '#lib/components/qr/story.ts';
import { withFeed } from '#lib/page/feed.ts';
import { fitRows, prose, type MiniRows } from '#lib/page/miniature-rows.ts';
import { corpus, payload, typed, visible } from './share-text.corpus.ts';
import { clean } from '#lib/page/share-content.ts';
import { recordStory } from './story-recorder.ts';
import type { PublishedWebsite } from '#lib/components/qr/website.ts';
import { createRequire } from 'node:module';
import { withSectionLook } from '#lib/page/section-look.ts';
import type { AtmoView } from '#lib/page/types.ts';
import { cardImages, layoutNode, type OgNode } from './layouts.ts';
import { localAssets } from './local-assets.ts';
import { readShare } from './read.ts';
import { drawShareCard, withoutImages } from './render.ts';
import { shareCard, shareVersion } from './share.ts';
import starters from './starter-images.json';

afterEach(() => vi.unstubAllGlobals());
const origin = 'https://atmo.page';
const cid = (path: string) =>
	Object.keys(starters).find((key) => starters[key as keyof typeof starters].endsWith(path))!;
const blob = (key: string) => ({
	$type: 'blob' as const,
	ref: { $link: key },
	size: 123,
	mimeType: 'image/webp'
});
type Node = Record<string, any>;
const link = (id: string, title: string, description?: string, rest: Node = {}) =>
	written(id, 'link', { href: `https://${id}.example/private?token=1`, title, description }, rest);
const button = (id: string, text: string, look?: string) =>
	written(
		id,
		'button',
		{ href: `https://${id}.example/go`, text },
		look ? { style: { look } } : {}
	);
const photo = (id: string, file: string) => ({
	id,
	kind: 'leaf',
	content: { $type: 'page.atmo.content#image', image: blob(cid(file)), alt: '' }
});
const text = (value: string, style: Node = {}) =>
	withSectionLook(
		{
			id: 'words',
			kind: 'leaf',
			preset: 'text',
			content: { $type: 'page.atmo.content#text', format: 'markdown', text: value },
			style
		} as unknown as PageNode,
		{ width: 'narrow' }
	);
const list = (presentation?: string, label?: string) =>
	withFeed(
		{
			id: 'preview-posts',
			kind: 'container',
			preset: 'list',
			layout: { $type: 'page.atmo.layout#flow' },
			...(label && { label })
		} as PageNode,
		{
			sources: [{ kind: 'blog', count: 5 }],
			count: 5,
			...(presentation && { presentation })
		} as never
	);

function starter(layout: 'links' | 'feed' | 'blog', edit?: (sections: Node[]) => Node[] | void) {
	const doc = layoutDocument(layout, layoutDefault(layout), origin);
	const site = doc.site.value;
	site.icon = { image: blob(cid('mina.webp')) };
	doc.tasks = [];
	const page = doc.pages[0].value;
	const next = edit?.(page.sections as Node[]);
	if (next) page.sections = next as never;
	const { view } = starterView(doc, { media: (url) => url });
	return { doc, site, page, view };
}
/** Stored records before and after publication, and the owner's rendered view. */
function projections(made: ReturnType<typeof starter>) {
	const { site, page, view } = made;
	const card = shareCard({ site, page });
	const phone = readShare({ site, page }, true);
	const owner = viewStory(view, site.icon?.image);
	return { card, wide: card.content.rows, phone: phone.rows, owner: owner.rows };
}
const texts = (card: ReturnType<typeof shareCard>) => JSON.stringify(layoutNode(card));
/** Only the words a card draws, without its styles. */
function words(card: ReturnType<typeof shareCard>) {
	const out: string[] = [];
	const walk = (node: OgNode) => {
		if (node.type === 'text') out.push(node.text);
		if (node.type === 'container') node.children?.forEach(walk);
	};
	walk(layoutNode(card));
	return out;
}
const theme = shareCard({ site: {}, page: {} }).theme;
const assets = () =>
	localAssets((key) => readFileSync(`static${starters[key as keyof typeof starters]}`));

const hide = (node: Node) => ({ ...node, style: { ...node.style, section: { hidden: true } } });
const icon = (platform: string) => ({
	id: platform,
	kind: 'leaf',
	content: { $type: 'page.atmo.content#link', uri: `https://${platform}.com/account` },
	presentation: { $type: 'page.atmo.presentation#icon', platform }
});
const flow = (children: Node[], rest: Node = {}): Node => ({
	...block('links', 'links', children as never),
	...rest
});
const later = () => block('later', 'links', [link('x2', 'Later A'), link('x3', 'Later B')]) as Node;
const cells = (rows: MiniRows, natural?: number) =>
	fitRows(rows, 540, 548, 20, theme, () => natural).cells;

it('prints the Links starter as its own rows, identically before and after publication', async () => {
	const made = starter('links');
	const { card, wide, phone, owner } = projections(made);
	expect(card.layout).toBe('links');
	expect(wide?.rows.map((row) => row.kind === 'link' && [row.title, row.detail])).toEqual([
		['App directory', 'Explore the Atmosphere'],
		['Bluesky', 'Find people to follow'],
		['Developer docs', 'Build your first app'],
		['Page source', 'Read the code on GitHub']
	]);
	// The starter's column is narrow: desktop and phone show the same rows.
	expect(wide).toEqual(phone);
	expect(owner).toEqual(phone);
	expect(JSON.stringify(wide)).not.toMatch(/https?:|\.tools|github\.com|href|favicon/);
	expect(texts(card)).toContain('Developer docs');
	// Only the profile picture: a link row never loads a favicon or preview image.
	expect(cardImages(card)).toEqual([card.content.avatar]);
	const drawn = await drawShareCard(card, assets());
	expect(drawn.complete).toBe(true);
	expect(drawn.bytes.length).toBeLessThan(1024 * 1024);
	// An explicit choice keeps its own layout and picture. An article is unchanged.
	const { site, page } = made;
	const chosen = shareCard({ site: { ...site, theme: { shareCard: 'profile' } }, page });
	expect(chosen.layout).toBe('profile');
	expect(chosen.content.avatar).toEqual({ cid: cid('mina.webp'), avatar: true });
	expect(texts(chosen)).not.toContain('Developer docs');
	expect(shareCard({ site, page }, 'bento').layout).toBe('bento');
	expect(shareCard({ site, page, document: { title: 'Post' } }).content.rows).toBeUndefined();
});

it('prints a row at its own size and a photo at the card print scale in the same Story', async () => {
	const { view } = starter('links', (sections) => {
		sections[1].children = [link('a', 'First'), photo('pic', 'city.webp'), link('b', 'Second')];
	});
	const { scales, words } = await recordStory({ did: view.did, title: view.title, view });
	expect(scales).toEqual([1, 1.5, 1]);
	expect(words).toEqual(expect.arrayContaining(['First', 'Second']));
});

it('keeps labels, buttons, colours and order, and ends at nested or surplus rows', () => {
	const made = starter('links', (sections) => {
		const section = sections[1];
		section.label = 'Start here';
		section.children = [
			button('join', 'Join the club', 'brackets'),
			link('accent', 'Office hours', 'Thursday', { style: { surface: 'accent' } }),
			hide(link('gone', 'PRIVATE row')),
			button('src', 'Read the source', 'outline'),
			{ ...icon('bluesky'), style: { look: 'signature' } },
			photo('pic', 'architecture.webp'),
			{ id: 'nested', kind: 'container', preset: 'links', children: [link('in', 'Nested')] },
			link('after', 'After the nested section')
		];
		const secret = withSectionLook(
			block('secret', 'links', [link('s1', 'PRIVATE one'), link('s2', 'PRIVATE two')]) as never,
			{ hidden: true }
		);
		return [sections[0], secret, section];
	});
	const { card, wide, owner, phone } = projections(made);
	expect(owner).toEqual(phone);
	expect(wide).toMatchObject({ kind: 'links', label: 'Start here', phone: true });
	expect(wide!.rows.map((row) => row.kind)).toEqual(['button', 'link', 'button', 'social', 'card']);
	expect(wide!.rows[0]).toMatchObject({ shape: 'bare' });
	expect(wide!.rows[1]).toMatchObject({ surface: 'accent', title: 'Office hours' });
	expect(wide!.rows[2]).toMatchObject({ shape: 'outline', text: 'Read the source' });
	expect(wide!.rows[3]).toMatchObject({ platform: 'bluesky', circle: false, title: 'Bluesky' });
	for (const printed of [JSON.stringify(wide), texts(card)])
		expect(printed).not.toMatch(/PRIVATE|Nested|After the nested|token|private\?|https?:/);

	const many = projections(
		starter('links', (sections) => {
			sections[1].children = Array.from({ length: 30 }, (_, i) => link(`l${i}`, `Row ${i}`));
		})
	);
	expect(many.wide!.rows).toHaveLength(8);
});

it('never prints a hidden group mark or anything under a hidden nested section', () => {
	const group = (children: Node[], align = 'center') => ({
		id: 'group',
		kind: 'container',
		preset: 'social-icons',
		style: { align },
		children
	});
	const marks = projections(
		starter('links', () => [
			flow([group([icon('github'), hide(icon('youtube'))]), link('a', 'One')])
		])
	);
	expect(marks.owner).toEqual(marks.phone);
	expect(marks.wide!.rows[0]).toEqual({
		kind: 'icons',
		surface: 'transparent',
		marks: [{ platform: 'github', hex: '181717' }],
		align: 'center'
	});
	for (const printed of [
		JSON.stringify(marks.wide),
		JSON.stringify(marks.owner),
		texts(marks.card)
	])
		expect(printed).not.toMatch(/youtube|FF0000/i);
	// A group with nothing visible is left out, and the column goes on.
	const none = projections(
		starter('links', () => [
			flow([group([hide(icon('youtube'))]), link('a', 'One'), link('b', 'Two')])
		])
	);
	expect(none.wide!.rows.map((row) => row.kind)).toEqual(['link', 'link']);
	expect(none.owner).toEqual(none.phone);

	// The page still draws a hidden nested section. No share projection or fallback may.
	for (const sections of [
		[flow([hide(later()), link('a', 'One'), link('b', 'Two')])],
		[flow([hide(later())]), block('open', 'links', [link('a', 'One'), link('b', 'Two')])],
		[flow([hide(later()), link('a', 'One')])]
	]) {
		const made = starter('links', () => sections as Node[]);
		const { card, wide, phone, owner } = projections(made);
		expect(owner).toEqual(phone);
		const story = viewStory(made.view);
		expect(story.links).not.toContain('Later A');
		for (const printed of [JSON.stringify(wide ?? {}), JSON.stringify(story), texts(card)])
			expect(printed).not.toMatch(/Later/);
		for (const layout of ['links', 'bento', 'profile', 'editorial'] as const)
			expect(texts(shareCard(made, layout))).not.toMatch(/Later/);
	}
	const visible = projections(
		starter('links', () => [flow([hide(later()), link('a', 'One'), link('b', 'Two')])])
	);
	expect(visible.wide!.rows).toMatchObject([{ title: 'One' }, { title: 'Two' }]);
});

it('prints the page’s words for the reviewed corpus in Text, Links and both Stories', () => {
	for (const [id, source] of Object.entries(corpus)) {
		// A Text section: the stored card, the first-publish Story and the owner Story.
		const made = starter('links', (all) => [all[0], text(source), later()]);
		const { card, wide, phone, owner } = projections(made);
		expect([id, owner]).toEqual([id, phone]);
		const row = wide?.rows[0];
		const blocks = row?.kind === 'text' ? row.blocks.map((block) => block.text).join(' ') : '';
		expect([id, blocks]).toEqual([id, clean(visible[id], 320).trimEnd()]);
		expect([id, card.layout]).toEqual([id, visible[id] ? 'editorial' : 'profile']);
		// The same body as a row of a Links section.
		const row2 = projections(
			starter('links', () => [
				flow([
					{ id: 'words', kind: 'leaf', content: { $type: 'page.atmo.content#text', text: source } },
					link('a', 'One'),
					link('b', 'Two')
				])
			])
		);
		expect([id, row2.owner]).toEqual([id, row2.phone]);
		if (typed.includes(id)) continue;
		const story = viewStory(made.view);
		for (const printed of [
			JSON.stringify([wide, owner, story.links, row2.wide, row2.owner]),
			...words(card),
			...words(row2.card),
			...[wide, row2.wide].flatMap((rows) =>
				(rows ? cells(rows) : []).flatMap((cell) =>
					(cell.parts ?? []).flatMap((part) => (part.kind === 'line' ? [part.text] : []))
				)
			)
		])
			expect([id, printed]).not.toEqual([id, expect.stringMatching(payload)]);
	}
	// Blocks come from the whole source: a comment spanning paragraphs hides its heading.
	expect(prose('Shown\n\n<!-- first\n\n# HIDDEN-R7\n\n-->\n\n## After')).toEqual([
		{ text: 'Shown' },
		{ text: 'After', heading: 2 }
	]);
	expect(prose('[reference][id]\n\n[id]: https://private.example/path?token=XYZ')).toEqual([
		{ text: 'reference' }
	]);

	const raw = (id: string, uri: string, title?: string, description?: string) => ({
		id,
		kind: 'leaf',
		content: { $type: 'page.atmo.content#link', uri, title, description }
	});
	const address = 'https://x.example/a?token=XYZ';
	const made = starter('links', () => [
		flow([
			raw('js', 'javascript://example.net/private?token=XYZ'),
			raw('mail', 'mailto:hello@example.com'),
			raw('data', 'data:text/plain,foo', 'data-label'),
			raw('url', address, address, address),
			raw('host', 'https://www.plain.example/deep/path?token=XYZ'),
			link('ok', 'Fine')
		])
	]);
	const { card, wide, phone, owner } = projections(made);
	expect(owner).toEqual(phone);
	// No row for an address without a safe label. A URL-like title is only its host.
	expect(wide!.rows.map((row) => row.kind === 'link' && [row.title, row.detail])).toEqual([
		['data-label', ''],
		['x.example', ''],
		['plain.example', ''],
		['Fine', '']
	]);
	const story = viewStory(made.view);
	for (const layout of ['links', 'bento', 'profile'] as const)
		expect(texts(shareCard(made, layout))).not.toMatch(/token|XYZ|example\.net|hello@|deep/);
	expect(JSON.stringify([wide, story.rows, story.links])).not.toMatch(
		/token|XYZ|example\.net|hello@|deep/
	);
	// The older page-wide text tile is not a way around it either.
	const tile = shareCard(
		starter('links', (sections) => [
			sections[0],
			text(
				'# Notes\n\n[one](https://example.com/a_(b)?token=XYZ)\n\n[id]: https://p.example/?token=XYZ'
			)
		]),
		'bento'
	);
	expect(JSON.stringify(tile.content)).not.toMatch(/token|XYZ|p\.example/);
});

it('gives a generated List no miniature and no invented rows, on either path', () => {
	const invalid = { id: 'invalid', kind: 'container', preset: 'list', generatedChildren: {} };
	for (const [name, sections] of Object.entries({
		list: [list()],
		titled: [list('grid', 'Writing')],
		invalid: [invalid],
		thenLinks: [list(), later()],
		afterIdentity: [text('# Open Web Club\n\nOur bookmarks for the open social web.'), list()]
	})) {
		const made = starter('links', (all) => [all[0], ...(sections as Node[])]);
		const { card, wide, phone, owner } = projections(made);
		expect([name, wide, phone, owner]).toEqual([name, undefined, undefined, undefined]);
		// The previous themed card: name, bio and picture. No bars and no later section promoted.
		expect([name, card.layout]).toEqual([name, 'profile']);
		expect(texts(card)).toContain('Open Web Club');
		expect(card.content.avatar).toEqual({ cid: cid('mina.webp'), avatar: true });
		expect(card.content).toEqual(
			expect.objectContaining({ name: 'Open Web Club', photos: [], tiles: expect.any(Array) })
		);
	}
	// Real links below a List are still the owner's explicit choice, drawn by the older layout.
	const made = starter('links', (all) => [all[0], list(), later()]);
	const explicit = shareCard(made, 'links');
	expect(explicit.layout).toBe('links');
	expect(explicit.content.rows).toBeUndefined();
	expect(texts(explicit)).toMatch(/Later A[\s\S]*Later B/);
	// A hidden List is not there. A visible Text with something to say stays.
	const hidden = projections(starter('links', (all) => [all[0], hide(list() as Node), later()]));
	expect(hidden.wide!.rows).toMatchObject([{ title: 'Later A' }, { title: 'Later B' }]);
	expect(hidden.owner).toEqual(hidden.phone);
	const feed = projections(starter('feed'));
	expect([feed.wide, feed.owner]).toEqual([undefined, undefined]);
	expect(JSON.stringify(feed.card)).not.toMatch(/bluesky client|flo-bit|did:plc/);
	const intro = projections(
		starter('feed', (sections) => {
			sections[0].content.text = '# In Passing\n\nNotes from the road.';
		})
	);
	expect(intro.wide).toMatchObject({
		kind: 'text',
		rows: [{ blocks: [{ text: 'Notes from the road.' }] }]
	});
	expect(intro.owner).toEqual(intro.phone);
	expect(intro.card.layout).toBe('editorial');
});

it('leaves out rows with nothing to print, and falls back when nothing is left', async () => {
	for (const blank of ['', '   ', '🌱']) {
		const empty = {
			id: 'blank',
			kind: 'leaf',
			content: { $type: 'page.atmo.content#text', text: blank },
			style: { surface: 'transparent' }
		};
		const { wide, owner, phone } = projections(
			starter('links', () => [
				flow([empty, { ...empty, id: 'painted', style: {} }, link('a', 'One'), link('b', 'Two')])
			])
		);
		expect(owner).toEqual(phone);
		expect(wide!.rows.map((row) => row.kind)).toEqual(['link', 'link']);
		expect(cells(wide!)).toHaveLength(2);
		// One real row is a fragment again once the blanks are gone.
		expect(
			projections(starter('links', () => [flow([empty, link('a', 'One')])])).wide
		).toBeUndefined();
	}
	// Every cell that is drawn has something in it.
	const made = starter('links', () => [
		flow([photo('p', 'city.webp'), photo('q', 'portrait.webp')])
	]);
	const card = shareCard(made);
	expect(card.layout).toBe('links');
	const failed = withoutImages(card, new Set(cardImages(card).map((ref) => `blob:${ref.cid}`)));
	// No grey boxes, and no second batch of pictures from elsewhere on the page.
	expect(failed.layout).toBe('profile');
	expect(failed.content).toMatchObject({ rows: undefined, photos: [], banner: undefined });
	expect(cardImages(failed).filter((ref) => !ref.avatar)).toEqual([]);
	const broken = await drawShareCard(
		card,
		localAssets(() => undefined)
	);
	expect(broken.complete).toBe(false);
	// Both Stories ask for the two row pictures only, and then print the identity alone:
	// no links from a later section, no other pictures, no generated card.
	const below = starter('links', (all) => [
		all[0],
		flow([photo('p', 'city.webp'), photo('q', 'portrait.webp')]),
		later()
	]);
	const did = 'did:plc:ewvi7nxzyoun6zhxrhs64oiz';
	below.view.did = did;
	const first = readShare({ site: below.site, page: below.page }, true);
	for (const website of [
		{ did, title: below.view.title, view: below.view },
		{
			did,
			title: below.view.title,
			story: {
				theme: below.view.theme,
				description: first.description,
				photos: first.photos.map((ref) => ref.cid),
				links: first.links.map((item) => item.title),
				rows: first.rows
			}
		}
	] as PublishedWebsite[]) {
		expect(website.view ? viewStory(website.view).links : website.story!.links).toContain(
			'Later A'
		);
		const { words, pictures, network } = await recordStory(website, () => false);
		expect(network.sort()).toEqual(
			[cid('city.webp'), cid('portrait.webp')]
				.map((key) => `https://cdn.bsky.app/img/feed_thumbnail/plain/${did}/${key}@jpeg`)
				.sort()
		);
		expect(pictures).toEqual([]);
		expect(words.join(' ')).not.toMatch(/Later/);
		expect(words).toContain('Open Web Club');
	}
	// One failed picture closes up. The words stay.
	const mixed = shareCard(
		starter('links', () => [flow([photo('p', 'city.webp'), link('a', 'One'), link('b', 'Two')])])
	);
	const partial = withoutImages(mixed, new Set([`blob:${cid('city.webp')}`]));
	expect(partial.layout).toBe('links');
	expect(partial.content.rows!.rows).toMatchObject([{ title: 'One' }, { title: 'Two' }]);
});

it('asks for the bounded row pictures up front and never draws a sliver', async () => {
	const a = link('a', 'One'),
		b = link('b', 'Two');
	const made = starter('links', () => [
		flow([photo('p', 'city.webp'), a, b, photo('q', 'portrait.webp')])
	]);
	const card = shareCard(made);
	const wanted = [cid('city.webp'), cid('portrait.webp')];
	expect(cardImages(card).map((ref) => ref.cid)).toEqual(wanted);
	const asked: string[] = [];
	const drawn = await drawShareCard(card, {
		...assets(),
		image: async (ref) => {
			asked.push(ref.cid);
			return readFileSync(`static${starters[ref.cid as keyof typeof starters]}`);
		}
	});
	expect(asked.sort()).toEqual([...wanted].sort());
	expect(drawn.complete).toBe(true);
	// Whatever the pictures' real shapes, each one drawn was asked for and is a real frame.
	for (const natural of [undefined, 3, 0.5]) {
		const node = JSON.stringify(layoutNode(card, () => natural));
		for (const key of Object.keys(starters)) if (node.includes(key)) expect(wanted).toContain(key);
		for (const children of [
			[photo('p', 'city.webp'), a, b, photo('q', 'portrait.webp')],
			[photo('p', 'city.webp'), a, b, link('c', 'Three'), photo('q', 'portrait.webp')],
			[photo('p', 'city.webp'), photo('q', 'portrait.webp'), photo('r', 'architecture.webp'), a]
		]) {
			const { wide } = projections(starter('links', () => [flow(children)]));
			const photos = cells(wide!, natural).filter((cell) => cell.card.kind === 'photo');
			expect(photos.length).toBeGreaterThan(0);
			for (const cell of photos) {
				expect(cell.h).toBeGreaterThanOrEqual(120);
				expect(cell.w / cell.h).toBeLessThanOrEqual(Math.max(3, 540 / (548 * 0.46)) + 0.01);
			}
		}
	}
	// Three different pictures at most. The column ends before a fourth.
	const many = projections(
		starter('links', () => [
			flow([
				...['city.webp', 'portrait.webp', 'architecture.webp', 'fuji.webp'].map((file, i) =>
					photo(`p${i}`, file)
				),
				a
			])
		])
	);
	expect(many.wide!.rows).toHaveLength(3);
	expect(cardImages(many.card).filter((ref) => !ref.avatar)).toHaveLength(3);
});

it('removes only the leading lines the export already prints, on both paths alike', () => {
	const bio = 'Our bookmarks for the open social web.';
	for (const [words, left] of [
		[`# Open Web Club\n\n${bio}`, undefined],
		// One newline: the heading still ends at its own line.
		[`# Open Web Club\n${bio}`, undefined],
		[`# Open Web Club\n\n${bio}  `, undefined],
		[`# Open Web Club\n\n${bio}\n\nSome work`, ['Some work']],
		[`# Open Web Club\nSome work\n\n${bio}`, ['Some work', bio]],
		['Some work', ['Some work']]
	] as const) {
		const { wide, phone, owner } = projections(
			starter('links', (all) => [all[0], text(words), later()])
		);
		expect(owner).toEqual(phone);
		const row = wide?.rows[0];
		expect(row?.kind === 'text' ? row.blocks.map((block) => block.text) : undefined).toEqual(left);
		// Never the links below in its place.
		if (!left) expect(wide).toBeUndefined();
	}
	// A combined “Page · Site” heading is the identity on both paths. A bio is compared whole:
	// a part of it is ordinary text.
	for (const [words, bio, left] of [
		['# Blog · Open Web Club', undefined, undefined],
		['# Open Web Club', undefined, undefined],
		['# Blog · Open Web Club\n\nMore', undefined, ['More']],
		['# Research', 'Research · Notes', ['Research']],
		['Research · Notes', 'Research · Notes', undefined]
	] as const) {
		const made = starter('links', (all) => [all[0], text(words), later()]);
		made.page.title = 'Blog';
		made.view.title = 'Blog · Open Web Club';
		if (bio) made.site.description = made.view.description = bio;
		const { card, wide, phone, owner } = projections(made);
		expect([words, owner]).toEqual([words, phone]);
		const row = wide?.rows[0];
		expect([
			words,
			row?.kind === 'text' ? row.blocks.map((block) => block.text) : undefined
		]).toEqual([words, left]);
		if (!left) expect(card.content.rows).toBeUndefined();
	}
	// A subpage: the stored page title and the view's "Page · Site" title are the same identity.
	const require = createRequire(import.meta.url);
	const bundle = JSON.parse(
		readFileSync(require.resolve('@atmo-dev/kit/page/fixtures/multipage/bundle.json'), 'utf8')
	) as { records: { value: Node }[] };
	const blog = bundle.records.find(({ value }) => value.path === '/blog')!.value;
	for (const sections of [blog.sections as Node[], [text('# Blog'), later()]]) {
		const made = starter('links', () => structuredClone(sections));
		made.page.title = 'Blog';
		made.view.title = 'Blog · Open Web Club';
		const { card, wide, phone, owner } = projections(made);
		expect([wide, phone, owner]).toEqual([undefined, undefined, undefined]);
		expect(texts(card).match(/"Blog"/g)).toHaveLength(1);
	}
	// A feed card's name is read live on the published page only. Its row is declined on both.
	const made = starter('links', () => [
		flow([
			{
				id: 'feed',
				kind: 'leaf',
				content: {
					$type: 'page.atmo.content#recordRef',
					uri: 'at://did:plc:ewvi7nxzyoun6zhxrhs64oiz/app.bsky.feed.generator/atmo'
				},
				fallback: { title: 'Stored name' }
			},
			link('a', 'One'),
			link('b', 'Two')
		])
	]);
	const feed = made.view.sections.flatMap((s) => (s.type === 'flow' ? s.children : []))[0] as Node;
	expect(feed.item.cardData.title).toBe('Stored name');
	Object.assign(feed.item.cardData, { title: 'LIVE name', description: 'LIVE words' });
	const { wide, phone, owner } = projections(made);
	expect(owner).toEqual(phone);
	expect(wide!.rows).toMatchObject([{ title: 'One' }, { title: 'Two' }]);
	expect(JSON.stringify(viewStory(made.view))).not.toMatch(/LIVE/);
});

it('uses the page ink for bare text and keeps a compact group inside its own cell', () => {
	const made = starter('links', (all) => [
		all[0],
		text('Tinted words', { color: { $type: 'page.atmo.color#named', name: 'blue' } })
	]);
	const dark = shareCard({ ...made, site: { ...made.site, theme: { scheme: 'dark' } } });
	expect(dark.theme.dark).toBe(true);
	const [line] = fitRows(dark.content.rows!, 540, 548, 20, dark.theme).cells[0].parts!;
	expect(line).toMatchObject({ kind: 'line', text: 'Tinted words', color: dark.theme.ink });
	expect(JSON.stringify(dark.content.rows)).not.toContain('tint');

	for (const align of ['start', 'center', 'end']) {
		const { wide } = projections(
			starter('links', () => [
				flow(
					[
						{
							id: 'group',
							kind: 'container',
							preset: 'social-icons',
							style: { align },
							children: [icon('github'), icon('youtube')]
						},
						link('a', 'One')
					],
					{ layout: { $type: 'page.atmo.layout#flow', direction: 'horizontal', wrap: true } }
				)
			])
		);
		const [group] = cells(wide!);
		expect(group.parts!.filter((part) => part.kind === 'icon')).toHaveLength(2);
		for (const part of group.parts!) {
			expect(part.x).toBeGreaterThanOrEqual(-0.01);
			expect(part.x + part.w).toBeLessThanOrEqual(group.w + 0.01);
		}
	}
});

it('fits whole rows in order, within the frame, at a legible print', () => {
	const rows: MiniRows = {
		kind: 'links',
		phone: true,
		label: 'Links',
		rows: Array.from({ length: 8 }, (_, i) => ({
			kind: 'link' as const,
			surface: 'base' as const,
			title: `Bookmark number ${i}`,
			detail: i % 2 ? 'With a second line' : ''
		}))
	};
	for (const [width, height, densest] of [
		[540, 548, 350],
		[936, 1100, 440]
	]) {
		const layout = fitRows(rows, width, height, 20, theme, undefined, densest);
		expect(layout.height).toBeLessThanOrEqual(height);
		let bottom = 0;
		const titles: string[] = [];
		for (const cell of layout.cells) {
			expect(cell.x).toBeGreaterThanOrEqual(0);
			expect(cell.x + cell.w).toBeLessThanOrEqual(width + 0.01);
			expect(cell.y).toBeGreaterThanOrEqual(bottom - 0.01);
			expect(cell.y + cell.h).toBeLessThanOrEqual(height + 0.01);
			bottom = cell.y + cell.h;
			const line = cell.parts?.find((part) => part.kind === 'line');
			if (line?.kind === 'line') {
				titles.push(line.text);
				// At least 16 page px at the densest print.
				expect(line.size).toBeGreaterThanOrEqual((16 * width) / densest - 0.01);
			}
		}
		expect(titles[0]).toBe('Links');
		expect(titles.slice(1)).toEqual(titles.slice(1).map((_, i) => `Bookmark number ${i}`));
		expect(titles.length).toBeGreaterThan(4);
	}
	// Two rows use the larger print instead of leaving the frame empty.
	const two = fitRows(
		{ ...rows, label: undefined, rows: rows.rows.slice(0, 2) },
		540,
		548,
		20,
		theme
	);
	expect(two.cells[0].parts?.find((p) => p.kind === 'line')).toMatchObject({
		size: (16 * 540) / 250
	});
	// Long prose ends in an ellipsis inside the frame.
	const essay: MiniRows = {
		kind: 'text',
		phone: true,
		rows: [
			{
				kind: 'text',
				surface: 'transparent',
				size: 16,
				align: 'left',
				blocks: Array.from({ length: 8 }, () => ({ text: 'word '.repeat(60).trim() }))
			}
		]
	};
	const long = fitRows(essay, 540, 548, 20, theme);
	const lines = long.cells[0].parts!.flatMap((part) => (part.kind === 'line' ? [part] : []));
	expect(lines.at(-1)!.text.endsWith('…')).toBe(true);
	expect(Math.max(...lines.map((line) => line.y + line.h))).toBeLessThanOrEqual(548);
	expect(lines[0].size).toBeGreaterThanOrEqual((16 * 540) / 300 - 0.01);
});

it('shows a Text section as printed prose, and nothing below it', () => {
	const own = starter('feed', (sections) => {
		sections[0].content.text =
			'# Field notes\n\nA **small log** with [links](https://private.example/x) and ![a picture](https://private.example/p.png).\n\n- One talk in Berlin';
		sections[0].style = { ...sections[0].style, align: 'center' };
	});
	const { card, wide, phone, owner } = projections(own);
	expect(card.layout).toBe('editorial');
	expect(owner).toEqual(phone);
	expect(wide).toMatchObject({ kind: 'text', rows: [{ kind: 'text', align: 'center' }] });
	expect(wide!.rows[0]).toMatchObject({
		blocks: [
			{ text: 'Field notes', heading: 1 },
			{ text: 'A small log with links and .' },
			{ text: 'One talk in Berlin', bullet: true }
		]
	});
	expect(JSON.stringify(wide)).not.toMatch(/https?:|private|picture/);
	expect(texts(card)).not.toMatch(/https?:|private|bluesky client/);
	expect(texts(card)).toContain('Field notes');
	expect(prose('---\n\n   \n')).toEqual([]);
});

it('loads only the owner blobs a row shows for a Story, with the stored picture policy', async () => {
	const made = starter('links', (sections) => {
		sections[1].children = [link('a', 'First'), photo('pic', 'city.webp'), link('b', 'Second')];
	});
	const story = viewStory(made.view as AtmoView, made.site.icon?.image);
	expect(story.rows!.rows.map((row) => row.kind)).toEqual(['link', 'card', 'link']);
	const fetch = vi.fn(async (url: string) => new Response(url && null, { status: 404 }));
	vi.stubGlobal('fetch', fetch);
	const did = 'did:plc:ewvi7nxzyoun6zhxrhs64oiz';
	await gridPictures(did, story, new AbortController().signal);
	const urls = fetch.mock.calls.map(([url]) => String(url));
	expect(urls.sort()).toEqual(
		[cid('city.webp'), cid('mina.webp')]
			.map((key) => `https://cdn.bsky.app/img/feed_thumbnail/plain/${did}/${key}@jpeg`)
			.sort()
	);
	// With or without a miniature, the owner's Story and the first-publish Story agree on the
	// picture: the stored card's policy, including a profile that hides it.
	for (const edit of [
		undefined,
		(sections: Node[]) => [sections[0], list()],
		(sections: Node[]) => [{ ...sections[0], style: { hidePicture: true } }, list()]
	]) {
		const { site, page, view } = starter('links', edit);
		expect(viewStory(view, site.icon?.image).avatar).toBe(
			readShare({ site, page }, true).avatar?.cid
		);
	}
});
