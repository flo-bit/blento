/**
 * The reads behind the recorded fixtures. `pnpm record` runs each one against the live services
 * and stores every response in `test/recordings/<name>.json`; the tests replay them.
 * All of it is public data, mostly of the account flo-bit.dev.
 */
import { ATMO_RSVP, BSKY_APPVIEW, TOOLS_ATMO } from '../src/contracts.ts';
import type { ResolveContext } from '../src/types.ts';

export const OWNER = 'did:plc:257wekqxg4hyapkq6k47igmp';
export const PUBLICATION = `at://${OWNER}/site.standard.publication/blento.self`;
export const ARTICLES = `at://${OWNER}/site.standard.publication/3n3pl56j4vsn4`;
export const ARTICLE = '3n3pmtbdswkjf';
export const POST = `at://${OWNER}/app.bsky.feed.post/3n3xbk5y5msvg`;
export const ITEM_PAGE = `at://${OWNER}/page.atmo.page/3mfx2cccccc2d`;

const S = 'page.atmo.source#';
const owner = { $type: `${S}ownerDid` } as const;
const endpoint = (uri: string) => ({ $type: `${S}endpoint`, uri }) as const;
export const query = <M extends string>(
	method: M,
	params: Record<string, unknown>,
	target: { $type: string; [key: string]: unknown } = endpoint(BSKY_APPVIEW)
) => ({ $type: `${S}query` as const, target, method, params });
const records = (collection: string, limit?: number, order?: string) => ({
	$type: `${S}repoRecords`,
	collection,
	...(limit ? { limit } : {}),
	...(order ? { order } : {})
});
const list = (source: unknown, binding: Record<string, unknown>, maxItems?: number) => ({
	inputs: [{ name: 'main', source }],
	generatedChildren: { input: 'main', binding, ...(maxItems ? { maxItems } : {}) }
});

export interface Scenario {
	/** Extra context: route parameters, budgets. */
	ctx?: Partial<ResolveContext>;
	/** A single source, for `resolveSource`. */
	source?: unknown;
	/** A node, for `resolveNode`. */
	node?: { inputs?: unknown[]; generatedChildren?: unknown; content?: unknown };
}

export const scenarios = {
	// #repoRecords
	statuses: { source: records('xyz.statusphere.status', 5), ctx: { budget: { pageSize: 2 } } },
	statusesOldest: { source: records('xyz.statusphere.status', 2, 'rkeyAsc') },
	// #query → #endpoint
	authorFeed: {
		source: query('app.bsky.feed.getAuthorFeed', {
			actor: owner,
			filter: 'posts_no_replies',
			limit: 3
		})
	},
	feedPages: {
		source: query('app.bsky.feed.getAuthorFeed', {
			actor: owner,
			filter: 'posts_no_replies',
			limit: 2
		})
	},
	githubProfile: {
		source: query('tools.atmo.api.getGithubProfile', { user: 'flo-bit' }, endpoint(TOOLS_ATMO))
	},
	githubContributors: {
		source: query(
			'tools.atmo.api.getGithubContributors',
			{ owner: 'flo-bit', repo: 'blento', limit: 5 },
			endpoint(TOOLS_ATMO)
		)
	},
	nowPlaying: {
		source: query(
			'tools.atmo.api.getListenbrainzNowPlaying',
			{ user: 'volpit' },
			endpoint(TOOLS_ATMO)
		)
	},
	recentListens: {
		source: query(
			'tools.atmo.api.getListenbrainzRecentListens',
			{ user: 'volpit', limit: 3 },
			endpoint(TOOLS_ATMO)
		)
	},
	rssFeed: {
		source: query(
			'tools.atmo.api.getRssFeed',
			{ url: 'https://j4nk.dev/feed.rss', limit: 3 },
			endpoint(TOOLS_ATMO)
		)
	},
	authoredEvents: {
		source: query(
			'rsvp.atmo.event.listAuthored',
			{ actor: owner, limit: 2, hydrateRsvps: 2, profiles: true },
			endpoint(ATMO_RSVP)
		)
	},
	// A method this package has no validator for.
	unknownMethod: { source: query('app.bsky.graph.getFollows', { actor: owner, limit: 2 }) },
	// #query → #didService, #pds
	didService: {
		source: query(
			'app.bsky.actor.getProfile',
			{ actor: owner },
			{ $type: `${S}didService`, did: 'did:web:api.bsky.app', id: '#bsky_appview' }
		)
	},
	describeRepo: {
		source: query('com.atproto.repo.describeRepo', { repo: owner }, { $type: `${S}pds` })
	},
	// #recordRef
	recordUri: { source: { $type: 'page.atmo.content#recordRef', uri: POST } },
	routeRecord: {
		ctx: { routeParams: { rkey: ARTICLE } },
		source: {
			$type: 'page.atmo.content#recordRef',
			context: {
				$type: `${S}routeRecord`,
				collection: 'site.standard.document',
				filter: { $type: `${S}documentFilter`, publication: ARTICLES }
			}
		}
	},
	latestRecord: {
		source: {
			$type: 'page.atmo.content#recordRef',
			context: { $type: `${S}latestRecord`, collection: 'xyz.statusphere.status' }
		}
	},
	// A context value inside query parameters: the thread of the newest post.
	latestThread: {
		source: query('app.bsky.feed.getPostThread', {
			uri: { $type: `${S}latestRecord`, collection: 'app.bsky.feed.post' },
			depth: 1,
			parentHeight: 0
		})
	},
	// bindings
	documents: {
		ctx: { budget: { pageSize: 4 } },
		node: list(
			records('site.standard.document', 4),
			{ $type: 'page.atmo.binding#documents', publication: PUBLICATION, itemPage: ITEM_PAGE },
			3
		)
	},
	recordList: {
		node: list(records('fm.teal.alpha.feed.play', 3), {
			$type: 'page.atmo.binding#records',
			view: 'compact'
		})
	},
	upcomingEvents: {
		node: list(records('community.lexicon.calendar.event', 10), {
			$type: 'page.atmo.binding#records',
			view: 'upcoming'
		})
	},
	upcomingRsvps: {
		node: list(records('community.lexicon.calendar.rsvp', 4), {
			$type: 'page.atmo.binding#records',
			view: 'upcoming'
		})
	},
	replies: {
		node: list(query('app.bsky.feed.getPostThread', { uri: POST, depth: 1, parentHeight: 0 }), {
			$type: 'page.atmo.binding#items',
			path: 'thread.replies',
			view: 'post'
		})
	},
	profiles: {
		node: list(
			query('app.bsky.actor.getProfiles', { actors: [owner, 'did:plc:z72i7hdynmk6r22z27h6tvur'] }),
			{ $type: 'page.atmo.binding#items', path: 'profiles', view: 'profile' }
		)
	},
	// content#view: one object from an input.
	view: {
		node: {
			content: { $type: 'page.atmo.content#view', input: 'github' },
			inputs: [
				{
					name: 'github',
					source: query(
						'tools.atmo.api.getGithubProfile',
						{ user: 'flo-bit' },
						endpoint(TOOLS_ATMO)
					),
					freshness: { maxAge: 3600 }
				}
			]
		}
	}
} satisfies Record<string, Scenario>;

export type ScenarioName = keyof typeof scenarios;
