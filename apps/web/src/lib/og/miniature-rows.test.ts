import { readFileSync } from 'node:fs';
import type { PageNode } from '@atmo-dev/kit/page';
import { afterEach, expect, it, vi } from 'vitest';
import { layoutDocument } from '#lib/home/iterations/edit-draft.ts';
import { layoutDefault } from '#lib/home/iterations/preview-choice.ts';
import { block, written } from '#lib/home/iterations/preview-content.ts';
import { starterView } from '#lib/home/iterations/starter.ts';
import { gridPictures, viewStory } from '#lib/components/qr/story.ts';
import { bindingView, configuredFeed, feedView, withFeed } from '#lib/page/feed.ts';
import { fitRows, prose, type MiniRows } from '#lib/page/miniature-rows.ts';
import { withSectionLook } from '#lib/page/section-look.ts';
import type { AtmoView } from '#lib/page/types.ts';
import { cardImages, layoutNode } from './layouts.ts';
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
	// As atmo/view.server.ts does for a published list. The homepage sample has no hint.
	for (const section of view.sections) {
		const node = (page.sections as Node[]).find((n) => n.id === (section as Node).id);
		if (section.type !== 'leaf' || section.body.kind !== 'list' || !node?.generatedChildren)
			continue;
		const hint = feedView(configuredFeed(node as never)?.presentation, bindingView(node as never));
		if (hint) section.body.view = hint;
	}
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
const theme = shareCard({ site: {}, page: {} }).theme;
const assets = () =>
	localAssets((key) => readFileSync(`static${starters[key as keyof typeof starters]}`));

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
	// An explicit choice, an article and a custom image route are unchanged.
	const { site, page } = made;
	expect(shareCard({ site: { ...site, theme: { shareCard: 'profile' } }, page }).layout).toBe(
		'profile'
	);
	expect(shareCard({ site, page, document: { title: 'Post' } }).content.rows).toBeUndefined();
});

