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
import type { AnyNode } from '#lib/page/bridge/item.ts';
import * as loads from '#lib/page/cards/loads.ts';
import type { Activity } from '#lib/page/cards/for-my/activity.ts';
import { fetchClient } from './for-my-client.server.ts';
import { loadGrain } from './grain.server.ts';
import { loadMedia } from './media.server.ts';
import { sourceReader } from '@atmo-dev/kit/page-sources';
import type { SourceReader } from '@atmo-dev/kit/page';

/** One reader per render context, so per-render caches (publications) are shared. */
const readers = new WeakMap<ResolveContext, SourceReader>();
function reader(ctx: ResolveContext): SourceReader {
	let found = readers.get(ctx);
	if (!found) readers.set(ctx, (found = sourceReader(ctx as never)));
	return found;
}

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
 * - `friends`: the card reads one list for all Friends cards of the page, and each friend costs a
 *   DID document and up to two record reads (Blento name and icon); a page with several cards
 *   used up the 100-request budget of the render. Back with a per-card budget.
 * Everything else that has a `loadData` either has no data in the format yet or is not drawn by
 * the new renderer (retired and removed types become links).
 */
export const OLD_LOADERS = ['upcomingRsvps', 'sembleCollection', 'friends'] as const;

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

interface Context {
	ctx: ResolveContext;
	did: string;
	/** For the private media service. Absent: review cards show what their records hold. */
	platform?: App.Platform;
}

/** What one adapter adds: `key` under the card type's entry, or the whole entry when no key. */
type Result = { key?: string; value: unknown } | undefined;
type Adapter = (node: AnyNode, item: Item, context: Context) => Promise<Result>;

/** An activity with the app that wrote it, so the stored page links to it. */
async function withClient<T extends Activity>(activity: T): Promise<T> {
	const client = activity.clientId && (await fetchClient(activity.clientId));
	return client ? { ...activity, client } : activity;
}

const ADAPTERS: Record<string, Adapter> = {
	async 'grain-gallery'(_node, item, { ctx }) {
		const key = str(item.cardData.galleryUri);
		if (!key) return;
		const value = await loadGrain(key, ctx);
		return value && { key, value };
	},

	async latestPost(node, _item, { ctx }) {
		const value = await loads.latestPost(node as never, reader(ctx));
		return value && { value };
	},

	async blueskyFeed(node, item, { ctx, did }) {
		const value = await loads.blueskyFeed(node as never, reader(ctx));
		const key = str(item.cardData.did) ?? str(item.cardData.handle) ?? did;
		return value && { key, value };
	},

	async guestbook(node, item, { ctx }) {
		const value = await loads.guestbook(node as never, reader(ctx));
		return value && { key: String(item.cardData.uri), value };
	},

	async githubProfile(node, item, { ctx }) {
		const value = await loads.githubProfile(node as never, reader(ctx));
		return value && { key: String(item.cardData.user), value };
	},

	async githubContributors(node, item, { ctx }) {
		if (item.cardData.look === 'repository') {
			const { owner, repo } = item.cardData;
			const repository = await loads.repository(owner, repo, reader(ctx));
			return { key: `repo:${owner}/${repo}`, value: { repository } };
		}
		const value = await loads.githubContributors(node as never, reader(ctx));
		return value && { key: `${item.cardData.owner}/${item.cardData.repo}`, value };
	},

	async listenbrainzRecentListens(node, item, { ctx }) {
		const value = await loads.listenbrainzRecentListens(node as never, reader(ctx));
		return value && { key: `listenbrainzRecentListens:${item.cardData.username}`, value };
	},

	async rssFeed(node, item, { ctx }) {
		const key = normalizeFeedUrl(String(item.cardData.href ?? ''));
		if (!key) return;
		const value = await loads.rssFeed(node as never, reader(ctx));
		return value && { key, value };
	},

	async pinnedPost(node, item, { ctx, did }) {
		const value = await loads.pinnedPost(node as never, reader(ctx));
		return value && { key: str(item.cardData.did) ?? did, value };
	},

	async blueskyPost(node, item, { ctx }) {
		const value = await loads.blueskyPost(node as never, reader(ctx));
		return value && { key: String(item.cardData.uri), value };
	},

	async event(node, item, { ctx }) {
		const value = await loads.event(node as never, reader(ctx));
		return value === undefined ? undefined : { key: item.id, value };
	},

	async upcomingEvents(node, _item, { ctx }) {
		const value = await loads.upcomingEvents(node as never, reader(ctx));
		return value && { value };
	},

	async statusphere(node, _item, { ctx }) {
		const { record } = await resolveNode(node as never, ctx);
		if (!record || record.status === 'unavailable') return;
		return { value: raw(record.data) };
	},

	async bufoStatus(node, _item, { ctx }) {
		const value = await loads.bufoStatus(node as never, reader(ctx));
		return value && { value };
	},

	async rpgActor(node, _item, { ctx }) {
		return { value: await loads.rpgActor(node as never, reader(ctx)) };
	},

	async atmochiPet(node, _item, { ctx }) {
		return { value: await loads.atmochiPet(node as never, reader(ctx)) };
	},

	async latestLivestream(node, _item, { ctx, did }) {
		// Whether it is live now is minute-level data: the card asks stream.place in the browser
		// (planning/page-cache.md §7.4).
		const value = await loads.latestLivestream(node as never, reader(ctx), (blob) =>
			getCDNImageBlobUrl({ blob: blob as never, did })
		);
		return value && { value };
	},

	async forMyActivity(node, item, { ctx }) {
		const value = await loads.forMyActivity(node as never, reader(ctx));
		return value === undefined
			? undefined
			: { key: item.id, value: value && (await withClient(value)) };
	},

	async forMyWeek(node, _item, { ctx }) {
		const value = await loads.forMyWeek(node as never, reader(ctx));
		// The card links to the newest activity, in the app that wrote it.
		if (value?.[0]) value[0] = await withClient(value[0]);
		return value && { value };
	},

	async atprotocollections(node, _item, { ctx }) {
		const value = await loads.atprotocollections(node as never, reader(ctx));
		return value && { value };
	},

	async publicationList(node, _item, { ctx }) {
		const value = await loads.publicationList(node as never, reader(ctx));
		return value && { value };
	},

	async npmxLikes(node, _item, { ctx }) {
		const value = await loads.npmxLikes(node as never, reader(ctx));
		return value && { value };
	},

	async recentTealFMPlays(node, _item, { ctx }) {
		const value = await loads.recordList(node as never, reader(ctx));
		return value && { value };
	},

	async recentRockskyPlays(node, _item, { ctx }) {
		const value = await loads.recordList(node as never, reader(ctx));
		return value && { value };
	},

	async recentPopfeedReviews(node, _item, { ctx }) {
		const value = await loads.recordList(node as never, reader(ctx));
		return value && { value };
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

/**
 * The web address of a publication (`#lib/page/cards/loads.ts`), once per render: the reader is
 * one per context.
 */
export const publicationUrl = (ctx: ResolveContext, site: string | undefined) =>
	loads.publicationUrl(reader(ctx), site);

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
	// Catalog facts for the page's reviewed films and shows: one bounded batch per render.
	const media = await loadMedia(data.recentPopfeedReviews, context.platform);
	if (Object.keys(media).length) data.tmdbMedia = media;
	return data;
}
