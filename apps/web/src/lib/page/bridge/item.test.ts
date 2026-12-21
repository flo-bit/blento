/**
 * The round trip that keeps converted sites looking the same: a legacy card through `migrate()`
 * and back through `toLeaf()` must give the card component what it got before.
 */
import { describe, expect, it } from 'vitest';
import { migrate, type LegacyRecord } from '@blento/legacy-migrate';
import { toLeaf, type AnyNode, type ItemContext } from './item.ts';

const did = 'did:plc:alice';
const blob = { $type: 'blob', ref: { $link: 'bafkrei' }, mimeType: 'image/png', size: 10 };
let counter = 0;

function nodeOf(cardType: string, cardData: object, extra: object = {}) {
	const rkey = `3mcard${String(++counter).padStart(7, '2')}`;
	const record: LegacyRecord = {
		uri: `at://${did}/app.blento.card/${rkey}`,
		value: {
			cardType,
			cardData,
			x: 2,
			y: 0,
			w: 4,
			h: 2,
			mobileX: 0,
			mobileY: 0,
			mobileW: 8,
			mobileH: 4,
			version: 2,
			page: 'blento.self',
			...extra
		}
	};
	const result = migrate({ did, cards: [record] })!;
	const grid = (result.pages[0].value.sections as unknown as AnyNode[]).find(
		(node) => node.id === 'grid'
	)!;
	const ctx: ItemContext = {
		did,
		todo: result.todo,
		platformHex: (platform) => ({ github: '181717', germ: '7EE35A' })[platform],
		detectPlatform: () => null
	};
	return { node: grid.children?.[0], ctx };
}

function back(cardType: string, cardData: object, extra: object = {}) {
	const { node, ctx } = nodeOf(cardType, cardData, extra);
	return node ? toLeaf(node, ctx) : null;
}

const same: [string, object][] = [
	['text', { text: '**hi**', textAlign: 'center', verticalAlign: 'bottom', textSize: 3 }],
	['text', { text: 'plain' }],
	['section', { text: 'Title', textAlign: 'right', verticalAlign: 'bottom', textSize: 2 }],
	['button', { text: 'Go', href: 'https://example.com/' }],
	['bigsocial', { platform: 'github', href: 'https://github.com/a', color: '181717' }],
	['clock', { timezone: 'Europe/Berlin' }],
	['countdown', { targetDate: '2027-01-01T00:00:00.000Z' }],
	['video', { video: { ...blob, mimeType: 'video/mp4' }, aspectRatio: { width: 16, height: 9 } }],
	['githubProfile', { user: 'ada', href: 'https://github.com/ada' }],
	['githubContributors', { owner: 'a', repo: 'b', layout: 'cinema' }],
	['listenbrainzNowPlaying', { username: 'ada' }],
	['listenbrainzRecentListens', { username: 'ada' }],
	['friends', { friends: ['did:plc:bob', 'carol.test'] }],
	['blueskyPost', { uri: `at://${did}/app.bsky.feed.post/3k`, href: 'https://bsky.app/x' }],
	['event', { uri: `at://${did}/community.lexicon.calendar.event/3k` }],
	['bandcamp-embed', { href: 'https://a.bandcamp.com/album/b' }],
	['soundcloud-embed', { href: 'https://soundcloud.com/a/b' }],
	['plyr-fm', { href: 'https://plyr.fm/embed/track/12' }],
	['plyr-fm-collection', { href: 'https://plyr.fm/embed/playlist/ab-12' }],
	['statusphere', { mode: 'statusphere' }],
	['statusphere', { mode: 'emoji', emoji: '🦊' }],
	['vcard', { vcard: 'BEGIN:VCARD\nFN:Ada\nEND:VCARD', displayName: 'Ada' }],
	['mapLocation', { lat: '52.5', lon: '13.4', zoom: 11, name: 'Berlin' }],
	['mapLocation', { lat: '52.5', lon: '13.4', linkToGoogleMaps: true }],
	['rssFeed', { href: 'https://example.com/feed.xml', itemCount: 3, showDescription: false }],
	['guestbook', { uri: `at://${did}/app.bsky.feed.post/3k`, href: 'https://bsky.app/x' }]
];

