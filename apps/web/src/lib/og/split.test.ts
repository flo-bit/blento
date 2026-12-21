import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import type { PageNode } from '@atmo-dev/kit/page';
import { layoutDocument } from '#lib/home/iterations/edit-draft.ts';
import { layoutDefault } from '#lib/home/iterations/preview-choice.ts';
import { block, grid, photo, place, words, written } from '#lib/home/iterations/preview-content.ts';
import { starterView } from '#lib/home/iterations/starter.ts';
import { gridPictures, viewStory } from '#lib/components/qr/story.ts';
import { storyFrame } from '#lib/components/qr/story-grid.ts';
import { recordStory } from './story-recorder.ts';
import { corpus } from './share-text.corpus.ts';
import { fitSplit, isMasthead, type SplitBox } from '#lib/page/miniature-split.ts';
import { isLayout, LAYOUTS } from './card.ts';
import { renderPreviews } from './preview.ts';
import { cardImages, layoutNode } from './layouts.ts';
import { localAssets } from './local-assets.ts';
import { readShare } from './read.ts';
import { aspect, drawShareCard, withoutImages } from './render.ts';
import { shareCard, shareVersion } from './share.ts';
import starters from './starter-images.json';

const cid = (path: string) =>
	Object.keys(starters).find((key) => starters[key as keyof typeof starters].endsWith(path))!;
const assets = () =>
	localAssets((key) => readFileSync(`static${starters[key as keyof typeof starters]}`));

// Section and block options are open extension fields of the stored style.
type Loose = Omit<PageNode, 'style' | 'children'> & {
	style?: Record<string, unknown>;
	children?: Loose[];
};

/** The real Paper Zoo template after its first save: three Splits, photos uploaded. */
function paperZoo() {
	const doc = layoutDocument('carousel', layoutDefault('carousel'), 'https://atmo.page');
	const page = doc.pages[0].value;
	const sections = page.sections as unknown as Loose[];
	for (const section of sections)
		for (const node of section.children ?? []) {
			const task = doc.tasks.find((t) => t.kind === 'uploadImage' && t.node === node.id);
			if (task?.kind === 'uploadImage')
				node.content = {
					$type: 'page.atmo.content#image',
					image: {
						$type: 'blob',
						ref: { $link: cid(new URL(task.url).pathname) },
						size: 123,
						mimeType: 'image/webp'
					}
				};
		}
	doc.tasks = [];
	const owner = () => viewStory(starterView(doc, { media: (url) => url }).view);
	return { doc, site: doc.site.value, page, sections, owner };
}
const kinds = (boxes: SplitBox[]) => boxes.map((box) => box.kind);
const button = (id: string, title: string, uri = `https://example.com/${id}`) => ({
	id,
	kind: 'leaf',
	content: { $type: 'page.atmo.content#link', uri, title },
	presentation: { $type: 'page.atmo.presentation#button' }
});

