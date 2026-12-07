/**
 * Card data through `@blento/sources` (docs/phase-2.md, PR 2). Each adapter resolves the node a
 * card was mapped from, through the render's one context, and returns the data in the shape that
 * card already reads from `additionalData`, so the card components stay as they are.
 *
 * Cards without an adapter here keep their own loader (`loadAdditionalData`); see `OLD_LOADERS`.
 */
import {
	isMethod,
	isRecord,
	resolveNode,
	resolveSource,
	type BoundItem,
	type RecordEntry,
	type ResolveContext,
	type SourceResult
} from '@blento/sources';
import { getCDNImageBlobUrl } from '#lib/atproto/methods.ts';
import { BSKY_API_URL } from '#lib/atproto/settings.ts';
import type { Item } from '#lib/types.ts';
import { normalizeFeedUrl } from '#lib/cards/content/RSSFeedCard/util.ts';
import { STREAM_PLACE } from './sources.server.ts';
import type { AnyNode } from './item.ts';

type Data = Record<string, unknown>;
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});
const str = (value: unknown): string | undefined =>
	typeof value === 'string' && value !== '' ? value : undefined;

/**
 * Card types that still load through their own `loadData`, and why:
 * - `upcomingRsvps`: one event read per RSVP across many repositories (over 100 requests for an
 *   active account), plus host profiles. Needs an atmo.rsvp query that lists an actor's RSVPs.
 * - `sembleCollection`: the cards of a collection are found by listing two whole collections
 *   (about 7,000 records on bmann.ca). Needs a Semble query.
 * - `grain-gallery`: lists every gallery item of the repository, then one read per photo.
 * - `friends`: the card reads one list for all Friends cards of the page, and each friend costs a
 *   DID document and up to two record reads (Blento name and icon); a page with several cards
 *   used up the 100-request budget of the render. Back with a per-card budget.
 * Everything else that has a `loadData` either has no data in the format yet or is not drawn by
 * the new renderer (retired and removed types become links).
 */
export const OLD_LOADERS = [
	'upcomingRsvps',
	'sembleCollection',
	'grain-gallery',
	'friends'
] as const;

const query = (method: string, params: Data, uri = BSKY_API_URL) => ({
	$type: 'page.atmo.source#query',
	target: { $type: 'page.atmo.source#endpoint', uri },
	method,
	params
});

const loaded = (result: SourceResult | undefined) =>
	result && result.status !== 'unavailable' ? result : undefined;

const values = (items: BoundItem[] | undefined) =>
	(items ?? []).map((item) => (item.kind === 'item' ? item.value : undefined));

/** A record in the shape `listRecords` gave the old loaders. */
const raw = (record: RecordEntry) => ({ uri: record.uri, cid: record.cid, value: record.value });

const records = (items: BoundItem[] | undefined) =>
	(items ?? []).flatMap((item) => (item.kind === 'record' ? [item.record] : []));

const mainInput = (node: AnyNode) =>
	str(obj(node.generatedChildren).input) ?? str(obj(node.content).input) ?? 'main';

const time = (value: unknown) => (typeof value === 'string' ? Date.parse(value) || 0 : 0);

/** GitHub's own shading for a contribution level, as the old API sent it. */
const GITHUB_COLORS = ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'];

const coverRelease = (url: unknown) =>
	/^https:\/\/coverartarchive\.org\/release\/([0-9a-f-]{36})\//.exec(str(url) ?? '')?.[1];

/** A `tools.atmo` listen in the ListenBrainz shape the cards were written for. */
function listen(value: unknown) {
	const entry = obj(value);
	return {
		listened_at: Math.floor(time(entry.playedAt) / 1000),
		track_metadata: {
			artist_name: str(entry.artist) ?? '',
			track_name: str(entry.track) ?? '',
			release_name: str(entry.release),
			// The release of `coverArt`, which Cover Art Archive has. `releaseMbid` often names a
			// release without art (404), which the card would show as a broken image.
			additional_info: { release_mbid: coverRelease(entry.coverArt) }
		}
	};
}

interface Context {
	ctx: ResolveContext;
	did: string;
}

/** What one adapter adds: `key` under the card type's entry, or the whole entry when no key. */
type Result = { key?: string; value: unknown } | undefined;
type Adapter = (node: AnyNode, item: Item, context: Context) => Promise<Result>;

