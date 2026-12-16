import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { validateRecord } from '@atmo-dev/kit/page';
import { blankDocument, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import {
	coreOf,
	createBoard,
	home,
	isBoard,
	isLight,
	OPENING_ROWS,
	repeats,
	viewOf
} from '#lib/page/board.ts';
import { bridgeCards } from '#lib/page/bridge/cards.ts';
import { PAGE_HOST } from '#lib/page/context.ts';
import { kindOf } from '#lib/page-editor/document.ts';
import { elementOf, fits } from '#lib/page-editor/registry.ts';
import Section from '#lib/atmo/view/Section.svelte';
import { pageSections } from '#lib/page/layout.ts';
import { createCardRegistry } from '#lib/page/registry.ts';
import { canvasSections } from './CanvasDeck.ts';
import { copy, did, GITHUB, photoUrl, todo } from './preview-content.ts';

vi.mock('$app/state', () => ({ page: { url: new URL('https://atmo.page/'), data: {} } }));

const bridge = bridgeCards({
	did,
	todo,
	platformHex: () => undefined,
	detectPlatform: () => null,
	view: () => import('#lib/atmo/view/Bridged.svelte')
});
const [section] = canvasSections('https://atmo.page');
const children = section.children!;

describe('the homepage board', () => {
	it('is one Cards grid, marked as a board', () => {
		expect(canvasSections('https://atmo.page')).toHaveLength(1);
		expect(kindOf(section)).toBe('grid');
		expect(isBoard(section)).toBe(true);
	});

	it('holds unique cards the editor can add, none of them heavy', () => {
		expect(new Set(children.map(({ id }) => id)).size).toBe(children.length);
		for (const node of children) {
			const leaf = bridge.leaf(node)!;
			expect(fits('grid', elementOf(leaf.item.cardType)), node.id).toBe(true);
			expect(isLight(leaf), node.id).toBe(true);
		}
	});

	const leaves = children.map((node) => bridge.leaf(node)!);
	const board = createBoard(leaves);
	const opening = (width: number, height: number) => {
		const size = { width, height };
		return board(viewOf(home(size, coreOf(leaves)), size));
	};

	it('uses only photos for repetition, with no drawings or instructions in the starter', () => {
		expect(children.length).toBeLessThan(23);
		expect(leaves.filter(repeats).length).toBeGreaterThan(0);
		for (const leaf of leaves) {
			expect(leaf.item.cardType).not.toBe('draw');
			expect(repeats(leaf)).toBe(leaf.item.cardType === 'image');
		}
		expect(leaves.filter(({ item }) => item.cardType === 'text').map(({ id }) => id)).toEqual([
			'preview-name',
			'preview-about'
		]);
	});

	it('opens on Osaka and its live local time even on a small phone', () => {
		const cards = opening(320, 568);
		expect(cards.map(({ id }) => id)).toEqual(
			expect.arrayContaining([
				'preview-name',
				'preview-about',
				'preview-enter',
				'preview-city',
				'preview-clock'
			])
		);
		expect(cards.find(({ id }) => id === 'preview-clock')?.card.item.cardData).toMatchObject({
			timezone: 'Asia/Tokyo'
		});
	});

	it.each([
		[1360, 840],
		[1440, 900],
		[1680, 1050]
	])('opens without duplicate photos at %i × %i', (width, height) => {
		const cards = opening(width, height);
		expect(new Set(cards.map(({ card }) => card.id)).size).toBe(cards.length);
		expect(cards.map(({ id }) => id)).toEqual(
			expect.arrayContaining(['preview-github', 'preview-bluesky', 'preview-apps', 'preview-music'])
		);
	});

	it('is a valid page record with integer numbers', () => {
		const numbers: number[] = [];
		const json = JSON.stringify([section], (_, value) => {
			if (typeof value === 'number') numbers.push(value);
			return value?.$link
				? { $link: 'bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku' }
				: value;
		});
		expect(numbers.every(Number.isInteger)).toBe(true);
		const page = blankDocument(
			new FakeRepo('did:plc:aaaaaaaaaaaaaaaaaaaaaaaa').did,
			'3lcqwrgw7yy22'
		).pages[0].value;
		expect(validateRecord({ ...page, sections: JSON.parse(json) })).toEqual([]);
	});

	it.each(['default', 'wide'] as const)('has whole, separate cells (%s)', (arrangement) => {
		const taken = new Set<string>();
		for (const { placement } of children) {
			const cell = (placement as unknown as Record<string, Record<string, number>>)[arrangement];
			expect(cell.x + cell.width).toBeLessThanOrEqual(8);
			if (arrangement === 'wide' && cell.y < OPENING_ROWS)
				expect(cell.y + cell.height).toBeLessThanOrEqual(OPENING_ROWS);
			for (let x = cell.x; x < cell.x + cell.width; x++)
				for (let y = cell.y; y < cell.y + cell.height; y++) {
					expect(taken.has(`${x},${y}`)).toBe(false);
					taken.add(`${x},${y}`);
				}
		}
	});

	it('says what atmo.page is before any script runs', () => {
		const blobUrl = (_: string, blob: { ref: { $link: string } }) =>
			photoUrl('https://atmo.page', blob.ref.$link);
		const context = new Map([[PAGE_HOST, { did, blobUrl }]]);
		const [node] = pageSections([section] as never, {
			cards: createCardRegistry(bridge.types),
			leaf: bridge.leaf,
			fallback: bridge.leaf
		});
		const { body } = render(Section, { props: { node: node as never, isMobile: false }, context });
		for (const part of [
			copy.name,
			copy.what,
			'/edit/try',
			GITHUB,
			'https://bsky.app/',
			'https://teal.fm/',
			'https://apps.atmo.tools/',
			'https://atproto.com/'
		])
			expect(body).toContain(part);
		expect(body.match(/\/edit\/try/g)).toHaveLength(1);
		expect(body).not.toContain('Card unavailable');
		const ids = [...body.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
		expect(new Set(ids).size).toBe(ids.length);
	});
});