it('draws Paper Zoo as its own Split: side by side for a link, stacked in page order for a Story', async () => {
	const { site, page, sections, owner } = paperZoo();
	expect(sections.map((s) => s.preset)).toEqual(['split', 'split', 'split']);
	const card = shareCard({ site, page });
	expect(card.layout).toBe('split');
	const wide = card.content.split!;
	expect(wide.phone).toBe(false);
	expect(
		wide.panels.map(({ right, share, width, corners }) => [right, share, width, corners])
	).toEqual([
		[false, 0.56, 'wide', 'square'],
		[true, 0.56, 'wide', 'square'],
		[false, 0.56, 'wide', 'square']
	]);
	expect(wide.panels[0]).toMatchObject({
		media: { ratio: 1, card: { kind: 'photo', image: { cid: cid('toucan.webp') } } },
		copy: { title: 'Paper Zoo', align: 'left', place: 'center', buttons: [] }
	});
	// The opening Split already is the masthead.
	expect(isMasthead(wide, site.name)).toBe(true);

	const desktop = fitSplit(wide, 1120, 550);
	expect(kinds(desktop.boxes)).toEqual(['media', 'copy']);
	const [picture, copy] = desktop.boxes;
	expect(picture.w).toBeCloseTo(picture.h);
	expect(copy.x).toBeGreaterThan(picture.x + picture.w);
	expect(picture.w / (picture.w + copy.w)).toBeCloseTo(0.56, 2);
	// Only what is drawn is loaded: one print, never the two below the fold.
	expect(cardImages(card)).toEqual([{ cid: cid('toucan.webp') }]);

	const phone = readShare({ site, page }, true).split!;
	expect(phone).toEqual({ ...wide, phone: true });
	expect(owner().split).toEqual(phone);
	const story = storyFrame(0, 64, (height) => fitSplit(phone, 936, height, { clip: true }));
	expect(story.y).toBe(72);
	expect(story.address + 64).toBe(1920 - 72);
	// The lead is whole, with its words below it, and the next print starts under the fold.
	expect(kinds(story.boxes)).toEqual(['media', 'copy', 'media', 'copy']);
	const [lead, text, next] = story.boxes;
	expect(lead.w).toBe(936);
	expect(text.y).toBeGreaterThan(lead.y + lead.h);
	expect(next.y).toBeGreaterThan(text.y + text.h);
	expect(next.y).toBeLessThan(story.height);
	expect(story.clipped).toBe(true);

	const tree = JSON.stringify(layoutNode(card));
	expect(tree).toContain('Three cut-paper prints');
	expect(tree.match(/Paper Zoo/g)).toHaveLength(1);
	expect(JSON.stringify(card.content.split)).not.toMatch(/https?:|blob:|alt|toucan with/);
	const drawn = await drawShareCard(card, assets());
	expect(drawn.complete).toBe(true);
	expect(aspect(drawn.bytes)).toBeCloseTo(1200 / 630);
});

it('follows the side, width, shape, crops, tone, order and buttons the owner chose', async () => {
	const { site, page, sections, owner } = paperZoo();
	const [intro, repeat, mirror] = sections;
	site.name = 'Kiln & Co';
	const fields = intro.children!;
	Object.assign(fields[0].content!, { text: 'Open studio, every Saturday' });
	fields[2].style = { imageFrame: { ratio: 'original', x: 820, y: 300, zoom: 170 } };
	fields.push(
		button('book', 'Book a table') as never,
		button('unsafe', 'Never shown', 'javascript:alert(1)') as never,
		button('map', 'Find us') as never
	);
	intro.style = {
		block: {
			side: 'right',
			photoWidth: 38,
			shape: 'portrait',
			position: 4,
			tone: 'accent',
			order: 'text',
			phoneFrame: { x: 100, y: 900, zoom: 120 }
		},
		section: { width: 'normal', corners: 'round' }
	};
	repeat.style = { block: { proportion: 'large', shape: 'landscape', position: 8 } };
	Object.assign(mirror.style!, { section: { hidden: true } });
	Object.assign(mirror.children![0].content!, { text: 'PRIVATE' });

	const card = shareCard({ site, page });
	const wide = card.content.split!;
	expect(wide.panels).toHaveLength(2);
	expect(wide.panels[0]).toMatchObject({
		right: true,
		share: 0.38,
		tone: 'accent',
		textFirst: true,
		width: 'normal',
		corners: 'round',
		media: { ratio: 0.8, card: { frame: { x: 820, y: 300, zoom: 170 } } },
		copy: { align: 'center', place: 'center', buttons: ['Book a table', 'Find us'] }
	});
	expect(wide.panels[1]).toMatchObject({
		right: false,
		media: { ratio: 4 / 3 },
		copy: { align: 'right', place: 'end' }
	});
	expect(wide.panels[1].share).toBeCloseTo(1.6 / 2.6);
	expect(isMasthead(wide, site.name)).toBe(false);
	expect(JSON.stringify(layoutNode(card))).toContain('Kiln & Co');

	const desktop = fitSplit(wide, 1120, 430).boxes;
	expect(kinds(desktop)).toEqual(['panel', 'media', 'copy']);
	expect(desktop[1].x).toBeGreaterThan(desktop[2].x);
	expect(desktop[1].w / desktop[1].h).toBeCloseTo(0.8);

	// The phone has its own crop and puts the words first.
	const phone = readShare({ site, page }, true).split!;
	expect(phone.panels[0].media!.card).toMatchObject({ frame: { x: 100, y: 900, zoom: 120 } });
	const stacked = fitSplit(phone, 936, 1500, { clip: true }).boxes;
	const words = stacked.find((box) => box.kind === 'copy')!;
	const picture = stacked.find((box) => box.kind === 'media')!;
	expect(words.y).toBeLessThan(picture.y);
	expect(owner().split).toEqual(phone);

	for (const story of [card.content, readShare({ site, page }, true), owner()]) {
		expect(JSON.stringify(story.split)).not.toMatch(/PRIVATE|Never shown|example\.com|javascript/);
		expect(JSON.stringify(story.links)).not.toContain('Never shown');
	}
	expect(JSON.stringify(card.content.tiles)).not.toContain('Never shown');
	expect(shareCard({ site, page }, 'links').layout).toBe('links');
	const version = await shareVersion(card);
	Object.assign(intro.style!.block as object, { side: 'left' });
	expect(await shareVersion(shareCard({ site, page }))).not.toBe(version);
	expect((await drawShareCard(card, assets())).complete).toBe(true);
});

