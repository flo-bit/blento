import { isCid } from '@atcute/lexicons/syntax';
import type { ResolveContext } from '@blento/sources';
import { PET_COLLECTION, readPet } from '../page/cards/atmochi/pet.ts';
import { activeStatus } from '../page/cards/bufo/status.ts';
import { galleryCollection } from '../page/cards/grain/grain.ts';
import type { RpgSpriteRecord } from '../page/cards/rpg/types.ts';
import type { EditorState } from './editor.svelte.ts';

// describeRepo lists collections with at least one record. Match the exact collections the
// cards read, never an app namespace, a profile or a saved card (which may follow someone else).
const tiles: [string, ...string[]][] = [
	['app-articles', 'site.standard.document'],
	['app-bluesky', 'app.bsky.feed.post'],
	['app-grain', galleryCollection],
	['app-events', 'community.lexicon.calendar.event'],
	['recentTealFMPlays', 'fm.teal.feed.play', 'fm.teal.alpha.feed.play'],
	['recentRockskyPlays', 'app.rocksky.scrobble'],
	['latestLivestream', 'place.stream.livestream'],
	['sembleCollection', 'network.cosmik.collection'],
	['margin', 'at.margin.bookmark', 'at.margin.annotation', 'at.margin.highlight'],
	['recentPopfeedReviews', 'social.popfeed.feed.review'],
	['npmxLikes', 'dev.npmx.feed.like'],
	['status', 'xyz.statusphere.status']
];

function hasSprite(value: unknown) {
	const sprite = value as RpgSpriteRecord | undefined;
	return (
		isCid(sprite?.spriteSheet?.ref?.$link) &&
		[sprite.rows, sprite.columns, sprite.frameWidth, sprite.frameHeight].every(
			(n) => Number.isInteger(n) && n > 0
		)
	);
}

/** Suggestions only. The chooser intersects these IDs with its current destination's tiles. */
export async function availableContent(
	ed: EditorState,
	signal: AbortSignal
): Promise<readonly string[]> {
	const { did, publications } = ed;
	const pds = ed.ownerPds?.();
	if (!publications || !pds || signal.aborted) return [];
	const current = () =>
		!signal.aborted &&
		ed.did === did &&
		ed.publications === publications &&
		ed.ownerPds?.() === pds;

	// Reuse the owner's resolved endpoint, not handle discovery or an app's API. A fresh context
	// per opening keeps reads bounded, validated and cancellable, without caching an old account.
	const sources = await import('@blento/sources').catch(() => undefined);
	if (!sources || !current()) return [];
	const { resolveSource } = sources;
	const ctx: ResolveContext = {
		ownerDid: did,
		signal,
		budget: { maxRequests: 5, maxResponseBytes: 128_000, requestTimeoutMs: 2000 },
		fetch: (url, init) => {
			if (!current()) throw new Error('Account changed');
			return fetch(url, {
				...init,
				credentials: 'omit',
				referrerPolicy: 'no-referrer',
				cache: 'no-store'
			});
		}
	};
	const query = {
		$type: 'page.atmo.source#query',
		target: { $type: 'page.atmo.source#endpoint', uri: pds }
	} as const;
	const repo = await resolveSource(
		{ ...query, method: 'com.atproto.repo.describeRepo', params: { repo: did } },
		ctx
	);
	if (!current() || repo.status !== 'ok' || repo.data.did !== did || !repo.data.collections.length)
		return [];
	const collections = new Set<string>(repo.data.collections);
	const found = new Set(
		tiles.flatMap(([id, ...names]) => (names.some((name) => collections.has(name)) ? [id] : []))
	);
	found.add('atprotocollections');

	// Only probe advertised collections that need a specific key or can contain no usable choice.
	async function self(collection: string) {
		if (!collections.has(collection)) return;
		const result = await resolveSource(
			{
				...query,
				method: 'com.atproto.repo.getRecord',
				params: { repo: did, collection, rkey: 'self' }
			},
			ctx
		);
		if (result.status !== 'ok' || result.data.uri !== `at://${did}/${collection}/self`) return;
		const value = result.data.value as { $type?: unknown } | undefined;
		if (value?.$type === collection) return value;
	}
	async function list(collection: string, limit: number) {
		if (!collections.has(collection)) return [];
		const result = await resolveSource(
			{
				...query,
				method: 'com.atproto.repo.listRecords',
				params: { repo: did, collection, limit }
			},
			ctx
		);
		if (result.status !== 'ok') return [];
		const prefix = `at://${did}/${collection}/`;
		return result.data.records.flatMap(({ uri, value }) => {
			const data = value as Record<string, unknown>;
			return uri.startsWith(prefix) && data?.$type === collection
				? [{ rkey: uri.slice(prefix.length), data }]
				: [];
		});
	}
	const [pet, sprite, blogs, statuses] = await Promise.all([
		self(PET_COLLECTION),
		self('actor.rpg.sprite'),
		found.has('app-articles') ? [] : list('site.standard.publication', 2),
		found.has('status') ? [] : list('io.zzstoatzz.status.record', 10)
	]);
	if (!current()) return [];
	if (readPet(pet, did, pds)) found.add('atmochiPet');
	if (hasSprite(sprite)) found.add('rpgActor');
	// The legacy home page was stored as a publication. By itself it isn't a blog.
	const publication = blogs.some(
		({ rkey, data: { url } }) =>
			rkey !== 'blento.self' && typeof url === 'string' && /^https?:\/\//.test(url)
	);
	if (publication) found.add('app-articles');
	const active = statuses.some(({ rkey, data: { emoji, expires } }) => {
		if (typeof emoji !== 'string' || !emoji.trim()) return false;
		if (expires !== undefined && typeof expires !== 'string') return false;
		return activeStatus({ emoji, expires, rkey }, Date.now());
	});
	// Keep the variant: Now accepts Statusphere, not Bufo, even though they share a tile.
	if (active) found.add('bufoStatus');
	return [...found];
}
