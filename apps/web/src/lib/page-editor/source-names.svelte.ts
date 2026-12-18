import { SvelteMap, SvelteSet } from 'svelte/reactivity';
import { isDid } from '@atcute/lexicons/syntax';
import type { FeedSource } from '../page/feed.ts';
import { repoOf, type Known } from './source-labels.ts';

// Handles and publication names for source labels, read once per tab from public APIs.
// Never stored in the page: the record keeps DIDs and AT URIs only.
const handles = new SvelteMap<string, string | undefined>();
const publications = new SvelteMap<string, string | undefined>();
const asked = new SvelteSet<string>();

async function handleOf(did: string) {
	const [{ Client, simpleFetchHandler }, { BSKY_API_URL }] = await Promise.all([
		import('@atcute/client'),
		import('#lib/atproto/settings.ts')
	]);
	const client = new Client({ handler: simpleFetchHandler({ service: BSKY_API_URL }) });
	const res = await client.get('app.bsky.actor.getProfile', {
		params: { actor: did as `did:${string}:${string}` }
	});
	return res.ok && res.data.did === did ? res.data.handle : undefined;
}

function look(
	sources: FeedSource[],
	ownerDid?: string,
	own?: () => Promise<{ uri: string; name: string }[]>
) {
	for (const source of sources) {
		const did = source.authorDid;
		if (did && isDid(did) && !asked.has(did)) {
			asked.add(did);
			void handleOf(did)
				.then((handle) => handles.set(did, handle))
				.catch(() => {});
		}
		const uri = source.publication;
		const repo = repoOf(uri);
		if (uri && repo && !asked.has(uri)) {
			asked.add(uri);
			const list =
				repo === ownerDid && own
					? own()
					: import('./live.ts').then((live) => live.publications(repo));
			void list
				.then((all) => {
					for (const p of all) publications.set(p.uri, p.name);
					if (!publications.has(uri)) publications.set(uri, undefined);
				})
				.catch(() => asked.delete(uri));
		}
	}
}

/** Remember a name the user just picked, so the label is right before any lookup returns. */
export function rememberHandle(did: string, handle?: string) {
	if (handle) handles.set(did, handle);
}
export function rememberPublications(list: { uri: string; name: string }[]) {
	for (const p of list) publications.set(p.uri, p.name);
}

/** Known names for these sources, starting lookups for the rest. Read inside an effect or
 * derived so the label follows when they arrive. */
export function sourceNames(
	sources: FeedSource[],
	ownerHandle?: string,
	ownerDid?: string,
	own?: () => Promise<{ uri: string; name: string }[]>
): Known {
	if (typeof window !== 'undefined') queueMicrotask(() => look(sources, ownerDid, own));
	const known: Known = { ownerHandle, handles: {}, publications: {} };
	for (const s of sources) {
		if (s.authorDid) known.handles![s.authorDid] = handles.get(s.authorDid);
		if (s.publication) known.publications![s.publication] = publications.get(s.publication);
	}
	return known;
}