it('reads a Split of two cards as columns, each with its own surface', () => {
	const { site, page, sections, owner } = paperZoo();
	const [intro] = sections;
	const note = written(
		'note',
		'text',
		{ text: 'Prints ship flat, signed and numbered.' },
		{ style: { surface: 'accent', splitSide: 'copy' } }
	);
	intro.children = [{ ...intro.children![2], style: { splitSide: 'media' } }, note] as never;
	intro.style = { block: { side: 'left', photoWidth: 62 } };
	const split = shareCard({ site, page }).content.split!;
	expect(split.panels[0]).toMatchObject({
		share: 0.62,
		media: { card: { kind: 'photo', surface: 'base' } },
		card: {
			card: { kind: 'text', surface: 'accent', text: 'Prints ship flat, signed and numbered.' }
		}
	});
	expect(split.panels[0].copy).toBeUndefined();
	const boxes = fitSplit(split, 1120, 430).boxes;
	expect(kinds(boxes)).toEqual(['media', 'panel', 'copy']);
	expect(boxes[0]).toMatchObject({ framed: true });
	expect(boxes[1].x).toBeGreaterThan(boxes[0].x + boxes[0].w);
	expect(owner().split).toEqual(readShare({ site, page }, true).split);
});

it('reads replacement Markdown before cuts and never collects the displaced side for explicit layouts', () => {
	const { site, page, sections, owner } = paperZoo();
	const [intro] = sections;
	Object.assign(intro.children![0].content!, { text: 'Displaced heading' });
	intro.children!.push(button('skip', 'Displaced button') as never);
	const note = written('note', 'text', { text: '' }, { style: { splitSide: 'copy' } }) as Loose;
	intro.children!.push(note);
	for (const text of [
		corpus.richLong,
		corpus.multiWeb,
		corpus.refTitle,
		corpus.scriptCode,
		corpus.labelComment
	]) {
		Object.assign(note.content!, { text });
		const auto = shareCard({ site, page });
		const first = readShare({ site, page }, true);
		expect(owner().split).toEqual(first.split);
		expect(auto.layout).toBe('split');
		const tiles = layoutNode(shareCard({ site, page }, 'bento'));
		expect(
			JSON.stringify([auto.content, layoutNode(auto), tiles, first, owner().split])
		).not.toMatch(/Displaced|R7|hidden\.example|e\.test/);
		if (text === corpus.richLong) expect(JSON.stringify(tiles)).toContain('Read');
	}
	// The page reads a social group as one replacement, not a nested section to skip.
	intro.children!.pop();
	intro.children!.push({
		id: 'social',
		kind: 'container',
		preset: 'social-icons',
		style: { splitSide: 'copy' },
		children: [
			{
				id: 'github',
				kind: 'leaf',
				content: { $type: 'page.atmo.content#link', uri: 'https://github.com/example' },
				presentation: { $type: 'page.atmo.presentation#icon' }
			}
		]
	} as never);
	const stored = readShare({ site, page });
	expect(stored.split).toBeUndefined();
	expect(owner().split).toBeUndefined();
	expect(JSON.stringify(stored)).not.toContain('Displaced');
});

