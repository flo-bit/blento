import { isTid } from '@atcute/lexicons/syntax';
import { describe, expect, it } from 'vitest';
import { appLinkUri, validateRecord, type Node } from '@atmo-dev/kit/page';
import {
	TILES,
	cardMappers,
	cardNode,
	isPlaceholderTile,
	migrate,
	migrateForDraft,
	pageKey,
	type LegacyRecord,
	type LegacyRepo
} from './migrate.ts';

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const blob = (mimeType = 'image/png') => ({
	$type: 'blob',
	ref: { $link: 'bafkreiaz4cfhhojq5hhj3qs7uochs3jqjsbg6gznqrrqq7t6pnofznezqq' },
	mimeType,
	size: 1000
});

let counter = 0;
function card(cardType: string, cardData: object = {}, extra: object = {}): LegacyRecord {
	const rkey = `3mcard${String(++counter).padStart(7, '2')}`;
	return {
		uri: `at://${did}/app.blento.card/${rkey}`,
		value: {
			$type: 'app.blento.card',
			id: rkey,
			cardType,
			cardData,
			x: 0,
			y: counter,
			w: 2,
			h: 2,
			mobileX: 0,
			mobileY: counter,
			mobileW: 4,
			mobileH: 4,
			version: 2,
			page: 'blento.self',
			...extra
		}
	};
}
const publication = (preferences: object = {}, extra: object = {}): LegacyRecord => ({
	uri: `at://${did}/site.standard.publication/blento.self`,
	value: {
		$type: 'site.standard.publication',
		name: 'Ada',
		description: 'Hello',
		preferences,
		...extra
	}
});

function run(repo: Omit<LegacyRepo, 'did'>) {
	const result = migrate({ did, ...repo })!;
	for (const record of [result.site, ...result.pages]) {
		expect(validateRecord(record.value), record.uri).toEqual([]);
	}
	return result;
}
const nodesOf = (result: ReturnType<typeof run>, page = 0) =>
	result.pages[page].value.sections!.flatMap((section) => section.children ?? []);
const only = (result: ReturnType<typeof run>): Node => nodesOf(result)[0];

/** Every type stored in the 8 Nov 2026 snapshot or registered in the app at that time. */
const REGISTERED =
	`link image text section bigsocial publicationList latestPost blueskyFeed githubProfile
mapLocation fluid-text dino-game atprotocollections youtubeVideo gif clock tetris statusphere
recentPopfeedReviews button rpgActor blueskyMedia spotify-list-embed draw friends lastfmRecentTracks
guestbook blueskyPost recentTealFMPlays countdown vcard germDM upcomingEvents margin recentRockskyPlays
sembleCollection latestLivestream rssFeed apple-music-embed bufoStatus lastfmProfile lastfmTopAlbums
upcomingRsvps lastfmTopTracks npmxLikes event secretImage bandcamp-embed video grain-gallery
soundcloud-embed listenbrainzNowPlaying listenbrainzRecentListens plyr-fm plyr-fm-collection
githubContributors roomy-chat blueskyProfile timer skyboard baserow-form buttondown kichRecipe
kichRecipeCollection livestreamEmbed derakkumaCircle derakkumaProfile kichCookingLog
listenbrainzTopAlbums listenbrainzTopArtists listenbrainzTopSongs npmxLikesLeaderboard producthunt
recentDerakkumaPlays updatedBlentos derakkumaBests kickstarter`.split(/\s+/);
const UNREGISTERED = ['iframe', 'embed', 'blueskyFeedGenerator', 'blogroll', 'podcast', 'topEight'];

