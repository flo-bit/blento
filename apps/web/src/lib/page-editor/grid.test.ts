import { describe, expect, it } from 'vitest';
import {
	FakeRepo,
	childrenOf,
	cellsOf,
	editedOnOf,
	type PageDocument
} from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import { readNode, type AnyNode } from '#lib/page/bridge/item.ts';
import { cellOf, openEditor, sectionsOf } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import {
	boundsOf,
	dropOf,
	nudged,
	presetsFor,
	resized,
	risen,
	type Hysteresis
} from './canvas/rules.ts';
import { freeCell } from './compose.ts';

const did = 'did:plc:fixture';
const cell = (x: number, y: number, width: number, height: number) => ({ x, y, width, height });
const leaf = (id: string, wide: ReturnType<typeof cell>, extra: Record<string, unknown> = {}) => ({
	id,
	kind: 'leaf',
	content: { $type: 'page.atmo.content#text', text: id, format: 'markdown' },
	placement: {
		$type: 'page.atmo.placement#gridCell',
		default: { x: wide.x * 2 > 4 ? 4 : 0, y: wide.y * 2, width: 8, height: wide.height * 2 },
		wide
	},
	...extra
});

function docWith(children: unknown[]): PageDocument {
	return {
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
				cid: 'bafypage',
				value: {
					$type: 'page.atmo.page',
					site: `at://${did}/page.atmo.site/self`,
					path: '/',
					sections: [
						{
							id: 'grid',
							kind: 'container',
							preset: 'grid',
							layout: {
								$type: 'page.atmo.layout#grid',
								default: { columns: 8 },
								wide: { columns: 8 },
								rows: 'square'
							},
							children
						}
					]
				} as PageDocument['pages'][number]['value']
			}
		],
		tasks: [],
		deleted: []
	};
}

const memory = (): Hysteresis => ({ target: null, placement: null });

describe('where a dragged card lands (the current editors’ rules)', () => {
	const a = { id: 'a', cell: cell(0, 0, 2, 2) };
	const b = { id: 'b', cell: cell(2, 0, 2, 2) };
	const wide = { id: 'w', cell: cell(0, 2, 4, 2) };

	it('snaps x to column pairs', () => {
		expect(dropOf(a, { x: 5.4, y: 6 }, [a], false, memory())).toMatchObject({ x: 4, y: 6 });
		expect(dropOf(a, { x: 0.6, y: 6 }, [a], false, memory())).toMatchObject({ x: 0 });
	});

	it('snaps y to row pairs on the phone', () => {
		expect(dropOf(a, { x: 0, y: 3 }, [a], true, memory()).y).toBe(2);
	});

	it('swaps with a card of its size on its row', () => {
		expect(dropOf(a, { x: 2, y: 0 }, [a, b, wide], false, memory())).toEqual({
			x: 2,
			y: 0,
			swap: 'b',
			placement: null
		});
	});

	it('goes above a card when dragged up, below when dragged down past its middle', () => {
		const low = { id: 'low', cell: cell(0, 4, 2, 2) };
		expect(dropOf(low, { x: 0, y: 2 }, [a, wide, low], false, memory())).toMatchObject({
			y: 2,
			placement: 'above'
		});
		expect(dropOf(a, { x: 0, y: 2.4 }, [a, wide], false, memory())).toMatchObject({
			y: 4,
			placement: 'below'
		});
	});
});