it('never fills a failed opening Split with later links on either Story path', async () => {
	const { doc, site, page, sections } = paperZoo();
	sections.push(
		block('later', 'links', [
			written('later-link', 'link', { href: 'https://later.example', title: 'Later link' })
		]) as Loose
	);
	const { view } = starterView(doc, { media: (url) => url });
	const first = readShare({ site, page }, true);
	const story = {
		...viewStory(view),
		split: first.split,
		links: first.links.map(({ title }) => title)
	};
	for (const path of [{ view }, { story }]) {
		const data = { ...path, did: view.did, title: view.title };
		const result = await recordStory(data, (url) => !url.includes(cid('toucan.webp')));
		expect(result.network.length).toBeGreaterThan(0);
		expect(result.pictures).toEqual([]);
		expect(result.words.join(' ')).toContain('Paper Zoo');
		expect(result.words.join(' ')).not.toMatch(/Later link|Against the tide/);
	}
});

it('uses a real Split thumbnail for Auto, not a seventh stored layout', async () => {
	const { site, page } = paperZoo();
	const picker = await renderPreviews({ site, page }, assets());
	const first = await renderPreviews({ site, page }, assets(), true);
	expect(picker.auto).toBe('split');
	expect(picker.images.find((image) => image.layout === picker.auto)).toEqual(first.images[0]);
	expect(first.images[0].src).toMatch(/^data:image\/jpeg;base64,\/9j/);
	expect(isLayout('split')).toBe(false);
	expect(LAYOUTS).toEqual(['profile', 'bento', 'gallery', 'cover', 'editorial', 'links']);
});

it('fits whole pills before aligning the line, even in a narrow copy column', () => {
	const { site, page, sections } = paperZoo();
	const [intro] = sections;
	for (const [i, label] of ['Book a table', 'Find us', 'More info'].entries()) {
		intro.children!.push(button(`btn${i}`, label) as never);
		for (const position of [4, 5]) {
			intro.style = { block: { tone: 'accent', photoWidth: 68, position, side: 'right' } };
			const split = readShare({ site, page }).split!;
			for (const phone of [false, true]) {
				const { boxes } = fitSplit({ ...split, phone }, 1120, 550, {
					print: { title: 1.12, text: 1.42 }
				});
				const copy = boxes.find((box) => box.kind === 'copy')!;
				const width =
					copy.pills.reduce((sum, pill) => sum + pill.w, 0) +
					(copy.pills.length - 1) * copy.button * 0.65;
				expect(copy.pills[0].label).toBe('Book a table');
				expect(width).toBeLessThanOrEqual(copy.w + 0.01);
			}
		}
	}
});

it('uses base ink on an opaque note and drops displaced or unsupported content', () => {
	const { site, page, sections, owner } = paperZoo();
	const [intro] = sections;
	const note = written(
		'note',
		'text',
		{ text: 'Read the visitor guide.' },
		{ style: { surface: 'base', splitSide: 'copy' } }
	);
	intro.children!.push(button('no', 'Displaced action') as never, note as never);
	for (const style of [{ block: { tone: 'accent' } }, { section: { surface: 'dusk' } }]) {
		intro.style = style;
		const content = readShare({ site, page });
		const copy = fitSplit(content.split!, 1120, 550).boxes.find((box) => box.kind === 'copy')!;
		expect(copy.ink).toBe('ink');
		expect(JSON.stringify(content)).not.toContain('Displaced action');
		expect(owner().split).toEqual(readShare({ site, page }, true).split);
	}
	intro.children!.pop();
	intro.children!.push({
		kind: 'leaf',
		id: 'foreign',
		style: { splitSide: 'copy' },
		label: 'Private label',
		content: {
			$type: 'page.atmo.content#recordRef',
			uri: 'at://did:example:owner/app.bsky.feed.generator/feed'
		},
		fallback: { title: 'Feed', uri: 'https://example.com/feed' }
	} as never);
	const content = readShare({ site, page });
	expect(content.split).toBeUndefined();
	expect(owner().split).toBeUndefined();
	expect(JSON.stringify(content)).not.toMatch(/Private label|Displaced action|Feed/);
});

