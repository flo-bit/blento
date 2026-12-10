import { describe, expect, it } from 'vitest';
import type { AnyCardType, PageNode } from '@atmo-dev/kit/page';
import { createCardRegistry } from './registry.ts';

const node = (content: string): PageNode =>
	({ id: 'a', kind: 'leaf', content: { $type: `page.atmo.content#${content}` } }) as PageNode;

const type = (name: string, extra: Partial<AnyCardType> = {}): AnyCardType => ({
	type: name,
	match: (n) =>
		(n.content as { $type?: string } | undefined)?.$type === `page.atmo.content#${name}`,
	level: 'content',
	view: async () => ({ default: (() => {}) as never }),
	read: () => ({}),
	write: () => ({}),
	meta: { name, icon: '' },
	...extra
});

const isEmbed = (n: PageNode) =>
	(n.content as { $type?: string } | undefined)?.$type === 'page.atmo.content#embed';

describe('createCardRegistry', () => {
	it('matches the highest priority, ties to the first registered', () => {
		const embed = type('embed');
		const spotify = type('spotify', { priority: 1, match: isEmbed });
		const second = type('second', { priority: 1, match: isEmbed });
		const cards = createCardRegistry([embed, spotify, second]);
		expect(cards.match(node('embed'))).toEqual({ type: spotify, level: 'content' });
		expect(cards.byType('embed')).toBe(embed);
	});

	it('an unknown node matches nothing and is cell-level', () => {
		const cards = createCardRegistry([type('text')]);
		expect(cards.match(node('tile'))).toEqual({ type: null, level: 'cell' });
	});

	it('refuses a type registered twice', () => {
		expect(() => createCardRegistry([type('text'), type('text')])).toThrow(/twice/);
	});

	it('offers creatable types whose services are there; offer() narrows creation only', () => {
		const link = type('link', {
			create: { blank: () => ({}), fromUrl: (url) => (url.protocol === 'https:' ? {} : null) }
		});
		const gif = type('gif', {
			needs: ['giphy'],
			create: { blank: () => ({}), fromUrl: () => ({ gif: true }), priority: 2 }
		});
		const cards = createCardRegistry([link, gif, type('text')]);
		expect(cards.offered(undefined)).toEqual([link]);
		expect(cards.offered({ giphy: {} })).toEqual([link, gif]);
		expect(cards.fromUrl(new URL('https://example.com'))).toEqual({
			type: gif,
			settings: { gif: true }
		});
		const narrow = cards.offer((t) => t.type !== 'gif');
		expect(narrow.offered({ giphy: {} })).toEqual([link]);
		expect(narrow.fromUrl(new URL('https://example.com'))?.type).toBe(link);
		expect(narrow.match(node('gif')).type).toBe(gif);
	});

	it('csp() is the sorted union', () => {
		const cards = createCardRegistry([
			type('a', { csp: { frame: ['https://b.example', 'https://a.example'] } }),
			type('b', { csp: { frame: ['https://a.example'], img: ['https://i.example'] } })
		]);
		expect(cards.csp()).toEqual({
			frame: ['https://a.example', 'https://b.example'],
			img: ['https://i.example'],
			media: [],
			connect: []
		});
	});
});