describe('migrate() and back', () => {
	it.each(same)('%s keeps its card and data', (type, data) => {
		const leaf = back(type, { ...data, label: 'A label' })!;
		expect(leaf.body).toEqual({ kind: 'card' });
		expect(leaf.item.cardType).toBe(type);
		// A button has no caption of its own.
		const label = type === 'button' ? {} : { label: 'A label' };
		expect(leaf.item.cardData).toMatchObject({ ...data, ...label });
	});

	it('keeps the coloured tile of a social icon for a platform it has no icon for', () => {
		const leaf = back('bigsocial', {
			platform: 'venmo',
			href: 'https://account.venmo.com/u/a',
			color: '008CFF',
			label: 'Venmo'
		})!;
		expect(leaf.item).toMatchObject({
			cardType: 'bigsocial',
			cardData: { platform: 'venmo', color: '008cff', label: 'Venmo' }
		});
	});

	it('keeps a link card with an app link, title and image', () => {
		const leaf = back('link', {
			href: 'bitchat://geohash/c23nbgc',
			title: 'Meatspace Bitchat',
			image: blob,
			showBackgroundImage: true
		})!;
		expect(leaf.item).toMatchObject({
			cardType: 'link',
			cardData: {
				href: 'bitchat://geohash/c23nbgc',
				title: 'Meatspace Bitchat',
				domain: 'geohash',
				image: blob,
				showBackgroundImage: true
			}
		});
	});

	it('keeps the cell of an unknown card type: a link card, or an empty card', () => {
		expect(back('merch', { bandcampUrl: 'https://a.bandcamp.com/merch/x' })?.item).toMatchObject({
			cardType: 'link',
			cardData: { href: 'https://a.bandcamp.com/merch/x' },
			w: 4,
			h: 2
		});
		expect(back('kunaki', { title: 'Tape' })?.item).toMatchObject({
			cardType: 'text',
			color: 'base',
			w: 4,
			h: 2
		});
		expect(back('gated', {}, { color: 'red' })?.item.color).toBe('red');
	});

	it('shows a feed generator as a link card to the feed', () => {
		const feed = `at://${did}/app.bsky.feed.generator/news`;
		expect(back('blueskyFeedGenerator', { feed })?.item).toMatchObject({
			cardType: 'link',
			cardData: {
				href: `https://bsky.app/profile/${did}/feed/news`,
				title: 'Bluesky feed',
				domain: 'bsky.app'
			}
		});
	});

	it('opens an SVG image card full screen, not a drawing', () => {
		const svg = { ...blob, mimeType: 'image/svg+xml' };
		expect(back('image', { image: svg })?.body).toMatchObject({ kind: 'image', zoom: true });
		expect(back('draw', { strokesJson: '[]' })?.body).not.toMatchObject({ zoom: true });
	});

	it.each([
		'dino-game',
		'tetris',
		'atprotocollections',
		'publicationList',
		'recentTealFMPlays',
		'recentRockskyPlays',
		'upcomingEvents',
		'upcomingRsvps',
		'npmxLikes',
		'recentPopfeedReviews',
		'bufoStatus',
		'rpgActor',
		'latestLivestream',
		'margin',
		'latestPost',
		'blueskyFeed'
	])('%s keeps its card', (type) => {
		expect(back(type, {})).toMatchObject({ body: { kind: 'card' }, item: { cardType: type } });
	});

	it('reads a teal.fm list under its current collection as the same card', () => {
		const { ctx, node } = nodeOf('recentTealFMPlays', {});
		const saved = JSON.parse(
			JSON.stringify(node).replace('fm.teal.alpha.feed.play', 'fm.teal.feed.play')
		);
		expect(saved).not.toEqual(node);
		expect(toLeaf(saved, ctx)).toMatchObject({ item: { cardType: 'recentTealFMPlays' } });
	});

	it('keeps the grid cell, colour and id', () => {
		const leaf = back('text', { text: 'x' }, { color: 'teal', rotation: 3 })!;
		expect(leaf.item).toMatchObject({ x: 2, y: 0, w: 4, h: 2, mobileW: 8, mobileH: 4 });
		expect(leaf.item.color).toBe('teal');
		expect(back('text', { text: 'x' }, { color: 'accent' })!.item.color).toBe('accent');
		expect(back('text', { text: 'x' }, { color: 'transparent' })!.item.color).toBe('transparent');
		// No stored colour: the card type's own default applies, as before.
		expect(back('section', { text: 'x' })!.item.color).toBeUndefined();
	});

	it('keeps links, with and without a background image', () => {
		const link = { href: 'https://example.com/a', title: 'Example', description: 'About' };
		expect(back('link', { ...link, image: blob, favicon: blob })!.item).toMatchObject({
			cardType: 'link',
			cardData: { ...link, domain: 'example.com', image: blob, favicon: blob }
		});
		const background = back('link', { ...link, image: blob, showBackgroundImage: true })!;
		expect(background.item.cardData).toMatchObject({ showBackgroundImage: true, image: blob });
		// An external preview image is shown from its URL until the first save uploads it.
		const external = back('link', { ...link, image: 'https://example.com/i.png' })!;
		expect(external.item.cardData.image).toBe('https://example.com/i.png');
	});

	it('keeps images, clickable or not, stored or external', () => {
		expect(back('image', { image: blob, alt: 'A' })!.item).toMatchObject({
			cardType: 'image',
			cardData: { image: blob, alt: 'A', href: '' }
		});
		const clickable = back('image', { image: blob, href: 'https://example.com/', title: 'T' })!;
		expect(clickable.item).toMatchObject({
			cardType: 'image',
			cardData: { image: blob, href: 'https://example.com/' }
		});
		const external = back('image', { image: 'https://example.com/i.png', alt: 'A' })!;
		expect(external.item.cardData).toMatchObject({
			image: 'https://example.com/i.png',
			alt: 'A',
			href: ''
		});
	});

	it('shows a blob stored with a non-image type by its CID until it is uploaded again', () => {
		const xml = { ...blob, mimeType: 'application/xml' };
		expect(back('image', { image: xml, alt: 'Logo' })!.item).toMatchObject({
			cardType: 'image',
			cardData: { image: { $type: 'blob', ref: { $link: 'bafkrei' } }, alt: 'Logo', href: '' }
		});
		const clickable = back('image', { image: xml, href: 'https://example.com/' })!;
		expect(clickable.item).toMatchObject({
			cardType: 'image',
			cardData: { image: { ref: { $link: 'bafkrei' } }, href: 'https://example.com/' }
		});
		const link = back('link', { href: 'https://example.com/', title: 'T', favicon: xml })!;
		expect(link.item.cardData.favicon).toMatchObject({ ref: { $link: 'bafkrei' } });
	});

	it('rebuilds embeds from the stored page URL', () => {
		const youtube = back('youtubeVideo', { youtubeId: 'dQw4w9WgXcQ', showInline: true })!;
		expect(youtube.item.cardData).toMatchObject({
			youtubeId: 'dQw4w9WgXcQ',
			poster: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg'
		});
		expect(
			back('spotify-list-embed', { spotifyType: 'album', spotifyId: 'abc' })!.item.cardData
		).toMatchObject({ spotifyType: 'album', spotifyId: 'abc' });
		expect(
			back('gif', { url: 'https://media4.giphy.com/media/v1.abc/XYZ123/giphy.mp4' })!.item.cardData
				.url
		).toBe('https://media.giphy.com/media/XYZ123/giphy.mp4');
		// An arbitrary page is never framed.
		expect(back('iframe', { href: 'https://example.com/widget' })!.item.cardType).toBe('link');
	});

	it('shows a drawing from its SVG and plays a Bluesky video until the first save', () => {
		const drawing = back('draw', { strokesJson: '[]', viewBox: '0 0 10 10' })!;
		expect(drawing.body).toMatchObject({ kind: 'image', invertInDark: true });
		expect((drawing.body as { src: string }).src).toMatch(/^data:image\/svg\+xml,/);
		const video = back('blueskyMedia', {
			video: { playlist: 'https://video.bsky.app/watch/did%3Aplc%3Aalice/bafyvid/playlist.m3u8' },
			href: 'https://bsky.app/x'
		})!;
		expect(video.item).toMatchObject({
			cardType: 'blueskyMedia',
			cardData: {
				video: { playlist: 'https://video.bsky.app/watch/did%3Aplc%3Aalice/bafyvid/playlist.m3u8' }
			}
		});
	});

	it("keeps another account's video as a link", () => {
		const video = back('blueskyMedia', {
			video: { playlist: 'https://video.bsky.app/watch/did%3Aplc%3Abob/bafyvid/playlist.m3u8' },
			href: 'https://bsky.app/x'
		})!;
		expect(video.item).toMatchObject({
			cardType: 'link',
			cardData: { href: 'https://bsky.app/x' }
		});
	});

	it('turns removed cards into links and drops secret images', () => {
		expect(back('lastfmProfile', { lastfmUsername: 'ada' })!.item).toMatchObject({
			cardType: 'link',
			cardData: { href: 'https://www.last.fm/user/ada' }
		});
		expect(back('secretImage', { image: blob })).toBeNull();
	});
});

