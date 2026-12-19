import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import {
	blankDocument,
	cellOf,
	cellsOf,
	compactItems,
	FakeRepo,
	hasOverlaps
} from '@atmo-dev/kit/page-editor/core';
import { bridgeCards } from '#lib/page/bridge/cards.ts';
import { blockOptions } from '#lib/page/blocks.ts';
import { PAGE_HOST } from '#lib/page/context.ts';
import { pageSections } from '#lib/page/layout.ts';
import { createCardRegistry } from '#lib/page/registry.ts';
import { kindOf, openEditor } from '#lib/page-editor/document.ts';
import { EditorState } from '#lib/page-editor/editor.svelte.ts';
import { simpleLayouts, type SimpleLayout } from '#lib/page-editor/recipes.ts';
import { elementOf, fits } from '#lib/page-editor/registry.ts';
import { readScene } from '#lib/page-blocks/studio/scene.ts';
import Section from '#lib/atmo/view/Section.svelte';
import { did, photoUrl, todo, type Section as Stored } from './preview-content.ts';
import { previewLayouts, previewSections } from './preview-layouts.ts';
import { media } from './preview-media.ts';
import { simpleSections } from './preview-simple.ts';

vi.mock('$app/state', () => ({ page: { url: new URL('https://atmo.page/'), data: {} } }));

const bridge = bridgeCards({
	did,
	todo,
	platformHex: () => undefined,
	detectPlatform: () => null,
	view: () => import('#lib/atmo/view/Bridged.svelte')
});
/** The Simple Carousel section and the Projects index share the internal id `carousel`. */
const pages = previewLayouts.map((id) => `${id} page` as const);
const all = [...simpleLayouts, ...pages] as const;
type Layout = (typeof all)[number];
const stored = (layout: Layout) =>
	pages.includes(layout as (typeof pages)[number])
		? previewSections(previewLayouts[pages.indexOf(layout as (typeof pages)[number])])
		: simpleSections(layout as SimpleLayout);
const view = (layout: Layout) =>
	pageSections(stored(layout) as never, {
		cards: createCardRegistry(bridge.types),
		leaf: bridge.leaf,
		fallback: bridge.leaf
	});
const draw = (node: unknown, isMobile = false) =>
	render(Section, {
		props: { node: node as never, isMobile },
		context: new Map([
			[
				PAGE_HOST,
				{
					did,
					blobUrl: (_: string, blob: { ref: { $link: string } }) =>
						photoUrl('https://atmo.page', blob.ref.$link)
				}
			]
		])
	}).body;

/** The layout opened in the real editor, as the page's only content. */
function edited(layout: Layout) {
	const id = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
	const doc = blankDocument(id, '3lcqwrgw7yy22');
	const page = doc.pages[0];
	const value = { ...page.value, sections: stored(layout) } as typeof page.value;
	const next = { ...doc, pages: [{ ...page, value }] };
	return new EditorState(openEditor(new FakeRepo(id).host(), next), async () => next);
}
/** Blocks with fields of their own rather than a list of cards. */
const FIELDS = ['hero', 'split', 'collage', 'zine', 'timeline', 'accordion', 'quote', 'now'];
const grids = all.flatMap((layout) =>
	stored(layout)
		.filter(({ preset }) => preset === 'grid')
		.map((section) => [`${layout} ${section.id}`, section] as const)
);