const ADAPTERS: Record<string, Adapter> = {
	async latestPost(node, _item, { ctx }) {
		const { generated } = await resolveNode(node as never, ctx);
		if (!generated || generated.status === 'unavailable') return;
		return { value: { feed: values(generated.items) } };
	},

	async blueskyFeed(node, item, { ctx, did }) {
		const { inputs } = await resolveNode(node as never, ctx);
		const feed = inputs[mainInput(node)];
		if (!isMethod(feed, 'app.bsky.feed.getAuthorFeed')) return;
		const key = str(item.cardData.did) ?? str(item.cardData.handle) ?? did;
		return { key, value: { feed: feed.data.feed, cursor: feed.data.cursor } };
	},

	async guestbook(node, item, { ctx }) {
		const { inputs } = await resolveNode(node as never, ctx);
		const thread = inputs[mainInput(node)];
		if (!isMethod(thread, 'app.bsky.feed.getPostThread')) return;
		const root = obj(thread.data.thread);
		if (root.$type !== 'app.bsky.feed.defs#threadViewPost') return;
		const replies = (Array.isArray(root.replies) ? root.replies : [])
			.filter((reply) => obj(reply).$type === 'app.bsky.feed.defs#threadViewPost')
			.sort(
				(a, b) =>
					time(obj(obj(obj(b).post).record).createdAt) -
					time(obj(obj(obj(a).post).record).createdAt)
			);
		return { key: String(item.cardData.uri), value: replies };
	},

	async githubProfile(node, item, { ctx }) {
		const { inputs } = await resolveNode(node as never, ctx);
		const result = inputs[mainInput(node)];
		if (!isMethod(result, 'tools.atmo.api.getGithubProfile')) return;
		const data = result.data;
		return {
			key: String(item.cardData.user),
			value: {
				login: data.login,
				avatarUrl: data.avatar ?? '',
				contributionsCollection: {
					contributionCalendar: {
						totalContributions: data.totalContributions,
						weeks: data.weeks.map((week) => ({
							contributionDays: week.days.map((day) => ({
								date: day.date,
								contributionCount: day.count,
								color: GITHUB_COLORS[day.level] ?? GITHUB_COLORS[0]
							}))
						}))
					}
				},
				followers: { totalCount: data.followers ?? 0 },
				updatedAt: Date.parse(result.fetchedAt)
			}
		};
	},

	async githubContributors(node, item, { ctx }) {
		const { generated } = await resolveNode(node as never, ctx);
		if (!generated || generated.status === 'unavailable') return;
		return {
			key: `${item.cardData.owner}/${item.cardData.repo}`,
			value: values(generated.items).map((value) => {
				const contributor = obj(value);
				return {
					username: String(contributor.login),
					avatarUrl: str(contributor.avatar) ?? null,
					contributions: Number(contributor.contributions) || 0,
					anonymous: false
				};
			})
		};
	},

	async listenbrainzNowPlaying(node, item, { ctx }) {
		const { inputs } = await resolveNode(node as never, ctx);
		const result = inputs[mainInput(node)];
		if (!isMethod(result, 'tools.atmo.api.getListenbrainzNowPlaying')) return;
		return {
			key: `listenbrainzNowPlaying:${item.cardData.username}`,
			value: result.data.listen ? listen(result.data.listen) : null
		};
	},

	async listenbrainzRecentListens(node, item, { ctx }) {
		const { generated } = await resolveNode(node as never, ctx);
		if (!generated || generated.status === 'unavailable') return;
		return {
			key: `listenbrainzRecentListens:${item.cardData.username}`,
			value: values(generated.items).map(listen)
		};
	},

	async rssFeed(node, item, { ctx }) {
		const { generated } = await resolveNode(node as never, ctx);
		const key = normalizeFeedUrl(String(item.cardData.href ?? ''));
		if (!key || !generated || generated.status === 'unavailable') return;
		return {
			key,
			value: values(generated.items).map((value) => {
				const entry = obj(value);
				return {
					title: String(entry.title),
					href: String(entry.link),
					date: str(entry.date) ?? '',
					description: str(entry.summary)
				};
			})
		};
	},

	async blueskyPost(node, item, { ctx }) {
		// The card shows a post view, which only the AppView has; the record reference names it.
		const uri = str(obj(node.content).uri);
		if (!uri) return;
		const result = await resolveSource(query('app.bsky.feed.getPosts', { uris: [uri] }), ctx);
		if (!isMethod(result, 'app.bsky.feed.getPosts') || !result.data.posts[0]) return;
		return { key: String(item.cardData.uri), value: result.data.posts[0] };
	},

	async event(node, item, { ctx }) {
		const { record } = await resolveNode(node as never, ctx);
		if (!record || record.status === 'unavailable') return;
		return { key: item.id, value: record.data.value };
	},

	async upcomingEvents(node, _item, { ctx }) {
		const { generated } = await resolveNode(node as never, ctx);
		if (!generated || generated.status === 'unavailable') return;
		return {
			value: {
				events: records(generated.items).map((record) => ({
					...obj(record.value),
					rkey: record.rkey
				}))
			}
		};
	},

	async statusphere(node, _item, { ctx }) {
		const { record } = await resolveNode(node as never, ctx);
		if (!record || record.status === 'unavailable') return;
		return { value: raw(record.data) };
	},

	async bufoStatus(_node, _item, { ctx }) {
		// The newest status that has an emoji and has not expired, among the last ten.
		const result = await resolveSource(
			{
				$type: 'page.atmo.source#repoRecords',
				collection: 'io.zzstoatzz.status.record',
				limit: 10
			},
			ctx
		);
		if (result.status === 'unavailable') return;
		const now = Date.now();
		const active = result.data.records
			.map((record) => ({ ...(obj(record.value) as { emoji?: string }), rkey: record.rkey }))
			.map((status) => status as Data & { rkey: string })
			.filter((status) => str(status.emoji) && (!str(status.expires) || time(status.expires) > now))
			.sort((a, b) => time(b.createdAt) - time(a.createdAt));
		return { value: active[0] ?? null };
	},

	async rpgActor(node, _item, { ctx, did }) {
		const { record } = await resolveNode(node as never, ctx);
		if (!record || record.status === 'unavailable') return { value: null };
		const sprite = obj(record.data.value);
		const blob = obj(obj(sprite.spriteSheet).ref).$link;
		if (typeof blob !== 'string') return { value: null };
		// The PDS that answered serves the blob.
		const url = `${record.endpoint}/xrpc/com.atproto.sync.getBlob?did=${did}&cid=${blob}`;
		return { value: { sprite, url } };
	},

	async latestLivestream(node, _item, { ctx, did }) {
		const { record } = await resolveNode(node as never, ctx);
		if (!record || record.status === 'unavailable') return;
		const value = obj(record.data.value);
		const thumb = obj(value.thumb);
		const latest: Data = {
			createdAt: value.createdAt,
			title: value.title,
			thumb: obj(thumb.ref).$link ? getCDNImageBlobUrl({ blob: thumb as never, did }) : undefined,
			href: value.canonicalUrl || value.url,
			online: undefined
		};
		const segments = await resolveSource(
			query('place.stream.live.getSegments', { userDID: did }, STREAM_PLACE),
			ctx
		);
		const start = obj(
			obj(obj((segments.data as Data | undefined)?.segments as never)[0]).record
		).startTime;
		if (segments.status !== 'unavailable' && typeof start === 'string') {
			latest.online = Date.now() - Date.parse(start) <= 5 * 60 * 1000;
		}
		return { value: latest };
	},

	async atprotocollections(node, _item, { ctx }) {
		const { inputs } = await resolveNode(node as never, ctx);
		const result = inputs.main;
		if (!isMethod(result, 'com.atproto.repo.describeRepo')) return;
		const collections = new Set<string>();
		for (const collection of result.data.collections) {
			const split = collection.split('.');
			if (split.length > 1) collections.add(`${split[1]}.${split[0]}`);
		}
		return { value: [...collections] };
	},

	async publicationList(node, _item, { ctx }) {
		const { generated } = await resolveNode(node as never, ctx);
		if (!generated || generated.status === 'unavailable') return;
		const documents = records(generated.items).filter((record) =>
			isRecord(record, 'site.standard.document')
		);
		// Every distinct publication once, all at the same time (shared by the whole render).
		const sites = new Map(
			[...new Set(documents.map((record) => str(obj(record.value).site)))].map((site) => [
				site,
				publicationUrl(ctx, site)
			])
		);
		const byHref = new Map<
			string,
			{ href: string; title: string; description?: string; date: string }
		>();
		for (const record of documents) {
			if (!isRecord(record, 'site.standard.document')) continue;
			const value = record.value;
			const site = await sites.get(str(value.site));
			if (!site) continue;
			const href = `${site}${value.path ?? ''}`;
			const candidate = {
				href,
				title: value.title,
				description: value.description,
				date: value.publishedAt
			};
			const existing = byHref.get(href);
			if (!existing || time(candidate.date) > time(existing.date)) byHref.set(href, candidate);
		}
		return { value: [...byHref.values()].sort((a, b) => time(b.date) - time(a.date)) };
	},

	async npmxLikes(node, _item, { ctx }) {
		return recordList(node, ctx);
	},
	async recentTealFMPlays(node, _item, { ctx }) {
		return recordList(node, ctx);
	},
	async recentRockskyPlays(node, _item, { ctx }) {
		return recordList(node, ctx);
	},
	async recentPopfeedReviews(node, _item, { ctx }) {
		return recordList(node, ctx);
	},

	async margin(node, _item, { ctx }) {
		// Three lists, one per kind, merged newest first as the card did.
		const entries = await Promise.all(
			(node.children ?? []).map(async (child) => {
				const kind = /at\.margin\.(bookmark|annotation|highlight)/.exec(
					JSON.stringify(child.inputs ?? [])
				)?.[1];
				const { generated } = await resolveNode(child as never, ctx);
				return records(generated?.items).map((record) => ({
					type: kind,
					uri: record.uri,
					value: record.value,
					createdAt: obj(record.value).createdAt
				}));
			})
		);
		return {
			value: entries.flat().sort((a, b) => time(b.createdAt) - time(a.createdAt))
		};
	}
};