it('keeps labels, buttons, colours and order, and ends at hidden, nested or surplus rows', () => {
	const made = starter('links', (sections) => {
		const section = sections[1];
		section.label = 'Start here';
		section.children = [
			button('join', 'Join the club'),
			link('accent', 'Office hours', 'Thursday', { style: { surface: 'accent' } }),
			{ ...link('gone', 'PRIVATE row'), style: { section: { hidden: true } } },
			button('src', 'Read the source', 'outline'),
			{
				id: 'sky',
				kind: 'leaf',
				content: { $type: 'page.atmo.content#link', uri: 'https://bsky.app/profile/a.example' },
				presentation: { $type: 'page.atmo.presentation#icon' },
				style: { look: 'signature' }
			},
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
	expect(wide!.rows[1]).toMatchObject({ surface: 'accent', title: 'Office hours' });
	expect(wide!.rows[2]).toMatchObject({ shape: 'outline', text: 'Read the source' });
	expect(wide!.rows[3]).toMatchObject({ platform: 'bluesky', circle: false, title: 'Bluesky' });
	// The rows and everything drawn. (`tiles` is the older page-wide summary, not drawn here.)
	for (const printed of [JSON.stringify(wide), texts(card)])
		expect(printed).not.toMatch(/PRIVATE|Nested|After the nested|token|private\?|https?:/);
	expect(cardImages(card)).toContainEqual({ cid: cid('architecture.webp') });
	// A missing photo keeps its row, and nothing else moves in to replace it.
	const failed = withoutImages(card, new Set([`blob:${cid('architecture.webp')}`]));
	expect(failed.layout).toBe('links');
	expect(failed.content.rows!.rows).toHaveLength(5);
	expect(cardImages(failed)).toEqual([card.content.avatar]);

	const many = starter('links', (sections) => {
		sections[1].children = Array.from({ length: 30 }, (_, i) =>
			i < 6
				? photo(`p${i}`, Object.values(starters)[i].split('/').pop()!)
				: link(`l${i}`, `Row ${i}`)
		);
	});
	const bounded = projections(many);
	expect(bounded.wide!.rows).toHaveLength(8);
	expect(cardImages(bounded.card).filter((ref) => !ref.avatar)).toHaveLength(3);
});

it('falls back to the previous card for fragments and unsupported openings', () => {
	const one = projections(
		starter('links', (sections) => {
			sections[1].children = [link('only', 'Only link')];
		})
	);
	expect(one.wide).toBeUndefined();
	expect(one.owner).toBeUndefined();
	expect(one.card.layout).toBe('profile');
	// A Split, Hero or Card block is a different layout, not a list of rows.
	for (const preset of ['split', 'hero', 'card', 'accordion'])
		expect(
			projections(
				starter('links', (sections) => {
					sections[1].preset = preset;
				})
			).wide
		).toBeUndefined();
});

it('lays horizontal flows out as the page wraps them', () => {
	const { wide } = projections(
		starter('links', (sections) => {
			const social = (id: string, uri: string) => ({
				id,
				kind: 'leaf',
				content: { $type: 'page.atmo.content#link', uri },
				presentation: { $type: 'page.atmo.presentation#icon' }
			});
			sections[1].layout = {
				$type: 'page.atmo.layout#flow',
				direction: 'horizontal',
				wrap: true,
				align: 'center'
			};
			sections[1].children = [
				social('a', 'https://bsky.app/profile/a.example'),
				social('b', 'https://github.com/a'),
				button('news', 'Newsletter', 'filled')
			];
		})
	);
	expect(wide).toMatchObject({ horizontal: true, wrap: true, align: 'center' });
	const layout = fitRows(wide!, 540, 548, 20, theme);
	const [a, b, news] = layout.cells;
	expect(a.y).toBe(b.y);
	expect(a.w).toBe(a.h);
	expect(a.radius).toBe(a.w / 2);
	// Centered as a pair, with the full-width button on its own line.
	expect(a.x + (b.x + b.w)).toBeCloseTo(540);
	expect(news).toMatchObject({ x: 0, w: 540 });
	expect(news.y).toBeGreaterThan(a.y + a.h);
});

it('shows a Text section as printed prose, and nothing below it', () => {
	const own = starter('feed', (sections) => {
		sections[0].content.text =
			'# Field notes\n\nA **small log** with [links](https://private.example/x) and ![a picture](https://private.example/p.png).\n\n<script>alert(1)</script>\n\n- One talk in Berlin';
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
			{ text: 'alert(1)' },
			{ text: 'One talk in Berlin', bullet: true }
		]
	});
	expect(wide).not.toHaveProperty('next');
	expect(JSON.stringify(wide)).not.toMatch(/https?:|private|script|picture/);
	expect(texts(card)).not.toMatch(/https?:|private|script|bluesky client/);
	expect(texts(card)).toContain('Field notes');
	expect(prose('---\n\n```js\n```\n\n   \n')).toEqual([]);
});

it('lets a masthead that repeats the printed identity hand over to the List below it', () => {
	const made = starter('feed');
	const { card, wide, phone, owner } = projections(made);
	// "# In Passing" and its line are the site name and description the card prints.
	expect(card.layout).toBe('links');
	expect(wide).toEqual({ kind: 'list', phone: true, rows: [] });
	expect(owner).toEqual(phone);
	expect(wide).not.toHaveProperty('next');
	// Entries are live records: not one word of a post reaches a stored card or story.
	expect(JSON.stringify(made.view.sections)).toContain('bluesky client');
	expect(JSON.stringify(viewStory(made.view))).not.toMatch(/bluesky client|flo-bit|did:plc/);
	// The masthead alone is not a preview of anything.
	const only = starter('feed', (sections) => [sections[0]]);
	const alone = projections(only);
	expect(alone.wide).toBeUndefined();
	expect(alone.owner).toBeUndefined();
	expect(alone.card.layout).not.toBe('links');
	// Exactly the previous fallback: no opening, so no picture is promoted either.
	expect(viewStory(only.view, only.site.icon?.image).avatar).toBeUndefined();
});

it('draws a List in its configured arrangement without reading an entry', async () => {
	for (const [presentation, binding, view] of [
		[undefined, 'card', 'card'],
		['list', undefined, 'list'],
		['grid', undefined, 'grid'],
		['featured', undefined, 'featured'],
		[undefined, undefined, undefined]
	] as const) {
		const made = starter('blog', () => {
			const node = list(presentation, 'Writing') as Node;
			if (binding) node.generatedChildren.binding.view = binding;
			return [node];
		});
		const { card, wide, phone, owner } = projections(made);
		expect(card.layout).toBe('links');
		expect(wide).toEqual({
			kind: 'list',
			phone: false,
			label: 'Writing',
			...(view && { view }),
			rows: []
		});
		expect(owner).toEqual(phone);
		expect(texts(card)).toContain('Writing');
		expect(texts(card)).not.toMatch(/Svelte 5|runes/);
		expect(cardImages(card).filter((ref) => !ref.avatar)).toEqual([]);
		const layout = fitRows(wide!, 540, 548, 20, card.theme);
		expect(layout.cells.length).toBeGreaterThanOrEqual(2);
		expect(layout.height).toBeLessThanOrEqual(548);
	}
	// Changing the arrangement changes the card's address. Publishing a post does not.
	const version = (presentation?: string) => {
		const { site, page } = starter('blog', () => [list(presentation)]);
		return shareVersion(shareCard({ site, page }));
	};
	expect(await version('grid')).not.toBe(await version());
	expect(await version()).toBe(await version());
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
		[968, 1100, 440]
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

it('loads only the owner blobs a row shows for a Story', async () => {
	const { view, site } = starter('links', (sections) => {
		sections[1].children = [link('a', 'First'), photo('pic', 'city.webp'), link('b', 'Second')];
	});
	const story = viewStory(view as AtmoView, site.icon?.image);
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
});
