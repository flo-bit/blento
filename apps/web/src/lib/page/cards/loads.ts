/**
 * `load` of the card types moved off `Item` (spec §3.2): data through `ctx.sources` only, as JSON,
 * in the shape the views read. Moved from Blento's `atmo/cards.server.ts` adapters, which now call
 * these with a reader over the render's context, so the data and the recorded reads are the same.
 */
import type { BlobRef, PageNode, SourceReader, SourceResult } from '@atmo-dev/kit/page';
import { listNode, recordsBinding, repoRecords } from '@atmo-dev/kit/page';
import { isMethod, isRecord } from '@atmo-dev/kit/page-sources';

import { isDid, petUri, readPet } from './atmochi/pet.ts';
import { FOR_MY_COLLECTION, readActivities, readActivity } from './for-my/activity.ts';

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
const TOOLS_ATMO = 'https://api.atmo.tools';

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

/**
 * The post an account has pinned on Bluesky right now, read from its profile on every load: a
 * repin shows on the next render, never a post frozen when the card was added. `{ post: null }`
 * when nothing is pinned or the pinned post is gone (`state` says which). Undefined when the
 * profile could not be read. Never the latest post instead.
 */
export async function pinnedPost(
	node: PageNode,
	sources: SourceReader
): Promise<{ post: unknown; state: 'pinned' | 'none' | 'missing' } | undefined> {
	const { inputs } = await sources.resolveNode(node);
	const profile = inputs[mainInput(node)];
	if (!isMethod(profile as never, 'app.bsky.actor.getProfile')) return undefined;
	const data = obj((profile as SourceResult<unknown>).data);
	const did = str(data.did);
	const uri = str(obj(data.pinnedPost).uri);
	// Only a post of this account; a pin record that names anything else is no pin.
	const match = uri && did ? /^at:\/\/([^/]+)\/app\.bsky\.feed\.post\/([^/]+)$/.exec(uri) : null;
	if (!match || match[1] !== did) return { post: null, state: 'none' };
	const result = await sources.resolveSource({
		$type: 'page.atmo.source#query',
		target: { $type: 'page.atmo.source#endpoint', uri: BSKY_APPVIEW },
		method: 'app.bsky.feed.getPosts',
		params: { uris: [uri] }
	} as never);
	if (!isMethod(result as never, 'app.bsky.feed.getPosts')) return undefined;
	const post = (result as SourceResult<{ posts: { uri?: unknown }[] }>).data!.posts.find(
		(entry) => entry.uri === uri
	);
	return post ? { post, state: 'pinned' } : { post: null, state: 'missing' };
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

/** The package a `dev.npmx.feed.like` names: all of the name after `/package/`, scope included. */
export function npmPackage(subjectRef: unknown): string | undefined {
	const name = (str(subjectRef) ?? '').split('/package/')[1]?.split(/[?#]/)[0];
	if (!name || name.length > 214) return undefined;
	// A name, or `@scope/name`; never a version or a path.
	return /^(?:@[a-z0-9._~-]+\/)?[a-z0-9._~-]+$/i.test(name) && !/(?:^|\/)[._]/.test(name)
		? name
		: undefined;
}

/** How many liked packages a card looks up; the rest show their name and date. */
export const NPM_LOOKUPS = 6;

/**
 * The owner's liked packages, with what the registry says about the first few (`package`: the
 * latest version, a description, last week's downloads). Each lookup is optional: a package
 * without an answer keeps its name and date, and an absent count is unknown, not zero.
 */
export async function npmxLikes(node: PageNode, sources: SourceReader) {
	const likes = await recordList(node, sources);
	if (!likes) return undefined;
	const names = [
		...new Set(likes.map((like) => npmPackage(obj(like.value).subjectRef)).filter(Boolean))
	].slice(0, NPM_LOOKUPS) as string[];
	const found = new Map<string, Data>();
	await Promise.all(
		names.map(async (name) => {
			const result = await sources
				.fetchJson<Data>(TOOLS_ATMO, 'tools.atmo.api.getNpmPackage', { name })
				.catch(() => undefined);
			if (!result || result.status === 'unavailable' || obj(result.data).name !== name) return;
			const data = obj(result.data);
			const downloads = data.weeklyDownloads;
			found.set(name, {
				version: str(data.version)?.slice(0, 64),
				description: str(data.description)?.slice(0, 300),
				weeklyDownloads:
					typeof downloads === 'number' && Number.isInteger(downloads) && downloads >= 0
						? downloads
						: undefined
			});
		})
	);
	return likes.map((like) => {
		const details = found.get(npmPackage(obj(like.value).subjectRef) ?? '');
		return details ? { ...like, package: details } : like;
	});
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
	if (!record || record.status === 'unavailable')
		return record?.diagnostics.some(({ code }) => code === 'notFound') ? null : undefined;
	const data = record.data as RecordEntry;
	const sprite = obj(data.value);
	const blob = obj(obj(sprite.spriteSheet).ref).$link;
	if (typeof blob !== 'string') return undefined;
	const endpoint = (record as { endpoint?: string }).endpoint;
	return {
		sprite,
		url: `${endpoint}/xrpc/com.atproto.sync.getBlob?did=${sources.context.ownerDid}&cid=${blob}`
	};
}

/**
 * The owner's Atmochi pet as the card shows it: name, hatching date, form and the sprite sheet
 * they shared, with its blob on the PDS that answered. Null without a pet. The rest of the record
 * (scores, inventory, gifts) never leaves this function.
 */
export async function atmochiPet(node: PageNode, sources: SourceReader) {
	const did = sources.context.ownerDid;
	if (!isDid(did) || obj(node.content).uri !== petUri(did)) return null;
	const { record } = await sources.resolveNode(node);
	if (!record || record.status === 'unavailable')
		return record?.diagnostics.some(({ code }) => code === 'notFound') ? null : undefined;
	const data = record.data as RecordEntry;
	return readPet(data.value, did, (record as { endpoint?: string }).endpoint) ?? undefined;
}

/** The last 100 activities of `repo` (absent: the owner), as the week card reads them. */
function lastActivities(sources: SourceReader, repo?: string) {
	const input = repoRecords(FOR_MY_COLLECTION, 100);
	if (repo) Object.assign(input.source, { repo });
	return recordList(
		{
			id: 'activities',
			kind: 'container',
			...listNode(input, recordsBinding('compact'))
		} as PageNode,
		sources
	);
}

/**
 * The activity a for-my card shows: the one picked, or the latest. Null when there is none. Record
 * keys are when a record was written, not when the activity was (an import of old runs writes new
 * keys), so the latest is the newest start among the last activities written.
 */
export async function forMyActivity(node: PageNode, sources: SourceReader) {
	const context = obj(node.content).context;
	if (context) {
		const repo = obj(context).repo;
		const list = await lastActivities(sources, typeof repo === 'string' ? repo : undefined);
		return list && (readActivities(list)[0] ?? null);
	}
	const { record } = await sources.resolveNode(node);
	if (!record || record.status === 'unavailable')
		return record?.diagnostics.some(({ code }) => code === 'notFound') ? null : undefined;
	const data = record.data as RecordEntry;
	return readActivity(data.value, data.uri) ?? null;
}

/** The owner's last 100 activities without their routes, newest first: what the week totals need. */
export async function forMyWeek(node: PageNode, sources: SourceReader) {
	const list = await recordList(node, sources);
	return list && readActivities(list).map(({ route: _route, ...activity }) => activity);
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

/** The replies to a guestbook's post, newest first (thread view posts only). */
export async function guestbook(node: PageNode, sources: SourceReader) {
	const { inputs } = await sources.resolveNode(node);
	const thread = inputs[mainInput(node)];
	if (!isMethod(thread as never, 'app.bsky.feed.getPostThread')) return undefined;
	const root = obj(obj((thread as SourceResult<Data>).data).thread);
	if (root.$type !== 'app.bsky.feed.defs#threadViewPost') return undefined;
	return (Array.isArray(root.replies) ? root.replies : [])
		.filter((reply) => obj(reply).$type === 'app.bsky.feed.defs#threadViewPost')
		.sort(
			(a, b) =>
				time(obj(obj(obj(b).post).record).createdAt) - time(obj(obj(obj(a).post).record).createdAt)
		);
}

/**
 * The owner's latest stream.place stream: when it started, its title, thumbnail and link.
 * `thumbUrl` turns the thumbnail blob into an address (the host's `blobUrl`).
 */
export async function latestLivestream(
	node: PageNode,
	sources: SourceReader,
	thumbUrl: (blob: BlobRef) => string | undefined
) {
	const { record } = await sources.resolveNode(node);
	if (!record || record.status === 'unavailable') return undefined;
	const value = obj((record.data as RecordEntry).value);
	const thumb = obj(value.thumb);
	return {
		createdAt: value.createdAt,
		title: value.title,
		thumb: obj(thumb.ref).$link ? thumbUrl(thumb as unknown as BlobRef) : undefined,
		href: value.canonicalUrl || value.url
	};
}

const STREAM_PLACE = 'https://stream.place';

/**
 * Whether the owner is live on stream.place now: its last segment started within five minutes
 * of `now`. Browser only (`live`); undefined when stream.place does not answer.
 */
export async function isLive(sources: SourceReader, now: number): Promise<boolean | undefined> {
	const result = await sources.fetchJson<{ segments?: { record?: { startTime?: string } }[] }>(
		STREAM_PLACE,
		'place.stream.live.getSegments',
		{ userDID: sources.context.ownerDid }
	);
	if (result.status === 'unavailable') return undefined;
	const segments = result.data?.segments;
	if (!Array.isArray(segments)) return undefined;
	if (!segments.length) return false;
	const start = Date.parse(segments[0]?.record?.startTime ?? '');
	if (Number.isNaN(start) || start > now) return undefined;
	return now - start <= 5 * 60 * 1000;
}

export async function repository(owner: string, repo: string, sources: SourceReader) {
	if (!/^[a-z0-9][a-z0-9-]{0,38}$/i.test(owner) || !/^(?!\.{1,2}$)[a-z0-9._-]{1,100}$/i.test(repo))
		return;
	const result = await sources
		.fetchJson<Data>(TOOLS_ATMO, 'tools.atmo.api.getGithubRepository', { owner, repo })
		.catch(() => undefined);
	if (!result || result.status === 'unavailable') return;
	const data = obj(result.data);
	if (
		str(data.owner)?.toLowerCase() !== owner.toLowerCase() ||
		str(data.name)?.toLowerCase() !== repo.toLowerCase()
	)
		return;
	const count = (n: unknown) =>
		typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : undefined;
	return {
		description: str(data.description)?.slice(0, 500),
		language: str(data.language)?.slice(0, 100),
		stars: count(data.stars),
		forks: count(data.forks)
	};
}

/** A repository's contributors, each login once, in order. */
export async function githubContributors(node: PageNode, sources: SourceReader) {
	const { generated } = await sources.resolveNode(node);
	if (!generated || generated.status === 'unavailable') return undefined;
	// Pages cached at different times can list the same login twice (the order moved in between);
	// the card keys by login, so only the first one is kept, in order.
	const seen = new Set<string>();
	return values(generated.items).flatMap((value) => {
		const contributor = obj(value);
		const username = String(contributor.login);
		if (seen.has(username)) return [];
		seen.add(username);
		return [
			{
				username,
				avatarUrl: str(contributor.avatar) ?? null,
				contributions: Number(contributor.contributions) || 0,
				anonymous: false
			}
		];
	});
}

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

/** A ListenBrainz user's recent listens. */
export async function listenbrainzRecentListens(node: PageNode, sources: SourceReader) {
	const { generated } = await sources.resolveNode(node);
	if (!generated || generated.status === 'unavailable') return undefined;
	return values(generated.items).map(listen);
}

/** A feed's entries (title, link, date, summary), as `tools.atmo` reads them. */
export async function rssFeed(node: PageNode, sources: SourceReader) {
	const { generated } = await sources.resolveNode(node);
	if (!generated || generated.status === 'unavailable') return undefined;
	return values(generated.items).map((value) => {
		const entry = obj(value);
		return {
			title: String(entry.title),
			href: String(entry.link),
			date: str(entry.date) ?? '',
			description: str(entry.summary),
			// The feed's own picture for the entry, when it names one.
			image: str(entry.image)
		};
	});
}

/** What a ListenBrainz user is playing now (browser only, `live`): a listen, or null. */
export async function listenbrainzNowPlaying(sources: SourceReader, user: string) {
	const result = await sources.fetchJson<{ listen?: unknown }>(
		TOOLS_ATMO,
		'tools.atmo.api.getListenbrainzNowPlaying',
		{ user }
	);
	if (result.status === 'unavailable') throw new Error('unavailable');
	return result.data?.listen ? listen(result.data.listen) : null;
}
