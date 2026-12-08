import { describe, expect, it } from 'vitest';
import type { Item, SectionRecord } from '#lib/types.ts';
import { buildGraph, nodesToItems, recordToNode } from './graph.ts';

const grid: SectionRecord = { id: 's', sectionType: 'grid', page: 'p', index: 0, sectionData: {} };

const card = (fields: Partial<Item>): Item => ({
	id: 'c',
	cardType: 'text',
	sectionId: 's',
	x: 0,
	y: 0,
	w: 2,
	h: 2,
	mobileX: 0,
	mobileY: 0,
	mobileW: 4,
	mobileH: 2,
	cardData: {},
	version: 2,
	...fields
});

describe('the legacy editor’s node graph', () => {
	it('keeps coordinates as stored, even on cards without a version', () => {
		const leaf = buildGraph([grid], [card({ x: 3, y: 5, version: undefined })], 'p').find(
			(node) => node.kind === 'leaf'
		)!;
		expect(leaf.layout).toMatchObject({ x: 3, y: 5 });
	});

	it('gives back the sections and cards it was built from', () => {
		const cards = [
			card({ id: 'c1', cardType: 'link', color: 'rose', cardData: { url: 'https://a.example' } }),
			card({ id: 'c2', x: 2, mobileY: 2 })
		];
		const view = nodesToItems(buildGraph([grid], cards, 'p', { order: 'input' }));
		expect(view.sections).toEqual([
			{ id: 's', sectionType: 'grid', page: 'p', index: 0, sectionData: {}, version: 1 }
		]);
		expect(view.cards.map((c) => c.id)).toEqual(['c1', 'c2']);
		expect(view.cards[0]).toMatchObject({ cardType: 'link', sectionId: 's', color: 'rose' });
		expect(view.cards[0].cardData).toEqual({ url: 'https://a.example' });
	});

	it('puts cards without a section into a grid it adds', () => {
		const view = nodesToItems(buildGraph([], [card({ sectionId: undefined })], 'p'));
		expect(view.sections).toHaveLength(1);
		expect(view.sections[0].sectionType).toBe('grid');
		expect(view.cards[0].sectionId).toBe(view.sections[0].id);
	});

	it('reads a stored app.blento.node record', () => {
		const node = recordToNode('n1', {
			$type: 'app.blento.node',
			kind: 'leaf',
			parent: 's',
			rank: 'a0',
			page: 'blento.self',
			content: { $type: 'app.blento.defs#card', cardType: 'text', text: 'Hi' },
			layout: { $type: 'app.blento.defs#gridCell', x: 0, y: 0, w: 2, h: 2 },
			version: 1
		});
		const [item] = nodesToItems([node]).cards;
		expect(item).toMatchObject({ id: 'n1', cardType: 'text', sectionId: 's', w: 2 });
		expect(item.cardData).toEqual({ text: 'Hi' });
	});
});