async function recordList(node: AnyNode, ctx: ResolveContext): Promise<Result> {
	const { generated } = await resolveNode(node as never, ctx);
	if (!generated || generated.status === 'unavailable') return;
	return { value: records(generated.items).map(raw) };
}

const publications = new WeakMap<ResolveContext, Map<string, Promise<string | undefined>>>();

/**
 * The web address of a publication: a URL as is, or the `url` of the publication record. Each
 * publication is resolved once per render (per context), a missing one included.
 */
export function publicationUrl(
	ctx: ResolveContext,
	site: string | undefined
): Promise<string | undefined> {
	if (!site) return Promise.resolve(undefined);
	if (/^https?:\/\//.test(site)) return Promise.resolve(site.replace(/\/$/, ''));
	if (!site.startsWith('at://')) return Promise.resolve(undefined);
	let known = publications.get(ctx);
	if (!known) publications.set(ctx, (known = new Map()));
	let url = known.get(site);
	if (!url) {
		url = resolveSource({ $type: 'page.atmo.content#recordRef', uri: site }, ctx).then(
			(result) => {
				if (result.status === 'unavailable') return undefined;
				const value = str(obj((result.data as RecordEntry).value).url);
				return value && /^https?:\/\//.test(value) ? value.replace(/\/$/, '') : undefined;
			},
			() => undefined
		);
		known.set(site, url);
	}
	return url;
}

/** Card types that have an adapter. */
export const hasAdapter = (cardType: string) => Object.hasOwn(ADAPTERS, cardType);

/**
 * The `additionalData` of every card with an adapter, keyed as the card reads it. A card whose
 * source is unavailable gets nothing; it then loads in the browser as it always did.
 */
export async function loadCardData(
	cards: { item: Item; node: AnyNode }[],
	context: Context
): Promise<Record<string, unknown>> {
	const results = await Promise.all(
		cards.map(async ({ item, node }): Promise<Result> => {
			const adapter = ADAPTERS[item.cardType];
			if (!adapter) return;
			try {
				return await adapter(node, item, context);
			} catch (error) {
				console.error(`card data for ${item.cardType} failed`, error);
				return;
			}
		})
	);
	// Assembled in the order of the cards, not the order the loads finished in: the same data
	// gives the same output.
	const data: Record<string, unknown> = {};
	cards.forEach(({ item }, index) => {
		const result = results[index];
		if (!result) return;
		if (result.key === undefined) data[item.cardType] = result.value;
		else ((data[item.cardType] ??= {}) as Data)[result.key] = result.value;
	});
	return data;
}
