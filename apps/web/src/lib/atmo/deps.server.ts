/**
 * The dependencies of one render (planning/page-cache.md §2): what the loader read besides
 * `@blento/sources`, which records its own reads through `ctx.deps`. Logged only for now; the
 * page store (step 4) keeps them.
 */
import {
	depRecorder,
	FRESHNESS,
	IDENTITY,
	nextDue,
	nextEventChange,
	parseAtUri,
	type Dep,
	type DepRecorder,
	type DepStatus,
	type Freshness,
	type RecordedDep
} from '@blento/sources';
import { isDid } from '@atcute/lexicons/syntax';
import type { Item } from '#lib/types.ts';

/** atmo.page's freshness: the package defaults (planning/page-cache.md §3). Override here. */
export const freshness: Freshness = FRESHNESS;

export interface RenderDeps {
	deps: RecordedDep[];
	/** When the page should be rendered again, whatever else happens. */
	nextDue: Date;
}

export { depRecorder };
export type { DepRecorder };

export function finish(recorder: ReturnType<typeof depRecorder>, now = Date.now()): RenderDeps {
	const deps = recorder.list();
	return { deps, nextDue: nextDue(deps, { now, freshness }) };
}

/** One line for logs: counts by kind, failures, and `nextDue`. */
export function summary({ deps, nextDue }: RenderDeps): string {
	const count = (kind: string) => deps.filter((entry) => entry.dep.kind === kind).length;
	const failed = deps.filter((entry) => entry.status === 'unavailable').length;
	return [
		`records=${count('records')}`,
		`backlinks=${count('backlinks')}`,
		`external=${count('external')}`,
		`clock=${count('clock')}`,
		`unavailable=${failed}`,
		`nextDue=${nextDue.toISOString()}`
	].join(' ');
}

export const recordsDep = (did: string, collection: string, rkey?: string): Dep => ({
	kind: 'records',
	did,
	collection,
	...(rkey ? { rkey } : {})
});

export const identityDep = (did: string): Dep => recordsDep(did, IDENTITY);

type Data = Record<string, unknown>;
const obj = (value: unknown): Data => (value && typeof value === 'object' ? (value as Data) : {});
const str = (value: unknown): string | undefined =>
	typeof value === 'string' && value !== '' ? value : undefined;

const PROFILE = 'app.bsky.actor.profile';
const EVENT = 'community.lexicon.calendar.event';
const RSVP = 'community.lexicon.calendar.rsvp';

/**
 * The card types that still load through their own `loadData` (`OLD_LOADERS`). They do not see
 * the recorder: their dependencies are read off their settings and their result, coarsely (one
 * collection per repository) until they move to sources. A type whose result is missing failed
 * (`loadAdditionalData` drops rejected loads): `unavailable`.
 */
export function oldLoaderDeps(
	cards: Item[],
	data: Record<string, unknown>,
	context: { did: string; now: number },
	deps: DepRecorder
): void {
	const types = new Set(cards.map((card) => card.cardType));
	for (const type of types) {
		const items = cards.filter((card) => card.cardType === type);
		const result = data[type];
		const status: DepStatus = Object.hasOwn(data, type) ? 'ok' : 'unavailable';
		const add = (dep: Dep) => deps.add(dep, status);
		switch (type) {
			case 'upcomingRsvps': {
				add(recordsDep(context.did, RSVP));
				const rsvps = obj(result).rsvps;
				const list = Array.isArray(rsvps) ? (rsvps as Data[]) : [];
				for (const rsvp of list) {
					const event = parseAtUri(rsvp.eventUri);
					if (event) add(recordsDep(event.did, EVENT, event.rkey));
					if (str(rsvp.hostDid)) add(recordsDep(String(rsvp.hostDid), PROFILE, 'self'));
				}
				// The card drops events that are over in the browser; the page is due then anyway.
				const next = nextEventChange(
					list.map((rsvp) => rsvp.event),
					context.now
				);
				if (next !== undefined) {
					deps.add({ kind: 'clock', at: new Date(next).toISOString() }, 'ok');
				}
				break;
			}
			case 'friends': {
				for (const item of items) {
					const friends = item.cardData.friends;
					for (const friend of Array.isArray(friends) ? friends : []) {
						if (typeof friend !== 'string' || !isDid(friend)) continue;
						add(recordsDep(friend, PROFILE, 'self'));
						// Whether the friend has a Blento site, and its name and icon.
						add(recordsDep(friend, 'app.blento.page', 'blento.self'));
						add(recordsDep(friend, 'site.standard.publication', 'blento.self'));
						add(identityDep(friend));
					}
				}
				break;
			}
			case 'sembleCollection': {
				const found = obj(result);
				for (const item of items) {
					const handle = str(item.cardData.handle);
					const rkey = str(item.cardData.collectionRkey);
					if (!handle || !rkey) continue;
					const loaded = obj(found[`${handle}/${rkey}`]);
					const cards = Array.isArray(loaded.cards) ? (loaded.cards as Data[]) : [];
					// The repository's DID: named as such, or found in the result's records.
					const did = isDid(handle)
						? handle
						: cards.map((card) => parseAtUri(card.uri)?.did).find(Boolean);
					if (!did) {
						// A handle and no records to tell its DID: only a timer refreshes it.
						add({ kind: 'external', origin: `https://${handle}`, method: 'sembleCollection' });
						continue;
					}
					add(recordsDep(did, 'network.cosmik.collection', rkey));
					add(recordsDep(did, 'network.cosmik.collectionLink'));
					add(recordsDep(did, 'network.cosmik.card'));
					add(identityDep(did));
				}
				break;
			}
			case 'grain-gallery': {
				const found = obj(result);
				for (const item of items) {
					const uri = str(item.cardData.galleryUri);
					if (!uri) continue;
					const photos = Array.isArray(found[uri]) ? (found[uri] as Data[]) : [];
					const gallery = parseAtUri(uri);
					const did = gallery?.did ?? photos.map((photo) => parseAtUri(photo.uri)?.did)[0];
					if (!did) {
						add({ kind: 'external', origin: uri, method: 'grain-gallery' });
						continue;
					}
					add(recordsDep(did, 'social.grain.gallery', gallery?.rkey));
					add(recordsDep(did, 'social.grain.gallery.item'));
					for (const photo of photos) {
						const at = parseAtUri(photo.uri);
						if (at) add(recordsDep(at.did, at.collection));
					}
					add(identityDep(did));
				}
				break;
			}
			default:
				// Any other loader: nothing is known about what it reads.
				add({ kind: 'external', origin: 'loadData', method: type });
		}
	}
}