it('respects an explicit layout or image, and keeps the old card when a Split has no picture', async () => {
	const { doc, site, page, sections, owner } = paperZoo();
	for (const layout of ['profile', 'editorial', 'cover', 'bento', 'gallery'] as const)
		expect(shareCard({ site, page }, layout).layout).toBe(layout);
	expect(
		shareCard({ site: { ...site, theme: { ...site.theme, shareCard: 'split' } }, page }).layout
	).toBe('split');
	expect(shareCard({ site, page, document: { title: 'Post' } }).layout).toBe('editorial');
	const [intro, repeat] = sections;

	// A picture that cannot be read: one bounded batch, then the profile, never a later print.
	const image = vi.fn(() => undefined);
	const card = shareCard({ site, page });
	const failed = await drawShareCard(card, localAssets(image));
	expect(failed.complete).toBe(false);
	expect(image.mock.calls.length).toBeLessThanOrEqual(6);
	expect(withoutImages(card, new Set([`blob:${cid('toucan.webp')}`])).layout).toBe('profile');
	vi.stubGlobal(
		'fetch',
		vi.fn(async () => new Response(null, { status: 404 }))
	);
	const story = owner();
	const loaded = await gridPictures('did:example:owner', story, new AbortController().signal);
	expect(vi.mocked(fetch).mock.calls.length).toBeLessThanOrEqual(6);
	expect(loaded.size).toBe(0);
	vi.unstubAllGlobals();

	// Words alone are the text previews' business. Nothing is promoted from further down.
	const photoNode = intro.children!.pop()!;
	for (const read of [() => readShare({ site, page }, true), owner]) {
		expect(read().split).toBeUndefined();
		expect(read().media).toBeUndefined();
		expect(read().grid).toBeUndefined();
	}
	expect(shareCard({ site, page }).layout).not.toBe('split');
	expect(shareCard({ site, page }, 'split').layout).not.toBe('split');

	// An empty or hidden opening Split is skipped, exactly as the page skips it.
	intro.children = [];
	expect(readShare({ site, page }, true).split?.panels[0].copy?.title).toBe('Against the tide');
	expect(owner().split).toEqual(readShare({ site, page }, true).split);
	intro.children = [words('t', 'Hidden opening'), photoNode] as never;
	intro.style = { section: { hidden: true } };
	expect(owner().split).toEqual(readShare({ site, page }, true).split);
	expect(JSON.stringify(owner().split)).not.toContain('Hidden opening');

	// A later section of another kind ends the run. It is never drawn or loaded.
	delete intro.style;
	const fuji = { ...photo('fuji'), id: 'later' };
	page.sections = [
		intro,
		grid('later-grid', [place(fuji, [0, 0, 8, 4], [0, 0, 4, 4])]),
		repeat
	] as never;
	const mixed = readShare({ site, page }, true);
	expect(mixed.split?.panels).toHaveLength(1);
	expect(mixed.grid).toBeUndefined();
	expect(owner().split).toEqual(mixed.split);
	// A hidden picture leaves a Split of words: no miniature.
	Object.assign(photoNode, { style: { section: { hidden: true } } });
	expect(readShare({ site, page }, true).split).toBeUndefined();
	expect(owner().split).toBeUndefined();
	// A live list on one side cannot be drawn offline.
	delete (photoNode as { style?: unknown }).style;
	intro.children = [photoNode, { ...words('feed', 'x'), generatedChildren: {} }] as never;
	expect(readShare({ site, page }, true).split).toBeUndefined();
	expect(doc.tasks).toEqual([]);
	expect(block('x', 'split', []).preset).toBe('split');
});
