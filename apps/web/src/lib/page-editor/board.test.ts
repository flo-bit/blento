import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { FakeRepo, childrenOf, type PageDocument } from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import Section from '#lib/atmo/view/Section.svelte';
import { isBoard } from '#lib/page/board.ts';
import { readNode, type AnyNode } from '#lib/page/bridge/item.ts';
import { PAGE_HOST } from '#lib/page/context.ts';
import { pageSections } from '#lib/page/layout.ts';
import { createCardRegistry } from '#lib/page/registry.ts';
import type { Grid } from '#lib/page/types.ts';
import Preview from './canvas/Preview.svelte';
import { cellOf, kindOf, openEditor, sectionsOf } from './document.ts';
import { EditorState } from './editor.svelte.ts';

vi.mock('$app/state', () => ({ page: { url: new URL('https://atmo.page/'), data: {} } }));

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const cell = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
const text = (id: string, y: number): PageNode => ({
	id,
	kind: 'leaf',
	content: { $type: 'page.atmo.content#text', text: `Words of ${id}`, format: 'markdown' },
	placement: {
		$type: 'page.atmo.placement#gridCell',
		default: cell(0, y * 2, 8, 4),
		wide: cell(0, y, 4, 2)
	} as PageNode['placement']
});
const grid = (id: string, children: PageNode[]): PageNode => ({
	id,
	kind: 'container',
	preset: 'grid',
	layout: {
		$type: 'page.atmo.layout#grid',
		default: { columns: 8 },
		wide: { columns: 8 },
		rows: 'square'
	} as PageNode['layout'],
	style: { section: { width: 'wide' }, future: { version: 3 } } as PageNode['style'],
	children
});
const docOf = (sections: unknown[], cid = 'bafypage'): PageDocument => ({
	did,
	origin: 'stored',
	site: {
		cid: 'bafysite',
		value: {
			$type: 'page.atmo.site',
			home: `at://${did}/page.atmo.page/3kpage`
		} as PageDocument['site']['value']
	},
	pages: [
		{
			rkey: '3kpage',
			cid,
			value: {
				$type: 'page.atmo.page',
				site: `at://${did}/page.atmo.site/self`,
				path: '/',
				sections
			} as PageDocument['pages'][number]['value']
		}
	],
	tasks: [],
	deleted: []
});
const ctx = { did, todo: [], platformHex: () => undefined, detectPlatform: () => null };
const leafOf = (node: PageNode) => readNode(node as unknown as AnyNode, ctx as never)?.leaf ?? null;
const published = (sections: PageNode[]) =>
	pageSections(sections as never, {
		cards: createCardRegistry([]),
		leaf: leafOf,
		fallback: leafOf
	});
const context = new Map([[PAGE_HOST, { did, blobUrl: () => undefined }]]);
const draw = (node: unknown) =>
	render(Section, { props: { node: node as never, isMobile: false }, context }).body;

/** An editor on a repository that holds the document, and the saved page read back from it. */
async function edited(sections: PageNode[]) {
	const repo = new FakeRepo(did);
	const doc = docOf(sections);
	doc.site.cid = repo.seed('page.atmo.site', 'self', doc.site.value as never);
	doc.pages[0].cid = repo.seed('page.atmo.page', '3kpage', doc.pages[0].value as never);
	const ed = new EditorState(openEditor(repo.host(), doc), async () => doc);
	const stored = async () => {
		const record = (await repo.host().repo.getRecord(did, 'page.atmo.page', '3kpage'))!;
		return sectionsOf({ rkey: '3kpage', cid: 'x', value: record.value } as never);
	};
	return { ed, stored };
}

describe('a Cards grid as an endless board', () => {
	it('is switched on, edited, saved, opened again and switched off without loss', async () => {
		const { ed, stored } = await edited([grid('cards', [text('a', 0), text('b', 2)])]);
		const before = structuredClone(ed.content[0]);

		ed.setBoard(ed.content[0], true);
		expect(isBoard(ed.content[0])).toBe(true);
		// Every tool of a grid still sees a grid.
		expect(kindOf(ed.content[0])).toBe('grid');
		ed.undo();
		expect(ed.content[0]).toEqual(before);
		ed.setBoard(ed.content[0], true);

		ed.setText(childrenOf(ed.content[0])[0], 'New words');
		ed.setCell('b', cell(4, 0, 2, 3));
		ed.setSectionLook(ed.content[0], { width: 'full' });
		expect(isBoard(ed.content[0])).toBe(true);
		await ed.core.save();

		const [saved] = await stored();
		expect(saved.style).toEqual({
			section: { width: 'full' },
			future: { version: 3 },
			board: { version: 1 }
		});
		expect((saved.children![0].content as { text: string }).text).toBe('New words');
		expect(cellOf(saved.children![1], 'wide')).toEqual(cell(4, 0, 2, 3));

		const again = await edited([saved]);
		expect(again.ed.content[0]).toEqual(saved);
		const board = draw(published([saved])[0]);
		expect(board).toContain('data-board');
		expect(board).toContain('New words');

		again.ed.setBoard(again.ed.content[0], false);
		await again.ed.core.save();
		const [off] = await again.stored();
		expect(off).toEqual({
			...saved,
			style: { section: { width: 'full' }, future: { version: 3 } }
		});
	});

	it('keeps the mark on a copy, and through another layout and back', async () => {
		const { ed } = await edited([grid('cards', [text('a', 0)])]);
		ed.setBoard(ed.content[0], true);
		const id = ed.transferSection(ed.content[0]);
		expect(isBoard(ed.content.find((node) => node.id === id)!)).toBe(true);
		ed.setLayout(ed.content[0], 'links');
		expect(isBoard(ed.content[0])).toBe(false);
		expect(draw(published(ed.content)[0])).not.toContain('data-board');
		ed.setLayout(ed.content[0], 'grid');
		expect(isBoard(ed.content[0])).toBe(true);
	});

	it('looks the same in the editor’s Preview as published', () => {
		const section = { ...grid('cards', [text('a', 0), text('b', 2)]) };
		section.style = { ...section.style, board: { version: 1 } } as PageNode['style'];
		const leaves = new Map(section.children!.map((node) => [node.id, leafOf(node)]));
		const preview = render(Preview, { props: { section, leaves, phone: false }, context }).body;
		const places = (body: string) => body.match(/class="place[^>]*>/g);
		expect(places(preview)!.length).toBeGreaterThan(2);
		expect(places(preview)).toEqual(places(draw(published([section])[0])));
	});

	it('leaves a grid without the mark exactly as it was', () => {
		const plain = grid('cards', [text('a', 0)]);
		const [view] = published([plain]) as Grid[];
		expect(view).not.toHaveProperty('board');
		expect(draw(view)).not.toContain('data-board');
		const unknown = { ...plain, style: { ...plain.style, board: { version: 9 } } as never };
		expect(draw(published([unknown])[0])).toBe(draw(view));
	});
});
