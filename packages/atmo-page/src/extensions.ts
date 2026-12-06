/**
 * Blento-only content types (decision 52): one `app.blento.content.<name>` definition per card
 * that other renderers cannot be expected to support. This table is the source for the lexicon
 * JSON under `lexicons/app/blento/content/` (`pnpm generate`) and is used by the migration.
 */

/** Field shorthand: s string, i integer, b boolean, plus Lexicon string formats and refs. */
export type FieldType =
	| 's'
	| 'i'
	| 'b'
	| 'uri'
	| 'at-uri'
	| 'datetime'
	| 'at-identifier[]'
	| 'blob'
	| 'aspectRatio'
	| 'unknown';

export interface ExtensionDef {
	description: string;
	/** `widget`: toys and widgets. `external`: reads a non-Atmosphere API. `atmosphere`: Blento's
	 * view of Atmosphere data that the node declares as `inputs`. */
	group: 'widget' | 'external' | 'atmosphere';
	fields?: Record<string, FieldType | [FieldType, string]>;
}

export const EXTENSION_NAMESPACE = 'app.blento.content';

export const extensions = {
	// Toys and widgets
	dinoGame: { group: 'widget', description: 'A small jumping-dinosaur game.' },
	tetris: { group: 'widget', description: 'A playable falling-blocks game.' },
	clock: {
		group: 'widget',
		description: 'The current time in a time zone.',
		fields: { timezone: ['s', 'IANA time zone name. Absent: the visitor’s own.'] }
	},
	countdown: {
		group: 'widget',
		description: 'A countdown to a date.',
		fields: { targetDate: 'datetime' }
	},
	drawing: {
		group: 'widget',
		description: 'A freehand drawing.',
		fields: {
			strokes: ['s', 'JSON array of strokes, each `{ points: [x, y, pressure][], size }`.'],
			viewBox: 's',
			strokeWidth: 'i',
			locked: 'b'
		}
	},
	vcard: {
		group: 'widget',
		description: 'A contact card visitors can download.',
		fields: { vcard: ['s', 'vCard 4.0 text.'], displayName: 's' }
	},
	secretImage: {
		group: 'widget',
		description: 'An image that is only shown after the visitor enters a password.',
		fields: {
			image: ['blob', 'The encrypted image.'],
			preview: ['s', 'A tiny blurred preview as a data URL.']
		}
	},
	guestbook: {
		group: 'widget',
		description: 'Replies to one Bluesky post, shown as a guestbook.',
		fields: { post: 'at-uri' }
	},
	video: {
		group: 'widget',
		description: 'A video stored as a blob in the page’s repository.',
		fields: { video: 'blob', aspectRatio: 'aspectRatio', alt: 's' }
	},
	rawImage: {
		group: 'widget',
		description:
			'An image blob whose stored type is not `image/*` (for example an SVG uploaded as XML). A writer re-uploads it with the right type and stores a `page.atmo.content#image` instead.',
		fields: { image: 'blob', alt: 's', aspectRatio: 'aspectRatio' }
	},
	hero: {
		group: 'widget',
		description: 'Content of a hero section: headline, subtitle, badge and button.',
		fields: {
			title: 's',
			subtitle: 's',
			badge: 's',
			buttonText: 's',
			buttonUri: 's',
			showBadge: 'b',
			showSubtitle: 'b',
			showButton: 'b'
		}
	},

	// Cards that read non-Atmosphere APIs through Blento's own loaders
	githubProfile: {
		group: 'external',
		description: 'A GitHub profile with its contribution graph.',
		fields: { user: 's' }
	},
	githubContributors: {
		group: 'external',
		description: 'The contributors of a GitHub repository.',
		fields: { owner: 's', repo: 's', layout: 's', shape: 's' }
	},
	lastfmProfile: {
		group: 'external',
		description: 'A Last.fm profile.',
		fields: { username: 's' }
	},
	lastfmRecentTracks: {
		group: 'external',
		description: 'Recently played tracks from Last.fm.',
		fields: { username: 's' }
	},
	lastfmTopAlbums: {
		group: 'external',
		description: 'Top albums from Last.fm.',
		fields: { username: 's', period: 's', layout: 's' }
	},
	lastfmTopTracks: {
		group: 'external',
		description: 'Top tracks from Last.fm.',
		fields: { username: 's', period: 's' }
	},
	listenbrainzNowPlaying: {
		group: 'external',
		description: 'The track a ListenBrainz user is playing now.',
		fields: { username: 's' }
	},
	listenbrainzRecentListens: {
		group: 'external',
		description: 'Recent listens from ListenBrainz.',
		fields: { username: 's' }
	},
	rssFeed: {
		group: 'external',
		description: 'The latest items of an RSS or Atom feed.',
		fields: { feedUrl: 'uri', title: 's', itemCount: 'i', showDescription: 'b' }
	},

	// Blento's views of Atmosphere data; the data itself is declared in the node's `inputs`
	latestPost: { group: 'atmosphere', description: 'The owner’s latest Bluesky post.' },
	blueskyFeed: {
		group: 'atmosphere',
		description: 'Recent Bluesky posts of an account.',
		fields: { handle: ['s', 'Absent: the page owner.'] }
	},
	blueskyMedia: {
		group: 'atmosphere',
		description: 'One image or video taken from a Bluesky post.',
		fields: {
			uri: ['uri', 'Link to the post.'],
			image: ['unknown', 'An `app.bsky.embed.images#viewImage`.'],
			video: ['unknown', 'An `app.bsky.embed.video#view`.']
		}
	},
	atprotoCollections: {
		group: 'atmosphere',
		description: 'The Atmosphere apps the owner has records for.'
	},
	statusphere: {
		group: 'atmosphere',
		description: 'A status emoji: a fixed one, or the owner’s latest `xyz.statusphere.status`.',
		fields: { emoji: 's' }
	},
	bufoStatus: {
		group: 'atmosphere',
		description: 'The owner’s latest `io.zzstoatzz.status.record`.'
	},
	popfeedReviews: {
		group: 'atmosphere',
		description: 'Recent film and TV reviews (`social.popfeed.feed.review`).'
	},
	rpgActor: { group: 'atmosphere', description: 'The owner’s RPG character (`actor.rpg.sprite`).' },
	friends: {
		group: 'atmosphere',
		description: 'A hand-picked list of accounts.',
		fields: { friends: 'at-identifier[]' }
	},
	tealfmPlays: {
		group: 'atmosphere',
		description: 'Recently played music (`fm.teal.alpha.feed.play`).'
	},
	rockskyPlays: {
		group: 'atmosphere',
		description: 'Recently played music (`app.rocksky.scrobble`).'
	},
	upcomingEvents: {
		group: 'atmosphere',
		description: 'Upcoming events the owner hosts (`community.lexicon.calendar.event`).'
	},
	upcomingRsvps: {
		group: 'atmosphere',
		description: 'Upcoming events the owner is going to (`community.lexicon.calendar.rsvp`).'
	},
	margin: {
		group: 'atmosphere',
		description: 'Bookmarks, annotations and highlights from Margin (`at.margin.*`).',
		fields: { showBookmarks: 'b', showAnnotations: 'b', showHighlights: 'b' }
	},
	sembleCollection: {
		group: 'atmosphere',
		description: 'A Semble collection (`network.cosmik.collection`).',
		fields: { handle: 's', rkey: 's' }
	},
	latestLivestream: {
		group: 'atmosphere',
		description: 'The owner’s latest stream.place livestream (`place.stream.livestream`).'
	},
	germDM: {
		group: 'atmosphere',
		description: 'A button to message the owner on Germ (`com.germnetwork.declaration`).'
	},
	npmxLikes: { group: 'atmosphere', description: 'Packages the owner liked on npmx.' },
	roomyChat: {
		group: 'atmosphere',
		description: 'A Roomy chat room.',
		fields: { spaceId: 's', roomId: 's' }
	}
} satisfies Record<string, ExtensionDef>;