describe('resizing and keys', () => {
	it('snaps widths to pairs and keeps the type’s limits', () => {
		const bounds = boundsOf(undefined, false);
		expect(resized(cell(0, 0, 2, 2), 0.4, 0, bounds, false).width).toBe(2);
		expect(resized(cell(0, 0, 2, 2), 1.2, 0, bounds, false).width).toBe(4);
		expect(resized(cell(0, 0, 2, 2), -3, -3, bounds, false)).toMatchObject({ width: 2, height: 2 });
		expect(resized(cell(0, 0, 2, 2), 0, 20, bounds, false).height).toBe(6);
		expect(resized(cell(6, 0, 2, 2), 4, 0, bounds, false)).toMatchObject({ x: 2, width: 6 });
		// Phone: widths in fours, twice the minimum.
		const phone = boundsOf(undefined, true);
		expect(resized(cell(0, 0, 4, 4), 1.4, 0, phone, true).width).toBe(4);
		expect(resized(cell(0, 0, 4, 4), 2.1, 0, phone, true).width).toBe(8);
		expect(resized(cell(0, 0, 4, 4), 0, -3, phone, true).height).toBe(4);
	});

	it('arrow keys move by a column pair and resize by one', () => {
		const bounds = boundsOf(undefined, false);
		expect(nudged(cell(0, 0, 2, 2), 1, 0, false, bounds, false)).toEqual(cell(2, 0, 2, 2));
		expect(nudged(cell(6, 0, 2, 2), 1, 0, false, bounds, false)).toEqual(cell(6, 0, 2, 2));
		expect(nudged(cell(0, 0, 2, 2), 1, 1, true, bounds, false)).toEqual(cell(0, 0, 4, 3));
	});

	it('offers only the presets a type allows', () => {
		expect(presetsFor(undefined, false).map((size) => size.label)).toEqual([
			'Small',
			'Wide',
			'Tall',
			'Large'
		]);
		expect(presetsFor(undefined, true)[3]).toMatchObject({ width: 8, height: 8 });
		expect(presetsFor({ minW: 8, maxH: 1, canResize: false }, false)).toEqual([]);
		expect(presetsFor({ minH: 3 }, false).map((size) => size.label)).toEqual(['Tall', 'Large']);
	});
});

describe('the card colour, through the core', () => {
	const open = () => {
		const doc = docWith([leaf('a', cell(0, 0, 2, 2))]);
		const ed = new EditorState(openEditor(new FakeRepo(did).host(), doc), async () => doc);
		const node = () => childrenOf(sectionsOf(ed.page)[0])[0] as PageNode;
		const shown = () =>
			readNode(node() as unknown as AnyNode, {
				did,
				todo: [],
				platformHex: () => undefined,
				detectPlatform: () => null
			})!.leaf.item.color;
		return { ed, node, shown };
	};

	it('stores a palette colour as an accent surface with that colour, as the old editors did', () => {
		const { ed, node, shown } = open();
		ed.setCardColor(node(), 'emerald');
		expect(node().style).toMatchObject({
			surface: 'accent',
			color: { name: 'emerald', r: 0, g: 188, b: 125 }
		});
		expect(shown()).toBe('emerald');
		ed.setCardColor(node(), 'transparent');
		expect(node().style).toEqual({ surface: 'transparent' });
		expect(shown()).toBe('transparent');
		ed.undo();
		expect(shown()).toBe('emerald');
	});

	it('a caption is the node’s label, through setStyle', () => {
		const { ed, node } = open();
		ed.setLabel(node(), 'Berlin');
		expect(node().label).toBe('Berlin');
		ed.setLabel(node(), '');
		expect(node().label).toBeUndefined();
	});

	it('a drag-sized cell goes through setCell: one undo step', () => {
		const { ed, node } = open();
		ed.place(node(), cell(2, 0, 4, 2));
		expect(cellOf(node(), 'wide')).toEqual(cell(2, 0, 4, 2));
		ed.undo();
		expect(cellOf(node(), 'wide')).toEqual(cell(0, 0, 2, 2));
	});
});

