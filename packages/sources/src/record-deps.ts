/** The resolver's side of `deps.ts`: what each read depends on, added to `ctx.deps`. */
import { isDid } from '@atcute/lexicons/syntax';
import { IDENTITY, statusOf, type Dep, type DepStatus } from './deps.ts';
import { SourceError } from './net.ts';
import type { Diagnostic, ResolveContext } from './types.ts';

export function recordDep(ctx: ResolveContext, dep: Dep, status: DepStatus): void {
	ctx.deps?.add(dep, status);
}

const codesOf = (problem: unknown): Pick<Diagnostic, 'code'>[] => {
	if (problem === undefined) return [];
	if (Array.isArray(problem)) return problem as Diagnostic[];
	if (problem instanceof SourceError) return [{ code: problem.code }];
	return [{ code: 'network' }];
};

/** `dep` with the status the failure (or none) gives it. */
export function recordFailure(ctx: ResolveContext, dep: Dep, problem: unknown): void {
	if (!ctx.deps) return;
	ctx.deps.add(dep, statusOf(codesOf(problem)));
}

/** `at://did/collection/rkey` → its parts, when the repository is a DID. */
export function parseAtUri(uri: unknown) {
	if (typeof uri !== 'string') return undefined;
	const match = /^at:\/\/([^/]+)\/([^/]+)(?:\/([^/?#]+))?/.exec(uri);
	if (!match || !isDid(match[1])) return undefined;
	return { did: match[1], collection: match[2], rkey: match[3] };
}

const list = (value: unknown): unknown[] =>
	Array.isArray(value) ? value : value === undefined ? [] : [value];

/** Backlink sources in Constellation's `<collection>:<path>` notation. */
export const REPLIES = 'app.bsky.feed.post:reply.parent.uri';
export const LIKES = 'app.bsky.feed.like:subject.uri';
export const RSVPS = 'community.lexicon.calendar.rsvp:subject.uri';

/**
 * A query's dependencies (planning/page-cache.md §2): AppView reads stand for the records they
 * are built from; reads of other accounts' records that point here are backlinks; anything that
 * is not atproto data is external. `data` is the answer, when there is one.
 */
export function queryDeps(
	ctx: ResolveContext,
	query: { origin: string; method: string; params: Record<string, unknown>; data: unknown },
	problem?: unknown
): void {
	if (!ctx.deps) return;
	const status = statusOf(codesOf(problem));
	const add = (dep: Dep) => ctx.deps!.add(dep, status);
	const { method, params, data } = query;
	const records = (did: unknown, collection: string, rkey?: string) => {
		if (typeof did === 'string' && isDid(did)) {
			add({ kind: 'records', did, collection, ...(rkey ? { rkey } : {}) });
		} else {
			// An actor named by handle: no commit can be matched to it, so only a timer refreshes it.
			add({ kind: 'external', origin: query.origin, method });
		}
	};
	const uri = (value: unknown) => {
		const parts = parseAtUri(value);
		if (parts) records(parts.did, parts.collection, parts.rkey);
	};

	switch (method) {
		case 'app.bsky.feed.getAuthorFeed':
			records(params.actor, 'app.bsky.feed.post');
			records(params.actor, 'app.bsky.feed.repost');
			return;
		case 'app.bsky.actor.getProfile':
			records(params.actor, 'app.bsky.actor.profile', 'self');
			return;
		case 'app.bsky.actor.getProfiles':
			for (const actor of list(params.actors)) records(actor, 'app.bsky.actor.profile', 'self');
			return;
		case 'app.bsky.feed.getPosts':
			for (const post of list(params.uris)) uri(post);
			return;
		case 'app.bsky.feed.getPostThread':
			uri(params.uri);
			if (typeof params.uri === 'string') {
				add({ kind: 'backlinks', subject: params.uri, source: REPLIES });
			}
			return;
		case 'app.bsky.feed.getLikes':
			if (typeof params.uri === 'string') {
				add({ kind: 'backlinks', subject: params.uri, source: LIKES });
			}
			return;
		case 'com.atproto.repo.getRecord':
			records(params.repo, String(params.collection), String(params.rkey));
			return;
		case 'com.atproto.repo.listRecords':
			records(params.repo, String(params.collection));
			return;
		case 'com.atproto.repo.describeRepo':
			// The list of collections changes with the first record of a new one: no single
			// collection to watch, so the repository's commits stand for it.
			records(params.repo, '#collections');
			return;
		case 'rsvp.atmo.event.listAuthored': {
			records(params.actor, 'community.lexicon.calendar.event');
			// RSVPs by others to these events: counts and previews.
			const events = (data as { records?: { uri?: unknown }[] } | null)?.records;
			for (const event of Array.isArray(events) ? events : []) {
				if (typeof event?.uri === 'string') {
					add({ kind: 'backlinks', subject: event.uri, source: RSVPS });
				}
			}
			if (!Array.isArray(events) && typeof params.actor === 'string') {
				// Unknown events (the read failed): the actor's events as a whole.
				add({ kind: 'backlinks', subject: `at://${params.actor}`, source: RSVPS });
			}
			return;
		}
	}
	add({ kind: 'external', origin: query.origin, method });
}

/** A DID document read: the repository's identity (PDS, handle). */
export function identityDep(ctx: ResolveContext, did: string, problem?: unknown): void {
	recordFailure(ctx, { kind: 'records', did, collection: IDENTITY }, problem);
}
