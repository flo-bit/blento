// Local fixture data for the corner matrix: one card per renderer, with plausible offline data.
// Images are same-origin files from static/home so nothing leaves the test browser.
export const DID = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const art = (name: string) => `${globalThis.location?.origin ?? ''}/home/${name}.webp`;
const blob = (cid: string) => ({
	$type: 'blob',
	ref: { $link: cid },
	mimeType: 'image/webp',
	size: 1
});
const now = Date.UTC(2026, 11, 15, 12);
const iso = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

// The logo must sit on the client's own site; the test browser aborts it and the card hides it.
const KIMBIA = {
	clientId: 'https://kimbia.app/client-metadata.json',
	client: {
		name: 'Kimbia',
		logo: 'https://kimbia.app/icons/icon-512.png',
		home: 'https://kimbia.app/',
		template: 'https://kimbia.app/{did}/activity/{rkey}'
	}
};

export const PLYR_DID = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
export const PLYR = 'https://plyr.fm/embed/track/trk_bbbbbbbbbbbbbbbbbbbbbbbb.3plyr';
/** `getTrack` as api.plyr.fm answers it, served by the test browser (no network). */
export const plyrTrack = (origin: string) => ({
	object: 'track',
	id: 'trk_bbbbbbbbbbbbbbbbbbbbbbbb.3plyr',
	record: { uri: `at://${PLYR_DID}/fm.plyr.track/3plyr`, cid: 'bafytrack' },
	metadata: { title: 'Wedges', artist_name: 'The Corners', duration_seconds: 200 },
	access: { visibility: 'public', gate: null, space_uri: null, in_discovery: true },
	moderation: { self_labels: [], operator_labels: [], account_labels: [] },
	media: { artwork: { url: `${origin}/home/rumours.webp` } }
});

export const plyrAlbum = (origin: string) => ({
	object: 'album',
	record: { uri: `at://${PLYR_DID}/fm.plyr.list/3release` },
	metadata: { name: 'Right angles' },
	members: ['Wedges', 'Arc', 'Tangent'].map((title, i) => {
		const track = plyrTrack(origin);
		return {
			availability: 'available',
			track: {
				...track,
				id: `${track.id}${i}`,
				record: { ...track.record, uri: `${track.record.uri}${i}` },
				metadata: { ...track.metadata, title }
			}
		};
	})
});

export type Fixture = {
	/** Legacy card type the renderer reads. */
	type: string;
	cardData: Record<string, unknown>;
	/** What `load` returned for the card (keyed by type, `PageViewHost.loaded`). */
	loaded?: unknown;
	color?: string;
	/** Full-bleed media: the analyzer expects paint to reach the card's edges. */
	media?: boolean;
	w?: number;
	h?: number;
};

const post = (i: number, image?: string) => ({
	uri: `at://${DID}/app.bsky.feed.post/p${i}`,
	cid: 'bafy',
	author: { did: DID, handle: 'ada.example', displayName: 'Ada' },
	record: { text: `A post about corners number ${i}.`, createdAt: iso(60 * i) },
	indexedAt: iso(60 * i),
	...(image && {
		embed: {
			$type: 'app.bsky.embed.images#view',
			images: [
				{ thumb: image, fullsize: image, alt: 'Photo', aspectRatio: { width: 4, height: 3 } }
			]
		}
	})
});
const tracks = (n: number) =>
	Array.from({ length: n }, (_, i) => ({
		uri: `at://${DID}/fm.teal.alpha.feed.play/${i}`,
		value: {
			trackName: `Song ${i + 1}`,
			artists: [{ artistName: 'Band' }],
			playedTime: iso(30 * i + 20)
		}
	}));