describe('where a card dragged in from Add lands', () => {
	const type = {
		size: { default: { width: 8, height: 4 }, wide: { default: { width: 4, height: 2 } } }
	};
	const grid = (...cells: ReturnType<typeof cell>[]) =>
		sectionsOf(docWith(cells.map((at, i) => leaf(`c${i}`, at))).pages[0])[0];
	const drop = (
		section: PageNode,
		x: number,
		y: number,
		arrangement: 'wide' | 'default' = 'wide'
	) => freeCell({ type } as Parameters<typeof freeCell>[0], section, arrangement, { x, y });

	it('uses the place under the pointer, on column pairs', () => {
		expect(drop(grid(), 6.1, 1.2)).toEqual(cell(4, 0, 4, 2));
		expect(drop(grid(), 3.4, 5)).toEqual(cell(2, 4, 4, 2));
		expect(drop(grid(cell(0, 0, 4, 2)), 6, 1)).toEqual(cell(4, 0, 4, 2));
	});

	it('takes the nearest free place when the pointer is over a card, never the first one', () => {
		const section = grid(cell(4, 0, 4, 2));
		// Over the lower half of the card: straight below it, not the free place at the far left.
		expect(drop(section, 6, 1.4)).toEqual(cell(4, 2, 4, 2));
		// Over its left edge: beside it.
		expect(drop(section, 3.2, 0.8)).toEqual(cell(0, 0, 4, 2));
		// A full row: below, in the pointer's columns.
		expect(drop(grid(cell(0, 0, 4, 2), cell(4, 0, 4, 2)), 6, 0.5)).toEqual(cell(4, 2, 4, 2));
	});

	it('leaves every other card where it is, and snaps to row pairs on a phone', () => {
		const section = grid(cell(0, 0, 4, 2), cell(4, 0, 4, 2), cell(0, 2, 8, 2));
		const before = JSON.stringify(section);
		const at = drop(section, 4, 3);
		expect(at.y).toBeGreaterThanOrEqual(4);
		expect(JSON.stringify(section)).toBe(before);
		expect(drop(grid(), 4, 5.4, 'default')).toEqual(cell(0, 4, 8, 4));
	});
});

