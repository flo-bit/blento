import { describe, expect, it } from 'vitest';
import type { CardDefinition } from '#lib/cards/types.ts';
import { groupCards, previewFor, usageRank } from './catalog';

const card = (type: string, group?: string) =>
	({ type, name: type, groups: group ? [group] : undefined }) as CardDefinition;

const cards = [
	card('tetris', 'Games'),
	card('lastfmTopAlbums', 'Media'),
	card('spotify-list-embed', 'Media'),
	card('gif', 'Media'),
	card('guestbook', 'Social'),
	card('brand-new-card', 'Social'),
	card('clock', 'Utilities'),
	card('timer'),
	...['text', 'link', 'image', 'section', 'bigsocial', 'mapLocation'].map((t) => card(t, 'Core')),
	...['publicationList', 'latestPost', 'blueskyFeed', 'githubProfile'].map((t) =>
		card(t, 'Social')
	),
	...['fluid-text', 'dino-game'].map((t) => card(t, 'Visual'))
];

describe('the add-card catalog', () => {
	const groups = groupCards(cards);
	const types = (name: string) => groups.find((g) => g.name === name)?.cards.map((c) => c.type);

	it('puts the most used cards first, most used of all on top', () => {
		expect(groups[0].name).toBe('Popular');
		expect(types('Popular')).toHaveLength(12);
		expect(types('Popular')?.slice(0, 4)).toEqual(['link', 'image', 'text', 'section']);
	});

	it('lists every card with a group exactly once', () => {
		const all = groups.flatMap((g) => g.cards.map((c) => c.type));
		expect(all.toSorted()).toEqual(
			cards
				.filter((c) => c.groups)
				.map((c) => c.type)
				.toSorted()
		);
		expect(all).not.toContain('timer');
	});

	it('gives music its own group and collects the small groups', () => {
		expect(types('Music')).toEqual(['spotify-list-embed', 'lastfmTopAlbums']);
		expect(types('Media')).toEqual(['gif']);
		expect(types('More')).toEqual(['clock', 'tetris']);
	});

	it('sorts a card without usage data last and draws its icon', () => {
		expect(types('Social')).toEqual(['guestbook', 'brand-new-card']);
		expect(usageRank('brand-new-card')).toBeGreaterThan(usageRank('guestbook'));
		expect(previewFor('brand-new-card')).toEqual({ kind: 'icon' });
		expect(previewFor('link').kind).toBe('link');
	});

	it('leaves out a group that has no cards', () => {
		expect(groupCards([card('link', 'Core')]).map((g) => g.name)).toEqual(['Popular']);
	});
});