export const FIXTURES: Fixture[] = [
	{ type: 'image', cardData: { image: art('lisbon'), alt: 'Lisbon' }, media: true },
	{
		type: 'link',
		cardData: {
			href: 'https://example.com',
			title: 'Example',
			domain: 'example.com',
			image: art('corgi'),
			showBackgroundImage: true
		},
		media: true
	},
	{
		type: 'link',
		cardData: { href: 'https://example.com', title: 'Plain link', domain: 'example.com' }
	},
	{
		type: 'link',
		cardData: {
			href: 'https://example.com',
			title: 'Editorial',
			image: art('arrival'),
			look: 'editorial'
		}
	},
	{ type: 'text', cardData: { text: 'Some **text** in a card with a few words.' } },
	{ type: 'text', cardData: { text: 'Highlight look', look: 'highlight' } },
	{ type: 'section', cardData: { text: 'Heading', verticalAlign: 'bottom' }, color: 'transparent' },
	{ type: 'button', cardData: { href: 'https://example.com', text: 'Button' } },
	{
		type: 'button',
		cardData: { href: 'https://example.com', text: 'Billboard', look: 'billboard' }
	},
	{
		type: 'bigsocial',
		cardData: { href: 'https://github.com/ada', platform: 'github', color: '181717' }
	},
	{
		type: 'bigsocial',
		cardData: { href: 'https://github.com/ada', platform: 'github', color: '181717', look: 'brand' }
	},
	{ type: 'clock', cardData: { timezone: 'Europe/Berlin' } },
	{ type: 'clock', cardData: { timezone: 'Europe/Berlin', look: 'analog' } },
	{ type: 'countdown', cardData: { targetDate: '2027-06-01T00:00:00.000Z', look: 'calendar' } },
	{
		type: 'vcard',
		cardData: {
			displayName: 'Ada',
			vcard: 'BEGIN:VCARD\nVERSION:3.0\nFN:Ada Lovelace\nEMAIL:ada@example.com\nEND:VCARD',
			look: 'portrait'
		}
	},
	{
		type: 'youtubeVideo',
		cardData: {
			youtubeId: 'dQw4w9WgXcQ',
			poster: art('leo'),
			href: 'https://youtu.be/dQw4w9WgXcQ'
		},
		media: true
	},
	{ type: 'gif', cardData: { url: '' }, media: true },
	{
		type: 'spotify-list-embed',
		cardData: { spotifyType: 'album', spotifyId: '4aawyAB9vmqN3uQ7FjRGTy' }
	},
	{
		type: 'apple-music-embed',
		cardData: { appleMusicStorefront: 'us', appleMusicType: 'album', appleMusicId: '1' }
	},
	{ type: 'bandcamp-embed', cardData: { href: 'https://band.bandcamp.com/album/x' } },
	{ type: 'soundcloud-embed', cardData: { href: 'https://soundcloud.com/a/b' } },
	{ type: 'plyr-fm', cardData: { href: PLYR }, media: true },
	{ type: 'plyr-fm', cardData: { href: PLYR, look: 'artwork' }, media: true },
	{ type: 'plyr-fm', cardData: { href: PLYR, look: 'vinyl' }, media: true },
	{
		type: 'plyr-fm-collection',
		cardData: {
			href: 'https://plyr.fm/embed/album/alb_bbbbbbbbbbbbbbbbbbbbbbbb.3release',
			look: 'album'
		},
		w: 4,
		h: 5
	},
	{ type: 'livestreamEmbed', cardData: { href: 'https://stream.place/ada.example' }, media: true },
	{
		type: 'latestLivestream',
		cardData: {},
		loaded: {
			createdAt: iso(600),
			title: 'Stream',
			thumb: art('up'),
			href: 'https://stream.place/ada'
		},
		media: true
	},
	{ type: 'fluid-text', cardData: { text: 'Fluid', fontSize: '0.3' }, color: 'accent' },
	{
		type: 'githubProfile',
		cardData: { user: 'ada', href: 'https://github.com/ada' },
		loaded: {
			login: 'ada',
			avatarUrl: art('leo'),
			followers: { totalCount: 3 },
			contributionsCollection: {
				contributionCalendar: {
					totalContributions: 12,
					weeks: Array.from({ length: 20 }, (_, w) => ({
						contributionDays: Array.from({ length: 7 }, (_, d) => ({
							date: new Date(Date.UTC(2026, 0, 1 + w * 7 + d)).toISOString().slice(0, 10),
							contributionCount: (w + d) % 4,
							color: ['#ebedf0', '#9be9a8', '#40c463', '#30a14e'][(w + d) % 4]
						}))
					}))
				}
			}
		}
	},
	{
		type: 'githubContributors',
		cardData: { owner: 'o', repo: 'r' },
		loaded: [1, 2, 3, 4, 5].map((i) => ({
			username: `dev${i}`,
			avatarUrl: art('corgi'),
			contributions: 10 - i,
			anonymous: false
		}))
	},
	{ type: 'latestPost', cardData: {}, loaded: { feed: [{ post: post(1, art('rumours')) }] } },
	{
		type: 'latestPost',
		cardData: { look: 'media' },
		loaded: { feed: [{ post: post(2, art('rumours')) }] }
	},
	{
		type: 'pinnedPost',
		cardData: {},
		loaded: { post: post(4, art('abbey-road')), state: 'pinned' }
	},
	{
		type: 'blueskyPost',
		cardData: { uri: `at://${DID}/app.bsky.feed.post/p3` },
		loaded: post(3, art('abbey-road'))
	},
	{
		type: 'blueskyFeed',
		cardData: {},
		loaded: { feed: [1, 2, 3].map((i) => ({ post: post(i) })) }
	},
	{
		type: 'blueskyMedia',
		cardData: { image: { fullsize: art('spirited-away'), alt: '' }, href: 'https://bsky.app' },
		media: true
	},
	{
		type: 'publicationList',
		cardData: {},
		loaded: [1, 2, 3].map((i) => ({
			href: `https://blog.example/${i}`,
			title: `Post ${i}`,
			date: iso(i * 1440)
		}))
	},
	{
		type: 'rssFeed',
		cardData: { href: 'https://blog.example/feed.xml' },
		loaded: [1, 2].map((i) => ({
			href: `https://blog.example/${i}`,
			title: `Entry ${i}`,
			date: iso(i * 1440),
			image: art('toy-story')
		}))
	},
	{ type: 'recentTealFMPlays', cardData: {}, loaded: tracks(4) },
	{ type: 'recentTealFMPlays', cardData: { look: 'artwork' }, loaded: tracks(2), media: true },
	{ type: 'recentTealFMPlays', cardData: { look: 'vinyl' }, loaded: tracks(2) },
	{
		type: 'recentRockskyPlays',
		cardData: { look: 'shelf' },
		loaded: [1, 2, 3].map((i) => ({
			uri: `at://${DID}/app.rocksky.scrobble/${i}`,
			value: {
				title: `Song ${i}`,
				artist: 'Band',
				albumArtUrl: art('rumours'),
				createdAt: iso(i * 50)
			}
		}))
	},
	{
		type: 'npmxLikes',
		cardData: {},
		loaded: [1, 2].map((i) => ({
			uri: `x${i}`,
			value: { subjectRef: `https://npmx.dev/package/kit${i}`, createdAt: iso(i * 90) }
		}))
	},
	{
		type: 'recentPopfeedReviews',
		cardData: { look: 'featured' },
		loaded: [1, 2].map((i) => ({
			uri: `at://${DID}/social.popfeed.feed.review/${i}`,
			value: { title: `Film ${i}`, rating: 8, posterUrl: art('arrival'), createdAt: iso(i * 1440) }
		})),
		media: true
	},
	{
		type: 'recentPopfeedReviews',
		cardData: {},
		loaded: [1, 2, 3].map((i) => ({
			uri: `at://${DID}/social.popfeed.feed.review/${i}`,
			value: { title: `Film ${i}`, rating: 8, posterUrl: art('arrival'), createdAt: iso(i * 1440) }
		}))
	},
	{ type: 'atprotocollections', cardData: {}, loaded: ['bsky.app', 'atmo.page', 'tangled.org'] },
	{
		type: 'bufoStatus',
		cardData: {},
		loaded: { statuses: [{ emoji: '🙂', rkey: 'a', createdAt: iso(5) }] }
	},
	{ type: 'atmochiPet', cardData: {}, loaded: null },
	{
		type: 'forMyActivity',
		cardData: {},
		loaded: {
			uri: `at://${DID}/space.for-my.activity/3run`,
			sport: 'run',
			title: 'Sunday long run along the canal and back through the park',
			start: now - 86_400_000,
			offset: 60,
			dayOnly: false,
			distance: 18_240,
			movingTime: 5_712,
			elevationGain: 142,
			...KIMBIA,
			route: Array.from({ length: 60 }, (_, i) => {
				const t = (i / 59) * Math.PI * 2;
				const r = 1 + 0.25 * Math.sin(3 * t);
				return [48.85 + 0.012 * r * Math.sin(t), 2.33 + 0.02 * r * Math.cos(t)];
			})
		}
	},
	{
		type: 'forMyActivity',
		cardData: { uri: `at://${DID}/space.for-my.activity/3marathon`, look: 'miles' },
		loaded: {
			uri: `at://${DID}/space.for-my.activity/3marathon`,
			sport: 'run',
			title: 'Paris Marathon',
			start: Date.UTC(2026, 3, 12, 6, 15),
			offset: 120,
			dayOnly: false,
			distance: 42_195,
			movingTime: 12_480,
			officialTimeMs: 12_521_000,
			elevationGain: 96,
			...KIMBIA
		}
	},
	{
		type: 'forMyWeek',
		cardData: {},
		// Relative to the browser's clock: the card counts the visitor's last 7 days.
		loaded: (
			[
				[0, 'run', 8_200, 2_520, 60],
				[1, 'ride', 42_500, 5_400, 410],
				[3, 'run', 10_100, 3_060, 85],
				[4, 'swim', 1_800, 2_280, 0],
				[6, 'run', 18_240, 5_712, 142]
			] as const
		).map(([daysAgo, sport, distance, movingTime, elevationGain], i) => ({
			uri: `at://${DID}/space.for-my.activity/3week${i}`,
			...KIMBIA,
			sport,
			start: Date.now() - daysAgo * 86_400_000,
			dayOnly: false,
			distance,
			movingTime,
			elevationGain
		}))
	},
	{
		type: 'event',
		cardData: { uri: `at://${DID}/community.lexicon.calendar.event/e1` },
		loaded: {
			name: 'Meetup',
			mode: 'community.lexicon.calendar.event#inperson',
			status: 'community.lexicon.calendar.event#scheduled',
			startsAt: '2027-02-10T18:00:00.000Z'
		},
		media: true
	},
	{
		type: 'event',
		cardData: { uri: `at://${DID}/community.lexicon.calendar.event/e1`, look: 'ticket' },
		loaded: { name: 'Meetup', startsAt: '2027-02-10T18:00:00.000Z' }
	},
	{ type: 'upcomingEvents', cardData: {}, loaded: { events: [] } },
	{
		type: 'grain-gallery',
		cardData: { galleryUri: `at://${DID}/social.grain.gallery/g` },
		loaded: {
			title: 'Gallery',
			partial: false,
			photos: ['lisbon', 'corgi', 'up'].map((n) => ({ src: art(n), alt: n, ratio: 1.5 }))
		},
		media: true
	},
	{
		type: 'mapLocation',
		cardData: { lat: 52.5, lon: 13.4, zoom: 10, name: 'Berlin' },
		media: true
	},
	{ type: 'video', cardData: { video: blob('bafyvideo') }, media: true },
	{
		type: 'mapLocation',
		cardData: { lat: 52.5, lon: 13.4, zoom: 10, name: 'Berlin', look: 'watercolor' },
		media: true
	},
	// Still drawn by the legacy card components (`CardDefinitionsByType`).
	{
		type: 'friends',
		cardData: { friends: [DID] },
		loaded: [{ did: DID, handle: 'ada.example', displayName: 'Ada', avatar: art('corgi') }]
	},
	{
		type: 'margin',
		cardData: {},
		loaded: [
			{
				type: 'bookmark',
				uri: `at://${DID}/at.margin.bookmark/1`,
				value: { source: 'https://example.com', title: 'Bookmark' },
				createdAt: iso(90)
			}
		]
	},
	{ type: 'statusphere', cardData: { emoji: '🌈' } },
	{ type: 'dino-game', cardData: {} },
	{ type: 'tetris', cardData: {} },
	{
		type: 'guestbook',
		cardData: {
			uri: `at://${DID}/app.bsky.feed.post/3kguest`,
			href: 'https://bsky.app/profile/ada.example/post/3kguest'
		},
		loaded: [1, 2, 3].map((i) => ({ $type: 'app.bsky.feed.defs#threadViewPost', post: post(i) }))
	},
	{
		type: 'listenbrainzRecentListens',
		cardData: { username: 'ada' },
		loaded: [1, 2, 3].map((i) => ({
			listened_at: Math.floor(now / 1000) - i * 1800,
			track_metadata: { artist_name: 'Band', track_name: `Listen ${i}` }
		}))
	},
	// Live only: offline it shows its settled empty state.
	{ type: 'listenbrainzNowPlaying', cardData: { username: 'ada' } },
	{
		type: 'rpgActor',
		cardData: {},
		loaded: {
			url: art('corgi'),
			sprite: {
				rows: 4,
				columns: 3,
				frames: 3,
				width: 48,
				height: 64,
				frameWidth: 16,
				frameHeight: 16
			}
		}
	},
	{
		type: 'upcomingRsvps',
		cardData: {},
		loaded: {
			rsvps: [1, 2].map((i) => ({
				event: { name: `Gathering ${i}`, startsAt: `2027-0${i + 2}-10T18:00:00.000Z` },
				rkey: `r${i}`,
				hostDid: DID,
				hostProfile: { did: DID, handle: 'ada.example', displayName: 'Ada', hasBlento: true },
				status: i === 1 ? 'going' : 'interested',
				eventUri: `at://${DID}/community.lexicon.calendar.event/r${i}`
			}))
		}
	},
	{
		type: 'sembleCollection',
		cardData: { handle: 'ada.example', collectionRkey: '3kcoll' },
		loaded: {
			'ada.example/3kcoll': {
				name: 'Reading list',
				cards: [
					{ uri: 'a', type: 'URL', url: 'https://example.com/a', title: 'On corners' },
					{ uri: 'b', type: 'NOTE', text: 'A note with a few words in it.' }
				]
			}
		}
	},
	{
		type: 'draw',
		cardData: {
			viewBox: '0 0 100 100',
			strokesJson: JSON.stringify([
				{ points: [10, 30, 50, 70, 90].map((x, i) => [x, i % 2 ? 30 : 70, 0.5]), size: 4 }
			])
		}
	}
];
/** Leaves with their own bodies (`Leaf.body`), not a card component. */
export const BODIES = [
	...([undefined, 'grid', 'carousel', 'headlines', 'list', 'featured'] as const).map((view) => ({
		kind: 'list' as const,
		view,
		entries: [1, 2, 3].map((i) => ({
			kind: 'link',
			href: `https://blog.example/${i}`,
			title: ['Sketches from Lisbon', 'A weekend in Porto', 'Notes from the ferry'][i - 1],
			description: 'Travel notes, photographs and drawings.',
			date: iso(i * 1440),
			image: art('lisbon')
		}))
	})),
	{
		kind: 'document',
		document: { title: 'A document', html: '<p>Words.</p>', coverImage: art('up') }
	},
	{
		kind: 'social',
		group: {
			links: ['github', 'bluesky', 'instagram'].map((platform) => ({
				href: `https://${platform}.com/ada`,
				platform
			})),
			align: 'center',
			verticalAlign: 'center'
		}
	},
	{ kind: 'image', src: art('toy-story'), alt: 'Image body', invertInDark: false, zoom: true },
	{ kind: 'fallback', title: 'Fallback', description: 'Unknown content' },
	// Offline the tile cannot load: this draws its failed state.
	{
		kind: 'webtile',
		pointer: {
			uri: `at://${DID}/ing.dasl.masl/3ktile`,
			did: DID,
			rkey: '3ktile'
		},
		title: 'A small app'
	}
] as const;