describe('content from other apps', () => {
	const ctx: ItemContext = {
		did,
		todo: [],
		platformHex: () => undefined,
		detectPlatform: () => null
	};

	it('serializes only missing player metadata, never unrelated embed fallbacks', () => {
		const cid = 'bafkreiaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
		const fallback = { title: 'Release', image: { image: { ...blob, ref: { $link: cid } } } };
		const embed = (provider: string, uri: string) => ({
			id: 'media',
			content: { $type: 'page.atmo.content#embed', provider, uri, title: 'Live' },
			fallback
		});
		for (const node of [
			embed('giphy', 'https://giphy.com/gifs/test-abc123'),
			embed('streamplace', 'https://stream.place/example'),
			embed('unknown', 'https://example.com/'),
			embed('youtube', 'https://youtube.com/watch?v=bad')
		])
			expect(toLeaf(node, ctx)).not.toHaveProperty('media');
		const song = embed('plyrfm', 'https://plyr.fm/track/1');
		expect(toLeaf(song, ctx)?.media).toStrictEqual({ title: 'Live', image: { cid } });
		expect(toLeaf({ ...song, label: 'Live' }, ctx)?.media).toStrictEqual({ image: { cid } });
		expect(toLeaf({ ...song, label: 'Live', fallback: undefined }, ctx)).not.toHaveProperty(
			'media'
		);
		expect(toLeaf({ ...song, style: { section: { hidden: true } } }, ctx)).not.toHaveProperty(
			'media'
		);
	});

	it('shows the fallback of an unknown type, else nothing', () => {
		const node = { id: 'a', kind: 'leaf', content: { $type: 'com.example.widget#x' } };
		expect(toLeaf(node, ctx)).toBeNull();
		expect(
			toLeaf({ ...node, fallback: { title: 'Subscribe', uri: 'https://example.com/n' } }, ctx)
		).toMatchObject({ item: { cardType: 'link', cardData: { title: 'Subscribe' } } });
		expect(toLeaf({ ...node, fallback: { title: 'Soon' } }, ctx)?.body).toEqual({
			kind: 'fallback',
			title: 'Soon',
			description: undefined
		});
	});

	it('renders a list without a card of its own generically', () => {
		const leaf = toLeaf(
			{
				id: 'posts',
				kind: 'container',
				inputs: [
					{
						name: 'main',
						source: { $type: 'page.atmo.source#repoRecords', collection: 'site.standard.document' }
					}
				],
				generatedChildren: {
					input: 'main',
					binding: { $type: 'page.atmo.binding#documents', itemPage: 'at://x/y/z' }
				}
			},
			ctx
		);
		expect(leaf?.body).toEqual({ kind: 'list', entries: [] });
	});
});