describe('deleting a Grid card closes the gap under it', () => {
	const at = (cells: Record<string, ReturnType<typeof cell>>) =>
		Object.entries(cells).map(([id, c]) => ({ id, cell: c }));
	const moved = (cards: ReturnType<typeof at>, gone: ReturnType<typeof cell>) =>
		Object.fromEntries(risen(cards, gone).map((card) => [card.id, card.cell]));

	it('raises the cards below, and the cards below those, by the room that opened', () => {
		const cards = at({ b: cell(0, 2, 4, 2), c: cell(0, 4, 4, 2), other: cell(4, 0, 4, 2) });
		expect(moved(cards, cell(0, 0, 4, 2))).toEqual({ b: cell(0, 0, 4, 2), c: cell(0, 2, 4, 2) });
	});

	it('never moves sideways, other columns, or cards above', () => {
		const cards = at({ above: cell(0, 0, 2, 2), right: cell(4, 4, 4, 2), under: cell(0, 4, 2, 2) });
		expect(moved(cards, cell(0, 2, 2, 2))).toEqual({ under: cell(0, 2, 2, 2) });
	});

	it('keeps a wide card under a neighbour that still holds it up', () => {
		// The wide card spans both columns: the card left in the right column keeps it down.
		const cards = at({ right: cell(4, 0, 4, 2), wide: cell(0, 2, 8, 2), last: cell(0, 4, 4, 2) });
		expect(moved(cards, cell(0, 0, 4, 2))).toEqual({});
		// A shorter neighbour lets it rise only as far as that neighbour.
		const mixed = at({ right: cell(4, 0, 4, 1), wide: cell(0, 4, 8, 2), last: cell(0, 6, 2, 2) });
		expect(moved(mixed, cell(0, 0, 4, 4))).toEqual({
			wide: cell(0, 1, 8, 2),
			last: cell(0, 3, 2, 2)
		});
	});

	it('keeps gaps that were already there', () => {
		// A deliberate empty row between the deleted card and the next one stays one row.
		const cards = at({ far: cell(0, 5, 4, 2), spacer: cell(4, 2, 4, 2), below: cell(4, 6, 4, 2) });
		expect(moved(cards, cell(0, 0, 4, 2))).toEqual({ far: cell(0, 3, 4, 2) });
		expect(moved(cards, cell(4, 0, 4, 1))).toEqual({
			spacer: cell(4, 1, 4, 2),
			below: cell(4, 5, 4, 2)
		});
	});

	const open = (children: unknown[]) => {
		const doc = docWith(children);
		const ed = new EditorState(openEditor(new FakeRepo(did).host(), doc), async () => doc);
		const cells = (arrangement: 'wide' | 'default' = 'wide') =>
			Object.fromEntries(
				childrenOf(sectionsOf(ed.page)[0]).map((node) => [
					node.id,
					cellOf(node as PageNode, arrangement)
				])
			);
		return { ed, cells, section: () => JSON.stringify(sectionsOf(ed.page)[0]) };
	};

	function dropLink(ed: EditorState, x: number) {
		ed.beginAdd('local', ed.section);
		ed.insertion = {
			...ed.insertion!,
			drop: { page: ed.open, section: 'grid', point: { x, y: 1 } }
		};
		const result = ed.addFromUrl('https://example.org');
		ed.endAdd();
		if (!result || 'error' in result) throw Error('Drop failed');
		return result.id;
	}

	it.each(['wide', 'default'] as const)(
		'mirrors out-of-order %s drops without moving the target',
		(active) => {
			const { ed, cells, section } = open([]);
			ed.arrangement = active;
			const other = active === 'wide' ? 'default' : 'wide';
			const a = dropLink(ed, 6);
			const before = section();
			const b = dropLink(ed, 1);
			expect(cells(active)[a].x).toBe(4);
			expect(cells(active)[b].x).toBe(0);
			expect(cells(other)[b].x).toBe(0);
			expect(editedOnOf(cellsOf(ed.section!))).not.toBe(3);
			ed.undo();
			expect(section()).toBe(before);
			ed.redo();
			ed.remove(a);
			expect(cells(other)[b]).toMatchObject({ x: 0, y: 0 });
		}
	);

	it('preserves independent cells on drop', () => {
		const { ed, cells } = open([leaf('a', cell(4, 3, 2, 2))]);
		expect(editedOnOf(cellsOf(ed.section!))).toBe(3);
		const before = cells('default').a;
		dropLink(ed, 1);
		expect(cells('default').a).toEqual(before);
	});

	const both = (id: string, wide: ReturnType<typeof cell>, phoneY: number) =>
		leaf(id, wide, {
			placement: {
				$type: 'page.atmo.placement#gridCell',
				default: cell(0, phoneY, 8, wide.height * 2),
				wide
			}
		});
	const after = {
		b: cell(0, 0, 4, 2),
		c: cell(0, 2, 4, 2),
		d: cell(4, 0, 4, 2),
		e: cell(4, 4, 4, 2)
	};

	it('is one edit: Undo restores the exact layout and Redo closes the gap again', () => {
		// The phone arrangement follows the desktop one (reading order), as a new grid does.
		const { ed, cells, section } = open([
			both('a', cell(0, 0, 4, 2), 0),
			both('b', cell(0, 2, 4, 2), 8),
			both('c', cell(0, 4, 4, 2), 12),
			both('d', cell(4, 0, 4, 2), 4),
			both('e', cell(4, 4, 4, 2), 16)
		]);
		const before = section();
		ed.remove('a');
		expect(cells()).toEqual(after);
		expect(cells('default')).toEqual({
			b: cell(0, 0, 8, 4),
			d: cell(0, 4, 8, 4),
			c: cell(0, 8, 8, 4),
			e: cell(0, 12, 8, 4)
		});
		ed.undo();
		expect(section()).toBe(before);
		ed.redo();
		expect(cells()).toEqual(after);
		ed.undo();
		expect(section()).toBe(before);
	});

	it('closes each arrangement on its own when the phone layout was arranged by hand', () => {
		const { ed, cells, section } = open([
			both('a', cell(0, 0, 4, 2), 12),
			both('b', cell(0, 2, 4, 2), 16),
			both('c', cell(0, 4, 4, 2), 0),
			both('d', cell(4, 0, 4, 2), 6),
			both('e', cell(4, 4, 4, 2), 22)
		]);
		const before = section();
		ed.remove('a');
		expect(cells()).toEqual(after);
		// Only what was under it on the phone rises, by its height; the gaps at 4 and 10 stay.
		expect(cells('default')).toEqual({
			c: cell(0, 0, 8, 4),
			d: cell(0, 6, 8, 4),
			b: cell(0, 12, 8, 4),
			e: cell(0, 18, 8, 4)
		});
		ed.undo();
		expect(section()).toBe(before);
	});

	it('changes nothing else when no card sits under the deleted one', () => {
		const { ed, cells } = open([leaf('a', cell(0, 0, 4, 2)), leaf('b', cell(4, 2, 4, 2))]);
		ed.remove('a');
		expect(cells()).toEqual({ b: cell(4, 2, 4, 2) });
	});
});
