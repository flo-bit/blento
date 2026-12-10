/**
 * `load` of the card types moved off `Item` (spec §3.2): data through `ctx.sources` only, as JSON,
 * in the shape the views read. Moved from Blento's `atmo/cards.server.ts` adapters, which now call
 * these with a reader over the render's context, so the data and the recorded reads are the same.
 */
import type { PageNode, SourceReader, SourceResult } from '@atmo-dev/kit/page';
import { isMethod, isRecord } from '@atmo-dev/kit/page-sources';

type Data = Record<string, unknown>;
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});
const str = (value: unknown): string | undefined =>
	typeof value === 'string' && value !== '' ? value : undefined;
const time = (value: unknown) => (typeof value === 'string' ? Date.parse(value) || 0 : 0);

type Item = { kind: string; value?: unknown; record?: RecordEntry };
type RecordEntry = {
	repo: string;
	collection: string;
	uri: string;
	rkey?: string;
	value: unknown;
};

const values = (items: readonly unknown[] | undefined) =>
	(items ?? []).map((item) => ((item as Item).kind === 'item' ? (item as Item).value : undefined));
const records = (items: readonly unknown[] | undefined) =>
	(items ?? []).flatMap((item) =>
		(item as Item).kind === 'record' ? [(item as Item).record as RecordEntry] : []
	);

/** The input a node's view or list reads. */
export const mainInput = (node: PageNode) =>
	str(obj(node.generatedChildren).input) ?? str(obj(node.content).input) ?? 'main';

const publications = new WeakMap<SourceReader, Map<string, Promise<string | undefined>>>();

/**
 * The web address of a publication: a URL as is, or the `url` of the publication record. Each
 * publication is resolved once per render (per reader), a missing one included.
 */
