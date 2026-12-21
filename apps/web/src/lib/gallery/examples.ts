/**
 * Examples for the card gallery. `settings` are what the editor stores for the card; `saved` is
 * what the published page loaded for it, kept here so every card has something to show without
 * the network. An example with `owner` can also be read live from that public account through the
 * card's own browser loader. Local media only; see docs/Testing.md#card-gallery.
 */
import { FIXTURES } from '../../../e2e/fixtures/corners/cards.ts';

export interface Example {
	id: string;
	name: string;
	settings: Record<string, unknown>;
	/** What `load` returned for the card, keyed as the view reads it (`LOADED_KEYS`). */
	saved?: unknown;
	/** The page owner: whose records a card of the owner's data reads (posts, plays, events). */
	owner?: { did: string; handle: string };
	/** The card reads a real public source in the browser, so it can be shown live. */
	live?: boolean;
	color?: string;
}

const FLO = { did: 'did:plc:257wekqxg4hyapkq6k47igmp', handle: 'flo-bit.dev' };
const BSKY = { did: 'did:plc:z72i7hdynmk6r22z27h6tvur', handle: 'bsky.app' };
const BERLIN = { did: 'did:plc:oalsdauozmx7wgt4fsb6hzhm', handle: 'atproto.berlin' };
const art = (name: string) => `${globalThis.location?.origin ?? ''}/home/preview/${name}.webp`;
const day = (n: number) => new Date(Date.UTC(2026, 11, 16 - n, 12)).toISOString();
const posts = (texts: string[]) =>
	texts.map((text, i) => ({
		post: {
			uri: `at://${FLO.did}/app.bsky.feed.post/saved${i}`,
			cid: 'bafysaved',
			author: { did: FLO.did, handle: FLO.handle, displayName: 'flo-bit' },
			record: { text, createdAt: day(i) },
			indexedAt: day(i),
			likeCount: 12 - i,
			replyCount: 2,
			repostCount: 1,
			...(i === 0 && {
				embed: {
					$type: 'app.bsky.embed.images#view',
					images: [
						{
							thumb: art('harbor'),
							fullsize: art('harbor'),
							alt: 'Fishing boats in Corricella',
							aspectRatio: { width: 4, height: 3 }
						}
					]
				}
			})
		}
	}));
const plays = [
	['Hey Boy Hey Girl', 'The Chemical Brothers'],
	['Teardrop', 'Massive Attack'],
	['Windowlicker', 'Aphex Twin'],
	['Midnight City', 'M83']
].map(([trackName, artistName], i) => ({
	uri: `at://${FLO.did}/fm.teal.alpha.feed.play/saved${i}`,
	value: { trackName, artists: [{ artistName }], playedTime: day(i) }
}));