export type ExtensionName = keyof typeof extensions;

export function extensionType(name: ExtensionName): `app.blento.content.${ExtensionName}` {
	return `${EXTENSION_NAMESPACE}.${name}`;
}

function property(spec: FieldType | [FieldType, string]): Record<string, unknown> {
	const [type, description] = Array.isArray(spec) ? spec : [spec, undefined];
	const base: Record<string, unknown> = (() => {
		switch (type) {
			case 's':
				return { type: 'string', maxLength: 300000 };
			case 'i':
				return { type: 'integer' };
			case 'b':
				return { type: 'boolean' };
			case 'uri':
			case 'at-uri':
			case 'datetime':
				return { type: 'string', format: type };
			case 'at-identifier[]':
				return {
					type: 'array',
					maxLength: 500,
					items: { type: 'string', format: 'at-identifier' }
				};
			case 'blob':
				return { type: 'blob', accept: ['*/*'], maxSize: 100000000 };
			case 'aspectRatio':
				return { type: 'ref', ref: 'page.atmo.defs#aspectRatio' };
			case 'unknown':
				return { type: 'unknown' };
		}
	})();
	return description ? { ...base, description } : base;
}

/** The Lexicon document for one extension content type. */
export function extensionLexicon(name: ExtensionName): Record<string, unknown> {
	const def: ExtensionDef = extensions[name];
	const note =
		def.group === 'widget'
			? ''
			: def.group === 'external'
				? ' Loaded by Blento itself from a non-Atmosphere API.'
				: ' The data is declared in the node’s `inputs`.';
	return {
		lexicon: 1,
		id: extensionType(name),
		description:
			'Blento-specific page content. Not part of the portable `page.atmo` vocabulary: other renderers show the node’s `fallback` or omit it.',
		defs: {
			main: {
				type: 'object',
				description: def.description + note,
				properties: Object.fromEntries(
					Object.entries(def.fields ?? {}).map(([key, spec]) => [key, property(spec)])
				)
			}
		}
	};
}