export function publicationUrl(
	sources: SourceReader,
	site: string | undefined
): Promise<string | undefined> {
	if (!site) return Promise.resolve(undefined);
	if (/^https?:\/\//.test(site)) return Promise.resolve(site.replace(/\/$/, ''));
	if (!site.startsWith('at://')) return Promise.resolve(undefined);
	let known = publications.get(sources);
	if (!known) publications.set(sources, (known = new Map()));
	let url = known.get(site);
	if (!url) {
		url = sources.resolveSource({ $type: 'page.atmo.content#recordRef', uri: site } as never).then(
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

/** The owner's latest post: `{ feed }`, as `getAuthorFeed` lists it. */
export async function latestPost(node: PageNode, sources: SourceReader) {
	const { generated } = await sources.resolveNode(node);
	if (!generated || generated.status === 'unavailable') return undefined;
	return { feed: values(generated.items) };
}

/** An account's posts: `{ feed, cursor }`. */
export async function blueskyFeed(node: PageNode, sources: SourceReader) {
	const { inputs } = await sources.resolveNode(node);
	const feed = inputs[mainInput(node)];
	if (!isMethod(feed as never, 'app.bsky.feed.getAuthorFeed')) return undefined;
	const data = (feed as SourceResult<{ feed: unknown[]; cursor?: string }>).data!;
	return { feed: data.feed, cursor: data.cursor };
}

/** GitHub's own shading for a contribution level, as the old API sent it. */
const GITHUB_COLORS = ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'];

interface GithubProfile {
	login: string;
	avatar?: string;
	totalContributions: number;
	followers?: number;
	weeks: { days: { date: string; count: number; level: number }[] }[];
}

/** A GitHub profile and its contribution calendar, in the shape of GitHub's GraphQL answer. */
export async function githubProfile(node: PageNode, sources: SourceReader) {
	const { inputs } = await sources.resolveNode(node);
	const result = inputs[mainInput(node)];
	if (!isMethod(result as never, 'tools.atmo.api.getGithubProfile')) return undefined;
	const data = (result as SourceResult<GithubProfile>).data!;
	return {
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
		// No fetch time: nothing shows it, and the same data must render the same bytes.
		followers: { totalCount: data.followers ?? 0 }
	};
}

/** The owner's `site.standard.document`s, newest first, each once, with their web address. */
export async function publicationList(node: PageNode, sources: SourceReader) {
	const { generated } = await sources.resolveNode(node);
	if (!generated || generated.status === 'unavailable') return undefined;
	const documents = records(generated.items).filter((record) =>
		isRecord(record as never, 'site.standard.document')
	);
	// Every distinct publication once, all at the same time (shared by the whole render).
	const sites = new Map(
		[...new Set(documents.map((record) => str(obj(record.value).site)))].map((site) => [
			site,
			publicationUrl(sources, site)
		])
	);
	const byHref = new Map<
		string,
		{ href: string; title: string; description?: string; date: string }
	>();
	for (const record of documents) {
		const value = obj(record.value) as {
			site?: string;
			path?: string;
			title: string;
			description?: string;
			publishedAt: string;
		};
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
	return [...byHref.values()].sort((a, b) => time(b.date) - time(a.date));
}

/** The repository's collections, as `tld.name` pairs reversed (`app.bsky` → `bsky.app`). */
export async function atprotocollections(node: PageNode, sources: SourceReader) {
	const { inputs } = await sources.resolveNode(node);
	const result = inputs.main;
	if (!isMethod(result as never, 'com.atproto.repo.describeRepo')) return undefined;
	const collections = new Set<string>();
	for (const collection of (result as SourceResult<{ collections: string[] }>).data!.collections) {
		const split = collection.split('.');
		if (split.length > 1) collections.add(`${split[1]}.${split[0]}`);
	}
	return [...collections];
}

const BSKY_APPVIEW = 'https://public.api.bsky.app';

/** The post a record reference names, as the AppView shows it (a post view). */
export async function blueskyPost(node: PageNode, sources: SourceReader) {
	const uri = str(obj(node.content).uri);
	if (!uri) return undefined;
	const result = await sources.resolveSource({
		$type: 'page.atmo.source#query',
		target: { $type: 'page.atmo.source#endpoint', uri: BSKY_APPVIEW },
		method: 'app.bsky.feed.getPosts',
		params: { uris: [uri] }
	} as never);
	if (!isMethod(result as never, 'app.bsky.feed.getPosts')) return undefined;
	return (result as SourceResult<{ posts: unknown[] }>).data!.posts[0] ?? undefined;
}

/** A record in the shape `listRecords` gave the old loaders. */
const raw = (record: RecordEntry & { cid?: string }) => ({
	uri: record.uri,
	cid: record.cid,
	value: record.value
});

/** A list of the owner's records (plays, likes, reviews), as `{ uri, cid, value }`. */
export async function recordList(node: PageNode, sources: SourceReader) {
	const { generated } = await sources.resolveNode(node);
	if (!generated || generated.status === 'unavailable') return undefined;
	return records(generated.items).map(raw);
}

/** The last ten Bufo statuses with an emoji, newest first; which is active is the browser's call. */
export async function bufoStatus(_node: PageNode, sources: SourceReader) {
	const result = await sources.resolveSource({
		$type: 'page.atmo.source#repoRecords',
		collection: 'io.zzstoatzz.status.record',
		limit: 10
	} as never);
	if (result.status === 'unavailable') return undefined;
	const statuses = (result.data as { records: { rkey: string; value: unknown }[] }).records
		.map((record) => ({ ...(obj(record.value) as { emoji?: string }), rkey: record.rkey }))
		.map((status) => status as Data & { rkey: string })
		.filter((status) => str(status.emoji))
		.sort((a, b) => time(b.createdAt) - time(a.createdAt));
	return { statuses };
}

/** The owner's RPG sprite and its sheet, from the PDS that answered; null without one. */
export async function rpgActor(node: PageNode, sources: SourceReader) {
	const { record } = await sources.resolveNode(node);
	if (!record || record.status === 'unavailable') return null;
	const data = record.data as RecordEntry;
	const sprite = obj(data.value);
	const blob = obj(obj(sprite.spriteSheet).ref).$link;
	if (typeof blob !== 'string') return null;
	const endpoint = (record as { endpoint?: string }).endpoint;
	return {
		sprite,
		url: `${endpoint}/xrpc/com.atproto.sync.getBlob?did=${sources.context.ownerDid}&cid=${blob}`
	};
}

/** The record an event card names (its value), or undefined. */
export async function event(node: PageNode, sources: SourceReader) {
	const { record } = await sources.resolveNode(node);
	if (!record || record.status === 'unavailable') return undefined;
	return (record.data as RecordEntry).value;
}

/** The owner's events, soonest first; which are still upcoming is decided when shown. */
export async function upcomingEvents(node: PageNode, sources: SourceReader) {
	const { generated } = await sources.resolveNode(node);
	if (!generated || generated.status === 'unavailable') return undefined;
	return {
		events: records(generated.items).map((record) => ({ ...obj(record.value), rkey: record.rkey }))
	};
}
