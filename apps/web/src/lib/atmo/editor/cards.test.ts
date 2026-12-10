import { describe, expect, it } from 'vitest';
import { cardNode } from '@blento/legacy-migrate';
import { AllCardDefinitions } from '#lib/cards/index.ts';
import { createEmptyCard } from '#lib/helpers/items.ts';
import { toLeaf, type AnyNode, type ItemContext } from '#lib/page/bridge/item.ts';
import { isOffered, NOT_OFFERED } from './cards.ts';
import { PageCards } from './document.svelte.ts';
import { isCreatable } from '#lib/page/bridge/kinds.ts';
import { emptyDoc, ensureGrid } from './tree.ts';

const did = 'did:plc:alice';

/** What each offered card needs before it can be stored; the rest work from `createNew`. */
const samples: Record<string, object> = {
	image: {
		image: {
			$type: 'blob',
			ref: { $link: 'bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy' },
			mimeType: 'image/png',
			size: 3
		}
	},
	video: {
		video: {
			$type: 'blob',
			ref: { $link: 'bafkreigh2akiscaildcqabsyg3dfr6chu3fgpregiymsck7e7aqa4s52zy' },
			mimeType: 'video/mp4',
			size: 3
		}
	},
	link: { href: 'https://example.com/', title: 'Example' },
	button: { href: 'https://example.com/', text: 'Go' },
	bigsocial: { platform: 'github', href: 'https://github.com/a' },
	youtubeVideo: { youtubeId: 'dQw4w9WgXcQ', href: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' },
	blueskyPost: { uri: `at://${did}/app.bsky.feed.post/3k`, href: 'https://bsky.app/x' },
	livestreamEmbed: { href: 'https://stream.place/embed/alice.test' },
	mapLocation: { lat: '52.5', lon: '13.4', zoom: 11 },
	blueskyMedia: { image: { fullsize: 'https://cdn.bsky.app/img/feed_fullsize/plain/a/b@jpeg' } },
	githubProfile: { user: 'ada', href: 'https://github.com/ada' },
	gif: { url: 'https://media.giphy.com/media/abc123/giphy.mp4' },
	'grain-gallery': { galleryUri: `at://${did}/social.grain.gallery/3k` },
	rssFeed: { href: 'https://example.com/feed.xml' },
	event: { uri: `at://${did}/community.lexicon.calendar.event/3k` },
	vcard: { vcard: 'BEGIN:VCARD\nFN:Ada\nEND:VCARD', displayName: 'Ada' },
	countdown: { targetDate: '2027-01-01T00:00:00.000Z' },
	'spotify-list-embed': {
		spotifyType: 'album',
		spotifyId: 'abc',
		href: 'https://open.spotify.com/album/abc'
	},
	'apple-music-embed': {
		appleMusicStorefront: 'us',
		appleMusicType: 'album',
		appleMusicId: '123',
		href: 'https://music.apple.com/us/album/123'
	},
	'soundcloud-embed': { href: 'https://soundcloud.com/a/b' },
	'bandcamp-embed': { href: 'https://a.bandcamp.com/album/b' },
	friends: { friends: ['did:plc:bob'] },
	githubContributors: { owner: 'a', repo: 'b' },
	listenbrainzRecentListens: { username: 'ada' },
	listenbrainzNowPlaying: { username: 'ada' },
	'plyr-fm': { href: 'https://plyr.fm/embed/track/12' },
	'plyr-fm-collection': { href: 'https://plyr.fm/embed/playlist/ab-12' },
	sembleCollection: { handle: 'did:plc:bob', collectionRkey: '3k' },
	guestbook: { uri: `at://${did}/app.bsky.feed.post/3k`, href: 'https://bsky.app/x' }
};

const ctx = (todo: ItemContext['todo']): ItemContext => ({
	did,
	todo,
	platformHex: (platform) => ({ github: '181717', germ: '7EE35A' })[platform],
	detectPlatform: () => null
});

describe('cards the editor offers', () => {
	const offered = AllCardDefinitions.filter((def) => isOffered(def.type));

	it.each(offered.map((def) => [def.type, def] as const))(
		'%s is stored and read back as the same card',
		(type, def) => {
			const item = createEmptyCard('blento.self', 'grid');
			item.cardType = type;
			def.createNew?.(item);
			item.cardData = { ...item.cardData, ...samples[type] };
			const { node, todo } = cardNode(item, { did });
			expect(node, `${type} has no page.atmo form`).not.toBeNull();
			const leaf = toLeaf(node as unknown as AnyNode, ctx(todo));
			expect(leaf?.item.cardType).toBe(type);
		}
	);

	it('does not offer the card types the format has no card for', () => {
		for (const type of NOT_OFFERED) {
			const item = createEmptyCard('blento.self', 'grid');
			item.cardType = type;
			const { node, todo } = cardNode(item, { did });
			const back = node ? toLeaf(node as unknown as AnyNode, ctx(todo))?.item.cardType : undefined;
			// The two games would come back as themselves, through a placeholder tile URI.
			if (type === 'dino-game' || type === 'tetris') continue;
			expect(back, type).not.toBe(type);
		}
	});

	it.each(offered.map((def) => [def.type, def] as const))(
		'a new %s card becomes the node migrate() would write, and reads back as itself',
		(type, def) => {
			expect(isCreatable(type)).toBe(true);
			const item = createEmptyCard('blento.self', 'grid');
			item.cardType = type;
			def.createNew?.(item);
			item.cardData = { ...item.cardData, ...samples[type], label: 'Caption' };
			const doc = emptyDoc(did);
			const grid = ensureGrid(doc.pages[0].value);
			item.sectionId = grid.id;
			const cards = new PageCards(doc, doc.pages[0], {
				...ctx([]),
				known: () => true
			});
			const { drafts, cards: next } = cards.commit([item]);
			expect(drafts).toEqual([]);
			const node = grid.children![0];
			const oracle = cardNode(item, { did }).node as unknown as AnyNode;
			const { placement: _a, ...mine } = node;
			const { placement: _b, ...theirs } = oracle;
			expect(JSON.parse(JSON.stringify(mine))).toEqual(JSON.parse(JSON.stringify(theirs)));
			expect(doc.todo).toEqual(cardNode({ ...item }, { did, page: doc.pages[0].key }).todo);
			// Opened again, it is the same kind of card, with nothing left to write.
			const [card] = cards.open();
			expect(card.cardType).toBe(type);
			expect(card.editable).toBe(true);
			const before = JSON.stringify(doc.pages[0].value);
			cards.commit([card]);
			expect(JSON.stringify(doc.pages[0].value)).toBe(before);
			expect(next[0]).not.toBe(item);
		}
	);
});
