import {
	BSKY_APPVIEW,
	TOOLS_ATMO,
	memoryCache,
	resolveSource,
	type ResolveContext
} from '@blento/sources';
import { isRecordKey } from '@atcute/lexicons/syntax';
import { blogs, collectionChoices } from './reading.ts';
import { toFitPosts } from '../page/cards/fit/adapt.ts';
import { listEntry, resolveFeed } from '../page/resolve-feed.ts';
import { validateFeed, type Feed } from '../page/feed.ts';

// Imported only in the browser. Share public reads across the picker, draft and canvas.
const cache = memoryCache();
function context(ownerDid: string, signal?: AbortSignal): ResolveContext {
	return { ownerDid, allowedOrigins: [BSKY_APPVIEW, TOOLS_ATMO], cache, signal };
}

export async function posts(
	did: string,
	media: boolean,
	key: string | undefined,
	signal: AbortSignal
) {
	if (key) {
		if (!isRecordKey(key)) return [];
		const uri = `at://${did}/app.bsky.feed.post/${key}`;
		const result = await resolveSource(
			{
				$type: 'page.atmo.source#query',
				target: { $type: 'page.atmo.source#endpoint', uri: BSKY_APPVIEW },
				method: 'app.bsky.feed.getPosts',
				params: { uris: [uri] }
			},
			context(did, signal)
		);
		if (result.status === 'unavailable') throw new Error('Post unavailable');
		return toFitPosts((result.data as { posts: unknown[] }).posts.map((post) => ({ post }))).filter(
			(post) => post.uri === uri
		);
	}
	const result = await preview(
		{ sources: [{ kind: 'posts', authorDid: did, count: 12, mediaOnly: media }], count: 12 },
		undefined,
		signal
	);
	if (result.state === 'failed' && !result.entries.length) throw new Error('Posts unavailable');
	return toFitPosts(result.entries);
}

async function readingList(did: string, collection: string, signal?: AbortSignal) {
	const result = await resolveSource(
		{ $type: 'page.atmo.source#repoRecords', collection, limit: 100 },
		context(did, signal)
	);
	if (result.status === 'unavailable') throw new Error('Records unavailable');
	return { rows: result.data.records, partial: result.status === 'partial' || !!result.cursor };
}

export async function publications(did: string, signal?: AbortSignal) {
	const pubs = await readingList(did, 'site.standard.publication', signal);
	if (!pubs.rows.length && !pubs.partial) return [];
	return withArticles(did, pubs.rows, pubs.partial, signal);
}

export async function withArticles(
	did: string,
	rows: { uri: string; value: unknown }[],
	partial: boolean,
	signal?: AbortSignal
) {
	const docs = await readingList(did, 'site.standard.document', signal);
	return blogs(did, rows, docs.rows, partial || docs.partial);
}

export async function collections(did: string, signal: AbortSignal) {
	const result = await readingList(did, 'network.cosmik.collection', signal);
	const choices = collectionChoices(did, result.rows);
	if (!choices.length && (result.partial || result.rows.length))
		throw Error('Collections unavailable');
	return choices;
}

export async function events(did: string, signal?: AbortSignal) {
	const result = await resolveSource(
		{
			$type: 'page.atmo.source#repoRecords',
			collection: 'community.lexicon.calendar.event',
			limit: 100
		},
		context(did, signal)
	);
	if (result.status === 'unavailable') throw new Error('Events unavailable');
	return result.data.records
		.flatMap(({ uri, value }) => {
			const event = value as { name?: unknown; startsAt?: unknown };
			return uri.startsWith(`at://${did}/community.lexicon.calendar.event/`) &&
				typeof event?.name === 'string' &&
				typeof event.startsAt === 'string'
				? [{ uri, name: event.name, date: event.startsAt }]
				: [];
		})
		.sort((a, b) => b.date.localeCompare(a.date));
}

export function previewSession(owner: string | undefined, signal?: AbortSignal) {
	const ctx = context(owner ?? 'did:example:preview', signal);
	return (feed: Feed, compact = false) => read(feed, owner, ctx, compact);
}

export function preview(
	feed: Feed,
	owner: string | undefined,
	signal?: AbortSignal,
	compact = false
) {
	return previewSession(owner, signal)(feed, compact);
}

async function read(feed: Feed, owner: string | undefined, ctx: ResolveContext, compact: boolean) {
	const { sources, count } = validateFeed(feed);
	// Never resolve an implicit owner in a guest draft, including in a mixed list.
	const selected = sources.filter((s) => owner || s.url || s.authorDid || s.publication);
	if (!selected.length && !sources.some((s) => s.pins?.length))
		return { entries: [], state: 'owner' as const };
	let failed = false;
	const entries = await resolveFeed(
		{ sources, count },
		ctx,
		undefined,
		async (item) => {
			const entry = await listEntry(item, compact, async (value) => {
				let site = value.site;
				if (typeof site === 'string' && site.startsWith('at://')) {
					const result = await resolveSource(
						{ $type: 'page.atmo.content#recordRef', uri: site },
						ctx
					);
					if (result.status === 'unavailable') {
						failed = true;
						return;
					}
					site = (result.data.value as { url?: unknown })?.url;
				}
				if (typeof site === 'string' && /^https?:\/\//.test(site))
					return site.replace(/\/$/, '') + (typeof value.path === 'string' ? value.path : '');
			});
			if (
				entry?.kind === 'link' &&
				item.kind === 'record' &&
				item.record.collection === 'site.standard.document'
			)
				return { ...entry, document: item.record.uri };
			return entry;
		},
		undefined,
		{
			guest: !owner,
			unavailable: () => {
				failed = true;
			}
		}
	);
	return {
		entries,
		state: failed
			? ('failed' as const)
			: selected.length < sources.length
				? ('partial' as const)
				: ('ready' as const)
	};
}
export type LiveResult = Awaited<ReturnType<typeof preview>>;