describe('preview layouts', () => {
	it.each(simpleLayouts)('%s is one section the editor keeps in Simple', (layout) => {
		const ed = edited(layout);
		expect(ed.content).toHaveLength(1);
		expect(ed.several).toBe(false);
		expect(kindOf(ed.content[0])).toBe(layout);
		expect(view(layout)).toHaveLength(1);
	});

	it.each(['wide', 'default'] as const)('Bento: fills every grid cell on %s screens', (size) => {
		const cells = cellsOf(simpleSections('grid')[0]).map((item) => cellOf(item, size));
		const rows = Math.max(...cells.map(({ y = 0, height = 1 }) => y + height));
		expect(cells.reduce((area, { width = 8, height = 1 }) => area + width * height, 0)).toBe(
			rows * 8
		);
	});

	it('uses ordinary link cards for every Links row', () => {
		const rows = edited('links').content[0].children!;
		expect(rows).toHaveLength(4);
		for (const row of rows) {
			expect(bridge.leaf(row)?.item.cardType).toBe('link');
			expect(row.content).toMatchObject({ description: expect.stringMatching(/\S/) });
			expect(row.style ?? {}).toEqual({});
		}
	});

	it('keeps each longer page’s section kinds and order in the editor', () => {
		for (const layout of pages) {
			const kinds = edited(layout).content.map(kindOf);
			expect(kinds).toEqual(stored(layout).map(kindOf));
			// Projects uses one Split per print.
			if (layout === 'carousel page') expect(kinds).toEqual(['split', 'split', 'split']);
			else expect(new Set(kinds).size).toBeGreaterThanOrEqual(2);
		}
	});

	it.each(all)('%s holds only unique children it can show and edit', (layout) => {
		const sections: Stored[] = stored(layout);
		const ids = sections.flatMap(({ id, children }) => [
			id,
			...(children ?? []).map((node) => node.id)
		]);
		expect(new Set(ids).size).toBe(ids.length);
		for (const section of sections) {
			const kind = kindOf(section);
			for (const child of section.children ?? []) {
				const type = bridge.leaf(child)?.item.cardType;
				// Website buttons are links, made in the section's own designer.
				if (kind === 'buttons') expect(type).toBe('link');
				else if (FIELDS.includes(kind)) expect(['text', 'image', 'button']).toContain(type);
				// A Card section takes any card; its own picker chooses it.
				else expect(fits(kind === 'card' ? 'grid' : kind, elementOf(type)), type).toBe(true);
			}
		}
	});

	it.each(all)('%s is a valid page record with integer numbers', (layout) => {
		const numbers: number[] = [];
		const json = JSON.stringify(stored(layout), (_, value) => {
			if (typeof value === 'number') numbers.push(value);
			// The preview's media keys stand in for the CIDs an upload returns.
			return value?.$link
				? { $link: 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku' }
				: value;
		});
		expect(numbers.every(Number.isInteger)).toBe(true);
		const page = blankDocument('did:plc:aaaaaaaaaaaaaaaaaaaaaaaa', '3lcqwrgw7yy22').pages[0].value;
		expect(validateRecord({ ...page, sections: JSON.parse(json) })).toEqual([]);
	});

	it.each(all)('%s draws all of its photos', (layout) => {
		for (const isMobile of [false, true]) {
			const body = view(layout)
				.map((node) => draw(node, isMobile))
				.join('');
			expect(body).not.toContain('Card unavailable');
			for (const { content } of stored(layout).flatMap(({ children }) => children ?? [])) {
				const link = (content as { image?: { ref?: { $link: string } } })?.image?.ref?.$link;
				if (link && Object.hasOwn(media, link)) expect(body).toContain(media[link].src);
			}
		}
	});

	it.each(grids)('%s: no overlap, and nothing the editor would move up', (_, section) => {
		const cells = cellsOf(section);
		for (const mobile of [false, true]) {
			expect(hasOverlaps(cells, mobile)).toBe(false);
			for (const item of cells) {
				const { x = 0, width = 8 } = cellOf(item, mobile ? 'default' : 'wide');
				expect(x + width).toBeLessThanOrEqual(8);
			}
			const moved = structuredClone(cells);
			compactItems(moved, mobile);
			expect(moved).toEqual(cells);
		}
	});

	const sheets = simpleSections('collage');
	it.each(sheets)('keeps every piece of $id, each on its own child', (section) => {
		const { pieces } = blockOptions(section);
		const scene = readScene(blockOptions(section), false);
		expect(scene.pieces).toEqual(pieces);
		const slots = scene.pieces.map(({ slot }) => slot).filter((slot) => slot >= 0);
		expect(slots.sort((a, b) => a - b)).toEqual(section.children!.map((_, i) => i));
	});
});