const curated: Record<string, Example[]> = {
	link: [
		{
			id: 'blog',
			name: 'Article',
			settings: {
				href: 'https://overreacted.io/a-social-filesystem/',
				title: 'A Social Filesystem',
				description: 'Formats over apps.',
				domain: 'overreacted.io',
				image: art('coast')
			}
		},
		{
			id: 'long',
			name: 'Long title',
			settings: {
				href: 'https://atmo.page',
				title:
					'Make a website that feels like you, with cards for everything you post, watch, listen to and make',
				domain: 'atmo.page'
			}
		}
	],
	text: [
		{
			id: 'note',
			name: 'Note',
			settings: { text: 'Mostly **photos** from walks along the coast, and a few things I made.' }
		},
		{
			id: 'long',
			name: 'Long text',
			settings: {
				text: 'A longer paragraph to see how the card clamps and scrolls. '.repeat(8).trim()
			}
		}
	],
	image: [
		{
			id: 'landscape',
			name: 'Landscape',
			settings: { image: art('coast'), alt: 'Surf on a black sand beach' }
		},
		{
			id: 'portrait',
			name: 'Portrait',
			settings: { image: art('architecture'), alt: 'Concrete stairs' }
		},
		{ id: 'missing', name: 'Missing image', settings: { image: '/gallery-missing.webp', alt: '' } }
	],
	button: [
		{
			id: 'cta',
			name: 'Call to action',
			settings: { href: 'https://atmo.page', text: 'Say hello' }
		}
	],
	section: [
		{ id: 'heading', name: 'Heading', settings: { text: 'Recent work', verticalAlign: 'bottom' } }
	],
	bigsocial: [
		{
			id: 'bluesky',
			name: 'Bluesky',
			settings: {
				href: 'https://bsky.app/profile/flo-bit.dev',
				platform: 'bluesky',
				color: '1185FE'
			}
		},
		{
			id: 'github',
			name: 'GitHub',
			settings: { href: 'https://github.com/flo-bit', platform: 'github', color: '181717' }
		}
	],
	clock: [{ id: 'tokyo', name: 'Tokyo', settings: { timezone: 'Asia/Tokyo' } }],
	countdown: [
		{ id: 'launch', name: 'New year', settings: { targetDate: '2027-01-01T00:00:00.000Z' } }
	],
	latestPost: [
		{
			id: 'flo',
			live: true,
			name: 'flo-bit.dev',
			owner: FLO,
			settings: {},
			saved: { feed: posts(['Spent the afternoon on the harbor. More photos soon.']) }
		}
	],
	pinnedPost: [
		{
			id: 'flo',
			live: true,
			name: 'flo-bit.dev',
			owner: FLO,
			settings: {},
			saved: {
				post: posts(['Everything I make lives at atmo.page. Say hi!'])[0].post,
				state: 'pinned'
			}
		}
	],
	blueskyPost: [
		{
			id: 'bluesky',
			name: 'Bluesky post',
			live: true,
			owner: BSKY,
			settings: {
				uri: `at://${BSKY.did}/app.bsky.feed.post/3n4sllz2yc22e`,
				href: 'https://bsky.app/profile/bsky.app/post/3n4sllz2yc22e'
			},
			saved: {
				...posts(['The very first Bluesky community office hours are happening this week.'])[0]
					.post,
				author: { did: BSKY.did, handle: BSKY.handle, displayName: 'Bluesky' },
				uri: `at://${BSKY.did}/app.bsky.feed.post/3n4sllz2yc22e`
			}
		}
	],
	blueskyFeed: [
		{
			id: 'flo',
			live: true,
			name: 'flo-bit.dev',
			owner: FLO,
			settings: {},
			saved: {
				feed: posts([
					'Spent the afternoon on the harbor.',
					'Shipped stickers today: make your own and save the ones you like.',
					'Trying a new way to show playlists on a page.'
				])
			}
		}
	],
	recentTealFMPlays: [
		{ id: 'flo', live: true, name: 'flo-bit.dev', owner: FLO, settings: {}, saved: plays }
	],
	forMyActivity: FIXTURES.filter((fixture) => fixture.type === 'forMyActivity').map(
		(fixture, i) => ({
			id: `fixture-${i}`,
			name: fixture.cardData.uri ? 'A race' : 'Latest',
			settings: { ...fixture.cardData, look: undefined },
			saved: fixture.loaded
		})
	),
	githubProfile: [
		{
			id: 'flo',
			live: true,
			name: 'flo-bit',
			settings: { user: 'flo-bit', href: 'https://github.com/flo-bit' },
			owner: FLO
		}
	],
	githubContributors: [
		{
			id: 'blento',
			live: true,
			name: 'flo-bit/blento',
			owner: FLO,
			settings: { owner: 'flo-bit', repo: 'blento', href: 'https://github.com/flo-bit/blento' }
		}
	],
	event: [
		{
			id: 'berlin',
			live: true,
			name: 'Meetup',
			owner: BERLIN,
			settings: { uri: `at://${BERLIN.did}/community.lexicon.calendar.event/3n3w42xgmjc4e` },
			saved: {
				name: 'ATProto Berlin Holiday Meetup',
				mode: 'community.lexicon.calendar.event#inperson',
				status: 'community.lexicon.calendar.event#scheduled',
				startsAt: '2027-01-15T18:00:00.000Z',
				locations: [
					{
						$type: 'community.lexicon.location.address',
						street: 'Boxhagener Straße 110',
						locality: 'Berlin',
						country: 'DE'
					}
				]
			}
		}
	],
	rssFeed: [
		{
			id: 'overreacted',
			live: true,
			name: 'overreacted.io',
			owner: FLO,
			settings: { href: 'https://overreacted.io/rss.xml', itemCount: 5, showDescription: true },
			saved: [
				['A Social Filesystem', 'Formats over apps.'],
				['There Are No Instances in atproto', 'One network, many apps.'],
				['Open Social', 'The protocol is the API.']
			].map(([title, description], i) => ({
				title,
				description,
				href: 'https://overreacted.io/',
				date: day(i * 20),
				image: i === 0 ? art('detail') : undefined
			}))
		}
	],
	'plyr-fm-collection': [
		{
			id: 'demos',
			live: true,
			name: 'demos',
			settings: { href: 'https://plyr.fm/embed/album/alb_tebyc5u5qafmrqdmdmdgbb6c.3mkzcirc5wr2s' }
		}
	],
	webtile: [
		{
			id: 'dice',
			live: true,
			name: 'Dice',
			owner: FLO,
			settings: { uri: `at://${FLO.did}/ing.dasl.masl/3n3sba5lgkkon`, title: 'Dice' }
		}
	],
	'plyr-fm': [
		{
			id: 'snow-globe',
			live: true,
			name: 'Snow Globe',
			settings: { href: 'https://plyr.fm/embed/track/trk_tebyc5u5qafmrqdmdmdgbb6c.3n3zelhmhez22' }
		}
	]
};

/** Every addable type has at least one example: curated, else its corner fixture. */
export function examplesOf(type: string): Example[] {
	const own = curated[type];
	if (own) return own;
	const cardType = type === 'social-icons' ? 'bigsocial' : type;
	const fixtures = FIXTURES.filter((fixture) => fixture.type === cardType);
	return fixtures
		.filter(
			(fixture) =>
				fixture === fixtures.find((f) => !f.cardData.look) ||
				!fixtures.some((f) => !f.cardData.look)
		)
		.slice(0, 1)
		.map((fixture, i) => ({
			id: `fixture-${i}`,
			name: 'Sample',
			// The Look is the comparison's to choose.
			settings: { ...fixture.cardData, look: undefined },
			saved: fixture.loaded,
			color: fixture.color
		}));
}