/** Realistic card data per type, so each mapper produces its intended content. */
const SAMPLES: Record<string, object> = {
	link: {
		href: 'https://example.com',
		title: 'Example',
		image: blob(),
		favicon: 'https://example.com/favicon.ico'
	},
	image: { image: blob(), alt: 'A photo', aspectRatio: { width: 4, height: 3 } },
	text: { text: 'Hello **world**', textAlign: 'center', textSize: 2 },
	section: { text: 'Projects', textSize: 1, verticalAlign: 'bottom' },
	bigsocial: {
		href: 'https://bsky.app/profile/ada.example.com',
		platform: 'bluesky',
		color: '0085ff'
	},
	button: { href: 'https://example.com', text: 'Go' },
	'fluid-text': { text: 'Hi', fontSize: '0.12' },
	mapLocation: { lat: '52.52', lon: '13.405', name: 'Berlin', zoom: '12.9' },
	youtubeVideo: { href: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', youtubeId: 'aqz-KE-bpKQ' },
	gif: { url: 'https://media4.giphy.com/media/v1.Y2lk/kWJlSWnPgdlba/giphy.mp4', alt: 'A GIF' },
	'spotify-list-embed': {
		href: 'https://open.spotify.com/album/1?si=x',
		spotifyType: 'album',
		spotifyId: '1'
	},
	'apple-music-embed': {
		href: '<iframe src="https://embed.music.apple.com/nl/album/x/1"></iframe>',
		appleMusicStorefront: 'nl',
		appleMusicType: 'album',
		appleMusicId: '1'
	},
	'bandcamp-embed': { href: 'https://artist.bandcamp.com/album/x' },
	'soundcloud-embed': { href: 'https://soundcloud.com/artist' },
	'plyr-fm': { href: 'https://plyr.fm/embed/track/1288' },
	'plyr-fm-collection': { href: 'https://plyr.fm/embed/playlist/1' },
	livestreamEmbed: { href: 'https://stream.place/embed/ada.example.com' },
	embed: { href: 'https://example.com/widget', title: 'Widget' },
	iframe: { href: 'https://example.com/game', sandbox: ['allow-scripts'] },
	blueskyPost: {
		uri: 'at://ada.example.com/app.bsky.feed.post/3l7fh5iiznr2p',
		href: 'https://bsky.app/profile/ada.example.com/post/3l7fh5iiznr2p'
	},
	event: { uri: `at://${did}/community.lexicon.calendar.event/3miu5b7fwgy2r` },
	'grain-gallery': {
		galleryUri: `at://${did}/social.grain.gallery/3mjaeasbx772e`,
		href: 'https://grain.social/x'
	},
	blueskyFeedGenerator: {
		feed: `at://${did}/app.bsky.feed.generator/news`,
		href: 'https://bsky.app/profile/x/feed/news'
	},
	guestbook: {
		uri: `at://${did}/app.bsky.feed.post/3mslqtrsnvn2p`,
		href: 'https://bsky.app/profile/x/post/3mslqtrsnvn2p'
	},
	video: { video: blob('video/mp4'), aspectRatio: { width: 16, height: 9 } },
	countdown: { targetDate: '2026-08-18T11:00:00.000Z' },
	timer: { mode: 'event', targetDate: '2026-02-01T11:00:00.000Z', timezone: 'Europe/Berlin' },
	clock: { timezone: 'Europe/Berlin' },
	draw: { strokesJson: '[]', viewBox: '0 0 192 192', strokeWidth: 1, locked: false },
	vcard: { vcard: 'BEGIN:VCARD\nEND:VCARD', displayName: 'Ada' },
	secretImage: {
		encryptedImage: blob('application/octet-stream'),
		preview: 'data:image/webp;base64,AA'
	},
	friends: { friends: [did, 'ada.example.com'] },
	githubProfile: { user: 'ada', href: 'https://github.com/ada' },
	githubContributors: { owner: 'ada', repo: 'engine', layout: 'cinema' },
	lastfmRecentTracks: { lastfmUsername: 'ada', href: 'https://www.last.fm/user/ada' },
	rssFeed: {
		href: 'https://example.com/feed.xml',
		title: 'Feed',
		itemCount: 5,
		showDescription: true
	},
	blogroll: { links: [{ url: 'https://example.com', label: 'Example' }] },
	topEight: { handles: ['ada.example.com', 'bob.example.com'] },
	podcast: { feedUrl: 'https://example.com/podcast.rss' },
	producthunt: { linkHref: 'https://www.producthunt.com/products/x' },
	buttondown: { username: 'ada' },
	'baserow-form': { href: 'https://baserow.io/form/x' },
	sembleCollection: {
		handle: 'ada.example.com',
		collectionRkey: '3msb7euzfe62l',
		href: 'https://semble.so/x'
	},
	'roomy-chat': { spaceId: did, roomId: '01KTQ', href: 'https://lite.roomy.space/x' },
	blueskyMedia: { image: { thumb: 'https://cdn.bsky.app/x', alt: '' }, href: 'https://bsky.app/x' }
};

describe('card mapping', () => {
	it('has a mapper for every registered and unregistered type', () => {
		for (const type of [...REGISTERED, ...UNREGISTERED]) {
			expect(Object.hasOwn(cardMappers, type), type).toBe(true);
		}
		expect(REGISTERED.length).toBe(77);
	});

	/** Dropped on purpose (decision 55), or the label becomes the link text. */
	const DROPPED = new Set(['secretImage']);
	const LABEL_AS_TITLE = new Set(['germDM']);

	it.each([...REGISTERED, ...UNREGISTERED].filter((type) => !DROPPED.has(type)))(
		'%s maps to a valid node',
		(type) => {
			const result = run({ cards: [card(type, { label: 'A label', ...SAMPLES[type] })] });
			expect(result.unmapped).toEqual([]);
			const node = only(result);
			expect(node, type).toBeDefined();
			expect(node.placement).toMatchObject({ $type: 'page.atmo.placement#gridCell' });
			expect(node.label).toBe(LABEL_AS_TITLE.has(type) ? undefined : 'A label');
		}
	);

	it('drops secret images and says so', () => {
		const result = run({ cards: [card('secretImage', SAMPLES.secretImage)] });
		expect(nodesOf(result)).toEqual([]);
		expect(result.notes.map((note) => note.message)).toEqual([
			'secret image dropped (decision 55)'
		]);
	});

	it('maps even an empty card of every type without failing validation', () => {
		for (const type of [...REGISTERED, ...UNREGISTERED]) run({ cards: [card(type)] });
	});

	it('reports unknown types as unmapped and keeps their cells', () => {
		const result = run({
			cards: [
				card('holoDeck', {}, { color: 'base', w: 4, h: 3 }),
				card('constructor'),
				card('merch', { bandcampUrl: 'https://a.bandcamp.com/merch/x', boothUrl: '' }),
				card('subscribe', { url: 'https://example.com/sub', title: 'Subscribe' }),
				card('applePodcasts', { embedUrl: 'javascript:alert(1)' })
			]
		});
		expect(result.unmapped.map((entry) => entry.cardType)).toEqual([
			'holoDeck',
			'constructor',
			'merch',
			'subscribe',
			'applePodcasts'
		]);
		const nodes = nodesOf(result);
		// Without a web link: an empty card of the same size; with one: a link card.
		expect(nodes[0]).toMatchObject({
			content: { $type: 'page.atmo.content#text', text: '' },
			style: { surface: 'base' },
			placement: { wide: { width: 4, height: 3 } }
		});
		expect(nodes[2].content).toEqual({
			$type: 'page.atmo.content#link',
			uri: 'https://a.bandcamp.com/merch/x'
		});
		expect(nodes[3].content).toEqual({
			$type: 'page.atmo.content#link',
			uri: 'https://example.com/sub',
			title: 'Subscribe'
		});
		expect(nodes[4].content).toMatchObject({ $type: 'page.atmo.content#text', text: '' });
	});

	it('only prunes unusable cells for drafts and attaches tasks to the final node id', () => {
		const image = card('image', { image: 'https://example.com/image.jpg' });
		const id = image.uri.split('/').pop()!;
		const repo = {
			did,
			sections: [{ uri: `at://${did}/app.blento.section/${id}`, value: { page: 'blento.self' } }],
			cards: [
				image,
				card('dino-game'),
				card('merch'),
				card('secretImage', {
					href: 'https://secret.example/',
					image: 'https://secret.example/raw'
				}),
				card('privateImage', { url: 'https://private.example/' }),
				card('link', {
					href: 'https://private.example/',
					encryptedImage: 'secret',
					image: 'https://private.example/preview'
				}),
				card('unknown', { href: 'https://kept.example/' })
			]
		};
		const before = migrate(repo)!;
		const draft = migrateForDraft(repo)!;
		expect(draft.omitted).toBe(5);
		expect(nodesOf(draft).map((node) => node.content?.$type)).toEqual([
			'page.atmo.content#link',
			'page.atmo.content#link'
		]);
		expect(draft.todo).toEqual([
			{
				kind: 'uploadImage',
				page: 'blento.self',
				node: `${id}-2`,
				field: 'content.image',
				url: 'https://example.com/image.jpg'
			}
		]);
		expect(JSON.stringify(draft)).not.toMatch(/secret.example|private.example|ing.dasl.masl/);
		expect(migrate(repo)).toEqual(before);
		expect(before.unmapped).toHaveLength(3);
		expect(JSON.stringify(before.pages)).toContain(TILES.dino);
	});

	it('links a feed generator without a link to its page on Bluesky', () => {
		const node = only(
			run({
				cards: [card('blueskyFeedGenerator', { feed: `at://${did}/app.bsky.feed.generator/news` })]
			})
		);
		expect(node.content).toEqual({
			$type: 'page.atmo.content#recordRef',
			uri: `at://${did}/app.bsky.feed.generator/news`
		});
		expect(node.fallback).toEqual({
			title: 'Bluesky feed',
			uri: `https://bsky.app/profile/${did}/feed/news`
		});
	});

	it('keeps the colour of a social icon for a platform the format does not list', () => {
		const icon = (data: object) =>
			only(run({ cards: [card('bigsocial', data)] })).presentation as Record<string, unknown>;
		expect(
			icon({ href: 'https://account.venmo.com/u/x', platform: 'venmo', color: '008CFF' })
		).toEqual({
			$type: 'page.atmo.presentation#icon',
			platform: 'venmo',
			color: { r: 0, g: 140, b: 255 }
		});
		expect(icon(SAMPLES.bigsocial)).toEqual({
			$type: 'page.atmo.presentation#icon',
			platform: 'bluesky'
		});
		expect(icon({ href: 'https://x.example', platform: 'venmo', color: 'nope' }).color).toBe(
			undefined
		);
	});

	it('carries the map link setting', () => {
		const map = (data: object) => only(run({ cards: [card('mapLocation', data)] })).content;
		expect(map({ ...SAMPLES.mapLocation, linkToGoogleMaps: true })).toMatchObject({
			openInMaps: true
		});
		expect(map(SAMPLES.mapLocation)).not.toHaveProperty('openInMaps');
	});

	it('keeps an app link on a link card, never a dangerous one', () => {
		const result = run({
			cards: [
				card('link', { href: 'bitchat://geohash/c23nbgc', title: 'Bitchat', image: blob() }),
				card('button', { href: 'bitchat://geohash/c23nbgc', text: 'Bitchat' })
			]
		});
		const [link, button] = nodesOf(result);
		expect(link.content).toMatchObject({
			$type: 'page.atmo.content#link',
			uri: 'bitchat://geohash/c23nbgc',
			title: 'Bitchat',
			image: { image: blob() }
		});
		expect(button.content).toEqual({ $type: 'page.atmo.content#text', text: 'Bitchat' });
	});

	it.each([
		'javascript:alert(1)',
		'JaVaScRiPt:alert(1)',
		' javascript:alert(1)',
		'\tjavascript:alert(1)',
		'java\tscript:alert(1)',
		'java\nscript:alert(1)',
		'\u0000javascript:alert(1)',
		'javascript%3Aalert(1)',
		'%6Aavascript:alert(1)',
		'&#106;avascript:alert(1)',
		'VBScript:msgbox(1)',
		'data:text/html,x',
		'DATA:text/html,x',
		'file:///etc/passwd',
		'blob:https://example.com/1',
		'//example.com',
		'no scheme',
		':nothing',
		'view-source:javascript:alert(1)',
		'jar:file:///x.jar!/a',
		'intent://x#Intent;scheme=javascript;end',
		'feed:javascript:alert(1)',
		'feed://javascript:alert(1)',
		'app://host/javascript:alert(1)',
		'app://host/javascript%3Aalert(1)',
		'app://host/%6Aavascript%3Aalert(1)',
		'app://host/a b',
		'app://user@host/x',
		'app://host:1/x',
		'app:no-slashes',
		'app://host/<script>'
	])('refuses %j as an app link', (uri) => {
		expect(appLinkUri(uri)).toBeUndefined();
		const node = only(run({ cards: [card('link', { href: uri, title: 'x' })] }));
		expect(JSON.stringify(node).toLowerCase()).not.toMatch(/javascript|vbscript|data:|file:|blob:/);
	});

	it('accepts app links and leaves web links to toUri', () => {
		expect(appLinkUri('bitchat://geohash/c23nbgc')).toBe('bitchat://geohash/c23nbgc');
		expect(appLinkUri('steam://run/1')).toBe('steam://run/1');
		expect(appLinkUri('spotify://track/abc?si=1#t=2')).toBe('spotify://track/abc?si=1#t=2');
		expect(appLinkUri(' bitchat://geohash/c23nbgc')).toBeUndefined();
		expect(appLinkUri('https://example.com')).toBeUndefined();
		expect(appLinkUri('mailto:a@example.com')).toBeUndefined();
	});

	it('maps core cards to core content', () => {
		const types = (type: string) => {
			const node = only(run({ cards: [card(type, SAMPLES[type])] }));
			return [node.content?.$type, node.presentation?.$type];
		};
		expect(types('link')).toEqual(['page.atmo.content#link', undefined]);
		expect(types('image')).toEqual(['page.atmo.content#image', undefined]);
		expect(types('text')).toEqual(['page.atmo.content#text', undefined]);
		expect(types('section')).toEqual(['page.atmo.content#text', 'page.atmo.presentation#heading']);
		expect(types('bigsocial')).toEqual(['page.atmo.content#link', 'page.atmo.presentation#icon']);
		expect(types('button')).toEqual(['page.atmo.content#link', 'page.atmo.presentation#button']);
		expect(types('fluid-text')).toEqual([
			'page.atmo.content#text',
			'page.atmo.presentation#effect'
		]);
		expect(types('mapLocation')).toEqual(['page.atmo.content#location', undefined]);
		expect(types('blueskyPost')).toEqual(['page.atmo.content#recordRef', undefined]);
	});

	it('stores embeds as the provider page URL, never an iframe', () => {
		const uri = (type: string) =>
			(only(run({ cards: [card(type, SAMPLES[type])] })).content as { uri: string }).uri;
		expect(uri('gif')).toBe('https://giphy.com/gifs/kWJlSWnPgdlba');
		expect(uri('apple-music-embed')).toBe('https://music.apple.com/nl/album/1');
		expect(uri('spotify-list-embed')).toBe('https://open.spotify.com/album/1');
		expect(uri('plyr-fm')).toBe('https://plyr.fm/track/1288');
		expect(uri('livestreamEmbed')).toBe('https://stream.place/ada.example.com');
	});

	it('recovers Apple Music user playlist ids cut to `pl.u` from the pasted link', () => {
		const uri = (href?: string) => {
			const data = {
				href,
				appleMusicStorefront: 'es',
				appleMusicType: 'playlist',
				appleMusicId: 'pl.u'
			};
			const node = only(run({ cards: [card('apple-music-embed', data)] }));
			return (node.content as { uri: string }).uri;
		};
		expect(uri('https://music.apple.com/es/playlist/my-mix/pl.u-8aAVZkzXsjA2r?l=en')).toBe(
			'https://music.apple.com/es/playlist/pl.u-8aAVZkzXsjA2r'
		);
		expect(uri()).toBe('https://music.apple.com/es/playlist/pl.u');
	});

	it('turns retired types into link cards', () => {
		const result = run({
			cards: [card('producthunt', SAMPLES.producthunt), card('blueskyProfile')]
		});
		expect(nodesOf(result).map((node) => node.content?.$type)).toEqual([
			'page.atmo.content#link',
			'page.atmo.content#link'
		]);
		expect(result.notes).toHaveLength(2);
	});

	it('writes no app.blento content types', () => {
		for (const type of [...REGISTERED, ...UNREGISTERED]) {
			const json = JSON.stringify(run({ cards: [card(type, SAMPLES[type])] }).pages);
			expect(json, type).not.toContain('app.blento.content');
		}
	});

	it('reads non-Atmosphere APIs through tools.atmo queries', () => {
		const github = only(run({ cards: [card('githubProfile', SAMPLES.githubProfile)] }));
		expect(github.content).toEqual({ $type: 'page.atmo.content#view', input: 'main' });
		expect(github.inputs?.[0].source).toMatchObject({
			$type: 'page.atmo.source#query',
			method: 'tools.atmo.api.getGithubProfile',
			params: { user: 'ada' }
		});
		expect(github.fallback).toEqual({ title: 'ada on GitHub', uri: 'https://github.com/ada' });
		const rss = only(run({ cards: [card('rssFeed', SAMPLES.rssFeed)] }));
		expect(rss.inputs?.[0].source).toMatchObject({
			method: 'tools.atmo.api.getRssFeed',
			params: { url: 'https://example.com/feed.xml', limit: 5 }
		});
		expect(rss.generatedChildren?.binding).toEqual({
			$type: 'page.atmo.binding#items',
			path: 'items',
			view: 'card'
		});
	});

	it('turns Last.fm cards into links to the profile (decision 57)', () => {
		const result = run({ cards: [card('lastfmTopAlbums', { lastfmUsername: 'ada' })] });
		expect(only(result).content).toEqual({
			$type: 'page.atmo.content#link',
			uri: 'https://www.last.fm/user/ada',
			title: 'Top albums on Last.fm'
		});
		expect(JSON.stringify(result)).not.toContain('tools.atmo');
	});

	it('maps games to tiles and widgets to atmo.page cards', () => {
		const tile = only(run({ cards: [card('tetris')] }));
		expect(tile.content?.$type).toBe('page.atmo.content#tile');
		expect(tile.fallback?.title).toBe('Tetris');
		const content = (type: string) => only(run({ cards: [card(type, SAMPLES[type])] })).content;
		expect(content('clock')).toEqual({ $type: 'page.atmo.card#clock', timezone: 'Europe/Berlin' });
		expect(content('countdown')).toEqual({
			$type: 'page.atmo.card#countdown',
			target: '2026-08-18T11:00:00.000Z'
		});
		expect(content('timer')?.$type).toBe('page.atmo.card#countdown');
		expect(content('video')?.$type).toBe('page.atmo.card#video');
		expect(content('atprotocollections')?.$type).toBe('page.atmo.card#collections');
	});

	it('renders drawings into an SVG image and leaves the upload to the write step', () => {
		const strokes = JSON.stringify([
			{
				points: [
					[10, 10, 0.5],
					[50, 60, 0.5]
				],
				size: 8
			}
		]);
		const result = run({ cards: [card('draw', { strokesJson: strokes, viewBox: '0 0 192 192' })] });
		const node = only(result);
		expect(node.content).toMatchObject({
			$type: 'page.atmo.content#image',
			image: { mimeType: 'image/svg+xml' },
			aspectRatio: { width: 192, height: 192 }
		});
		expect(node.presentation).toEqual({
			$type: 'page.atmo.presentation#image',
			invertInDark: true
		});
		const [todo] = result.todo;
		expect(todo).toMatchObject({ kind: 'uploadDrawing', field: 'content.image' });
		if (todo.kind !== 'uploadDrawing') throw new Error();
		expect(todo.svg).toMatch(/^<svg [^>]*viewBox="0 0 192 192"[^>]*><path d="M /);
		expect((node.content as { image: { ref: { $link: string } } }).image.ref.$link).toBe(todo.cid);
	});

	it('turns vCards into a link and Germ DM into an icon link', () => {
		const vcard = only(run({ cards: [card('vcard', SAMPLES.vcard)] }));
		expect(vcard.content).toEqual({
			$type: 'page.atmo.content#link',
			uri: 'data:text/vcard;charset=utf-8,BEGIN%3AVCARD%0AEND%3AVCARD',
			title: 'Ada'
		});
		const germ = only(run({ cards: [card('germDM', { label: 'Say hi' })] }));
		expect(germ.content).toEqual({
			$type: 'page.atmo.content#link',
			uri: `https://landing.ger.mx/newUser/web#${did}`,
			title: 'Say hi'
		});
		expect(germ.presentation).toEqual({ $type: 'page.atmo.presentation#icon', platform: 'germ' });
	});

	it('maps Atmosphere-data cards to lists with item hints or to record references', () => {
		const feed = only(run({ cards: [card('blueskyFeed', { handle: 'ada.example.com' })] }));
		expect(feed).toMatchObject({
			kind: 'container',
			preset: 'list',
			inputs: [{ source: { method: 'app.bsky.feed.getAuthorFeed' } }],
			generatedChildren: {
				input: 'main',
				binding: { $type: 'page.atmo.binding#items', path: 'feed', view: 'post' }
			}
		});
		const guestbook = only(run({ cards: [card('guestbook', SAMPLES.guestbook)] }));
		expect(guestbook.inputs?.[0].source).toMatchObject({
			method: 'app.bsky.feed.getPostThread',
			params: { uri: (SAMPLES.guestbook as { uri: string }).uri, depth: 1 }
		});
		expect(guestbook.generatedChildren?.binding).toMatchObject({ path: 'thread.replies' });
		const status = only(run({ cards: [card('bufoStatus')] }));
		expect(status.content).toEqual({
			$type: 'page.atmo.content#recordRef',
			context: { $type: 'page.atmo.source#latestRecord', collection: 'io.zzstoatzz.status.record' }
		});
		const semble = only(run({ cards: [card('sembleCollection', SAMPLES.sembleCollection)] }));
		expect(semble.content).toEqual({
			$type: 'page.atmo.content#recordRef',
			uri: 'at://ada.example.com/network.cosmik.collection/3msb7euzfe62l'
		});
	});

	it('keeps roomy chats as a link to the room', () => {
		const result = run({ cards: [card('roomy-chat', SAMPLES['roomy-chat'])] });
		expect(only(result).content).toMatchObject({
			$type: 'page.atmo.content#link',
			uri: 'https://lite.roomy.space/x'
		});
		expect(result.notes[0].message).toContain('removed card type');
	});

	it('declares Atmosphere data as inputs', () => {
		const teal = only(run({ cards: [card('recentTealFMPlays')] }));
		expect(teal.inputs).toEqual([
			{
				name: 'main',
				source: {
					$type: 'page.atmo.source#repoRecords',
					collection: 'fm.teal.alpha.feed.play',
					// As many as the legacy card read.
					limit: 99
				}
			}
		]);
		const posts = only(run({ cards: [card('publicationList')] }));
		expect(posts.kind).toBe('container');
		expect(posts.generatedChildren?.binding.$type).toBe('page.atmo.binding#documents');
		expect(posts.inputs?.[0].source).toMatchObject({ limit: 100 });
		for (const [type, limit] of [
			['recentRockskyPlays', 99],
			['npmxLikes', 99],
			['recentPopfeedReviews', 100]
		] as const) {
			expect(only(run({ cards: [card(type)] })).inputs?.[0].source, type).toMatchObject({ limit });
		}
		// The ListenBrainz card showed 50 listens.
		expect(
			only(run({ cards: [card('listenbrainzRecentListens', { username: 'u' })] })).inputs?.[0]
				.source
		).toMatchObject({ params: { user: 'u', limit: 50 } });
	});

	it('leaves external images as links and records what to upload', () => {
		const result = run({
			cards: [
				card('image', { image: 'https://example.com/a.png' }),
				card('link', { href: 'https://example.com', image: 'https://example.com/b.png' }),
				card('image', { image: blob('application/xml') })
			]
		});
		const [image, link, raw] = nodesOf(result);
		expect(image.content).toMatchObject({
			$type: 'page.atmo.content#link',
			uri: 'https://example.com/a.png'
		});
		expect((link.content as { image?: unknown }).image).toBeUndefined();
		// No blob until the write step has uploaded changed bytes under a new CID.
		expect(JSON.stringify(raw)).not.toContain('bafkrei');
		expect(raw.content).toMatchObject({ $type: 'page.atmo.content#text' });
		expect(result.todo.map((todo) => [todo.kind, 'field' in todo && todo.field])).toEqual([
			['uploadImage', 'content.image'],
			['uploadImage', 'content.image'],
			['reuploadBlob', 'content']
		]);
		expect(result.todo[2]).toMatchObject({
			cid: blob().ref.$link,
			mimeType: 'application/xml'
		});
	});

	it('never lets unsafe schemes through to links, embeds, fallbacks or uploads', () => {
		const unsafe = [
			'javascript:alert(1)',
			' JavaScript:alert(1)',
			'data:text/html,<script>alert(1)</script>',
			'vbscript:msgbox(1)',
			'file:///etc/passwd',
			'data:image/svg+xml,',
			'data:,',
			'data:;'
		];
		const cards = unsafe.flatMap((uri) => [
			card('link', { href: uri, title: 'x', image: uri, favicon: uri }),
			card('link', { href: 'https://example.com', image: uri, favicon: uri }),
			card('image', { image: uri, href: uri }),
			card('image', { image: 'https://example.com/a.png', href: uri }),
			card('button', { href: uri, text: 'x' }),
			card('embed', { href: uri }),
			card('youtubeVideo', { href: uri }),
			card('rssFeed', { href: uri }),
			card('blueskyPost', { uri: 'at://did:plc:x/app.bsky.feed.post/1', href: uri })
		]);
		const result = run({ cards });
		const text = JSON.stringify(result.pages);
		for (const scheme of ['javascript:', 'vbscript:', 'file:', 'data:']) {
			expect(text.toLowerCase()).not.toContain(scheme);
		}
		for (const task of result.todo) {
			if (task.kind === 'uploadImage') expect(task.url).toMatch(/^https:/);
		}
		expect(result.todo.filter((task) => task.kind === 'uploadImage')).toHaveLength(unsafe.length);
	});

	it('uploads only http(s) and non-empty data:image URLs', () => {
		const png = 'data:image/png;base64,iVBORw0KGgo=';
		const result = run({
			cards: [
				card('link', { href: 'https://example.com', image: png, favicon: 'data:;' }),
				card('link', { href: 'https://example.com', favicon: 'http://example.com/f.ico' }),
				card('link', { href: 'https://example.com', favicon: 'data:image/x-icon;base64,AA' }),
				card('link', { href: 'https://example.com', image: 'https://127.0.0.1/a.png' })
			]
		});
		expect(
			result.todo.map((task) => task.kind === 'uploadImage' && [task.field, task.url])
		).toEqual([
			['content.image', png],
			['content.icon', 'http://example.com/f.ico'],
			// Loopback and private addresses are left to the write step's guarded image proxy.
			['content.image', 'https://127.0.0.1/a.png']
		]);
	});

	it('keeps the image presentation of a link whose background image is still to upload', () => {
		const result = run({
			cards: [
				card('link', {
					href: 'https://example.com',
					image: 'https://example.com/b.png',
					showBackgroundImage: true
				})
			]
		});
		expect(only(result).presentation).toEqual({ $type: 'page.atmo.presentation#image' });
	});

	it("copies only the owner's own Bluesky videos", () => {
		const video = (author: string) => ({
			video: {
				playlist: `https://video.bsky.app/watch/${encodeURIComponent(author)}/bafkreiabc/playlist.m3u8`
			}
		});
		const result = run({
			cards: [card('blueskyMedia', video(did)), card('blueskyMedia', video('did:plc:other'))]
		});
		expect(result.todo).toEqual([expect.objectContaining({ kind: 'copyVideo', did })]);
	});

	it('flags handle AT URIs for resolution', () => {
		const result = run({ cards: [card('blueskyPost', SAMPLES.blueskyPost)] });
		expect(result.todo).toMatchObject([{ kind: 'resolveHandle', field: 'content.uri' }]);
	});

	it('maps colours and rotation to style', () => {
		const style = (color?: string, rotation?: number) =>
			only(run({ cards: [card('text', { text: 'x' }, { color, rotation })] })).style;
		expect(style('transparent')).toEqual({ surface: 'transparent' });
		expect(style('cyan', -12)).toEqual({
			surface: 'accent',
			color: { r: 0, g: 184, b: 219, name: 'cyan' },
			rotation: -12
		});
		expect(style()).toBeUndefined();
	});

	it('applies the legacy version ladder to coordinates', () => {
		const node = only(
			run({ cards: [card('text', { text: 'x' }, { version: undefined, x: 1, y: 1, w: 1, h: 1 })] })
		);
		expect((node.placement as { wide: object }).wide).toEqual({ x: 2, y: 2, width: 2, height: 2 });
	});
});

describe('site and pages', () => {
	it('is deterministic, whatever the order of the input', () => {
		const cards = REGISTERED.map((type) => card(type, SAMPLES[type]));
		const sections: LegacyRecord[] = [0, 1].map((index) => ({
			uri: `at://${did}/app.blento.section/3msection222${index + 2}`,
			value: { sectionType: 'grid', page: 'blento.self', index, sectionData: {} }
		}));
		cards.forEach((record, i) => (record.value.sectionId = `3msection222${(i % 2) + 2}`));
		const a = migrate({ did, cards, sections, publications: [publication()] });
		const b = migrate({
			did,
			cards: [...cards].reverse(),
			sections: [...sections].reverse(),
			publications: [publication()]
		});
		expect(JSON.stringify(a)).toBe(JSON.stringify(b));
		expect(a!.pages[0].value.sections!.map((section) => section.id)).toEqual([
			'profile',
			'3msection2222',
			'3msection2223'
		]);
	});

	it('gives pages stable, valid TID keys', () => {
		expect(pageKey(did, 'blento.self')).toBe(pageKey(did, 'blento.self'));
		expect(pageKey(did, 'blento.self')).not.toBe(pageKey(did, 'blento.about'));
		expect(isTid(pageKey(did, 'blento.self'))).toBe(true);
	});

	it('returns null when there is nothing to migrate', () => {
		expect(migrate({ did })).toBeNull();
	});

	it('writes identity and theme to the site', () => {
		const { site, pages } = run({
			publications: [
				publication(
					{ accentColor: 'teal', baseColor: 'zinc' },
					{ url: 'https://ada.example.com/', icon: blob() }
				)
			]
		});
		expect(site.uri).toBe(`at://${did}/page.atmo.site/self`);
		expect(site.value).toMatchObject({
			name: 'Ada',
			description: 'Hello',
			home: pages[0].uri,
			canonicalUrl: 'https://ada.example.com',
			theme: { preset: 'classic-1', accent: { name: 'teal' }, base: { name: 'zinc' } }
		});
		expect(site.value.icon).toBeDefined();
		expect(site.value.navigation).toBeUndefined();
	});

	it('leaves an icon stored with a non-image type to the write step', () => {
		const result = run({ publications: [publication({}, { icon: blob('application/xml') })] });
		expect(result.site.value.icon).toBeUndefined();
		expect(result.todo).toEqual([
			{
				kind: 'reuploadIcon',
				page: '',
				node: '',
				cid: blob().ref.$link,
				mimeType: 'application/xml'
			}
		]);
	});

	it('drops the host URL and defaults the colours', () => {
		const { site } = run({ publications: [publication({}, { url: `https://blento.app/${did}` })] });
		expect(site.value.canonicalUrl).toBeUndefined();
		expect(site.value.theme).toMatchObject({ accent: { name: 'pink' }, base: { name: 'stone' } });
	});

	it('prefers app.blento.page/blento.self over the publication', () => {
		const page: LegacyRecord = {
			uri: `at://${did}/app.blento.page/blento.self`,
			value: { name: 'From page' }
		};
		expect(run({ pages: [page], publications: [publication()] }).site.value.name).toBe('From page');
	});

	it('maps the profile preferences', () => {
		const profile = (preferences: object) =>
			run({ publications: [publication(preferences)] }).pages[0].value.sections!.find(
				(s) => s.id === 'profile'
			);
		expect(profile({})?.presentation).toEqual({
			$type: 'page.atmo.presentation#profile',
			position: 'side'
		});
		expect(profile({ profilePosition: 'top' })?.presentation).toMatchObject({ position: 'top' });
		expect(profile({ hideProfileSection: true })).toBeUndefined();
		expect(profile({ hideProfile: true })).toBeUndefined();
		expect(profile({ hideProfile: true, hideProfileSection: false })).toBeDefined();
	});

	it('puts cards without a section into one grid', () => {
		const result = run({
			cards: [card('text', { text: 'a' }), card('text', { text: 'b' }, { sectionId: 'gone' })]
		});
		const [profile, grid] = result.pages[0].value.sections!;
		expect([profile.id, grid.id, grid.children?.length]).toEqual(['profile', 'grid', 2]);
		expect(grid.layout).toEqual({
			$type: 'page.atmo.layout#grid',
			default: { columns: 8 },
			wide: { columns: 8 },
			rows: 'square'
		});
	});

	it('migrates subpages as pages without navigation', () => {
		const sub: LegacyRecord = {
			uri: `at://${did}/app.blento.page/blento.about`,
			value: { name: 'About', preferences: { accentColor: 'red' } }
		};
		const result = run({
			pages: [sub],
			cards: [
				card('text', { text: 'x' }, { page: 'blento.about' }),
				card('text', { text: 'y' }, { page: 'blento.self' }),
				// Left behind by the first save after pages were introduced; the app ignores it.
				card('text', { text: 'stale' }, { page: undefined, version: 1 })
			]
		});
		expect(result.pages.map((page) => [page.legacyPage, page.value.path])).toEqual([
			['blento.self', '/'],
			['blento.about', '/about']
		]);
		expect(result.pages[1].value).toMatchObject({
			title: 'About',
			theme: { accent: { name: 'red' } }
		});
		expect(nodesOf(result, 0)).toHaveLength(1);
		expect(nodesOf(result, 1)).toHaveLength(1);
	});

	it('reads cards from before pages existed as the main page', () => {
		const result = run({ cards: [card('text', { text: 'old' }, { page: undefined })] });
		expect(result.pages.map((page) => page.legacyPage)).toEqual(['blento.self']);
		expect(nodesOf(result, 0)).toHaveLength(1);
	});

	it('reads experimental node records instead of cards', () => {
		const node = (rkey: string, value: object): LegacyRecord => ({
			uri: `at://${did}/app.blento.node/${rkey}`,
			value: { page: 'blento.self', version: 1, ...value }
		});
		const result = run({
			cards: [card('text', { text: 'ignored' })],
			nodes: [
				node('3mnode2222222', {
					kind: 'container',
					rank: 'a0',
					parent: null,
					content: { $type: 'app.blento.defs#container', containerType: 'grid' }
				}),
				node('3mnode2222223', {
					kind: 'leaf',
					rank: 'a1',
					parent: '3mnode2222222',
					content: { $type: 'app.blento.defs#card', cardType: 'text', text: 'kept' },
					layout: { x: 0, y: 0, w: 4, h: 2, mobileX: 0, mobileY: 0, mobileW: 8, mobileH: 2 }
				})
			]
		});
		expect(nodesOf(result).map((n) => (n.content as { text: string }).text)).toEqual(['kept']);
	});

	it('drops a hero section, keeps its cards and lists it', () => {
		const hero: LegacyRecord = {
			uri: `at://${did}/app.blento.section/3mhero2222222`,
			value: {
				sectionType: 'hero',
				page: 'blento.self',
				index: 0,
				sectionData: { title: 'Hi', buttonHref: 'https://example.com' }
			}
		};
		const result = run({
			sections: [hero],
			cards: [card('text', { text: 'x' }, { sectionId: '3mhero2222222' })]
		});
		const section = result.pages[0].value.sections![1];
		expect(section).toMatchObject({ id: '3mhero2222222', preset: 'grid' });
		expect(section.content).toBeUndefined();
		expect(result.notes.map((note) => note.message)).toContain(
			'hero section dropped (decision 56); its cards kept in a grid'
		);
	});
});

describe('cardNode(): one card of an editor', () => {
	const item = {
		id: '3mnewcard22222',
		cardType: 'link',
		cardData: {
			href: 'https://example.com/',
			title: 'Example',
			label: 'Read',
			image: 'https://example.com/a.png'
		},
		color: 'teal',
		x: 2,
		y: 4,
		w: 4,
		h: 2,
		mobileX: 0,
		mobileY: 8,
		mobileW: 8,
		mobileH: 4
	};

	it('gives the node migrate() would give for the same card, and its tasks', () => {
		const { node, todo, notes } = cardNode(item, { did, page: '3kpage' });
		expect(node).toEqual({
			id: '3mnewcard22222',
			kind: 'leaf',
			label: 'Read',
			content: { $type: 'page.atmo.content#link', uri: 'https://example.com/', title: 'Example' },
			placement: {
				$type: 'page.atmo.placement#gridCell',
				default: { x: 0, y: 8, width: 8, height: 4 },
				wide: { x: 2, y: 4, width: 4, height: 2 }
			},
			style: { surface: 'accent', color: { r: 0, g: 187, b: 167, name: 'teal' } }
		});
		expect(todo).toEqual([
			{
				kind: 'uploadImage',
				page: '3kpage',
				node: '3mnewcard22222',
				field: 'content.image',
				url: 'https://example.com/a.png'
			}
		]);
		expect(notes).toEqual([]);
		// The editor's object is not touched.
		expect(item.cardData.label).toBe('Read');
	});

	it('gives no node for a card that cannot be stored, or has no mapping', () => {
		expect(cardNode({ ...item, cardType: 'image', cardData: {} }, { did }).node).toBeNull();
		expect(cardNode({ ...item, cardType: 'secretImage' }, { did }).node).toBeNull();
		expect(cardNode({ ...item, cardType: 'no-such-card' }, { did }).node).toBeNull();
		expect(
			cardNode({ ...item, cardData: { href: 'javascript:alert(1)', title: 'x' } }, { did }).node
		).toMatchObject({ content: { $type: 'page.atmo.content#text', text: 'x' } });
	});

	it('knows the placeholder tile URIs', () => {
		expect(isPlaceholderTile(TILES.dino)).toBe(true);
		expect(isPlaceholderTile(TILES.tetris)).toBe(true);
		expect(isPlaceholderTile('at://did:plc:someone/ing.dasl.masl/3kabc')).toBe(false);
		expect(isPlaceholderTile(undefined)).toBe(false);
	});
});
