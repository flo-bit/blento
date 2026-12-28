import type { CardDefinition } from '../../types';
import { getClient, getRecord, resolveHandle } from '#lib/atproto/index.ts';
import { isDid, type Did } from '@atcute/lexicons/syntax';
import SembleCollectionCard from './SembleCollectionCard.svelte';
import CreateSembleCollectionCardModal from './CreateSembleCollectionCardModal.svelte';
import SourceSettings from '../../_settings/SourceSettings.svelte';

export type SembleCard = {
	uri: string;
	type: 'URL' | 'NOTE';
	url?: string;
	title?: string;
	description?: string;
	imageUrl?: string;
	siteName?: string;
	text?: string;
	createdAt?: string;
};

export type SembleCollectionData = {
	name: string;
	description?: string;
	cards: SembleCard[];
};

function parseSembleUrl(url: string) {
	const match = url.match(/^https?:\/\/semble\.so\/profile\/([^/]+)\/collections\/([a-z0-9]+)$/);
	if (!match) return null;
	return { handle: match[1], rkey: match[2] };
}

type Listed = { uri: string; value: any };
type Page = { records: Listed[]; cursor?: string };

const rkeyOf = (record: Listed) => record.uri.slice(record.uri.lastIndexOf('/') + 1);

/**
 * Every record of a collection, in the order `listRecords` gives them. A long listing is read from
 * both ends at once (`reverse`), which halves the pages read one after another; the two halves
 * are joined where they meet. A PDS that does not honour `reverse` is read from one end as before.
 */
export async function listAll(
	did: Did,
	collection: `${string}.${string}.${string}`
): Promise<Listed[]> {
	const client = await getClient({ did });
	const page = async (cursor?: string, reverse?: boolean): Promise<Page> => {
		const res = await client.get('com.atproto.repo.listRecords', {
			params: { repo: did, collection, limit: 100, cursor, reverse }
		});
		if (!res.ok) throw new Error(`listRecords ${collection}: ${res.status}`);
		return res.data as unknown as Page;
	};

	const [forward, backward] = await Promise.all([
		page(),
		page(undefined, true).catch(() => undefined)
	]);
	const a = [...forward.records];
	if (!forward.cursor || a.length < 2) return serial(a, forward.cursor, page);
	// Forward order: rkeys falling (the default) or rising. `after(x, y)`: x comes after y.
	const falling = rkeyOf(a[0]) > rkeyOf(a[a.length - 1]);
	const after = (x: Listed, y: Listed) => (falling ? rkeyOf(x) < rkeyOf(y) : rkeyOf(x) > rkeyOf(y));
	const b = [...(backward?.records ?? [])];
	// The reverse listing starts at the far end: not before the last record read forward.
	const reversed = b.length > 0 && !after(a[a.length - 1], b[0]);
	if (!reversed) return serial(a, forward.cursor, page);

	let cursorA: string | undefined = forward.cursor;
	let cursorB = backward?.cursor;
	// Not met while the reverse listing's last record still comes after the forward one's.
	while (cursorA && cursorB && after(b[b.length - 1], a[a.length - 1])) {
		const [nextA, nextB]: (Page | undefined)[] = await Promise.all([
			page(cursorA).catch(() => undefined),
			page(cursorB, true).catch(() => undefined)
		]);
		// A failed page: the rest from the forward end, one page after another, as before.
		if (!nextA || !nextB) return serial(a, nextA ? nextA.cursor : cursorA, page, nextA?.records);
		a.push(...nextA.records);
		b.push(...nextB.records);
		cursorA = nextA.cursor;
		cursorB = nextB.cursor;
	}
	if (!cursorA) return a;
	const seen = new Set(a.map((record) => record.uri));
	return [...a, ...b.reverse().filter((record) => !seen.has(record.uri))];
}

/** The rest of a listing, one page after another (`listRecords` in `methods.ts`). */
async function serial(
	out: Listed[],
	cursor: string | undefined,
	page: (cursor?: string) => Promise<Page>,
	more: Listed[] = []
): Promise<Listed[]> {
	out.push(...more);
	while (cursor) {
		const next = await page(cursor).catch(() => undefined);
		if (!next) break;
		out.push(...next.records);
		cursor = next.cursor;
	}
	return out;
}

async function loadCollectionData(
	handle: string,
	collectionRkey: string,
	lists: Map<string, Promise<Listed[]>> = new Map()
): Promise<SembleCollectionData | undefined> {
	const did = isDid(handle)
		? handle
		: await resolveHandle({ handle: handle as `${string}.${string}` });
	if (!did) return undefined;

	const collectionUri = `at://${did}/network.cosmik.collection/${collectionRkey}`;
	// One listing per repository and collection, for all cards of the page.
	const list = (collection: `${string}.${string}.${string}`) => {
		const key = `${did}/${collection}`;
		let found = lists.get(key);
		if (!found) {
			found = listAll(did, collection);
			lists.set(key, found);
		}
		return found;
	};

	const [collection, allLinks, allCards] = await Promise.all([
		getRecord({
			did,
			collection: 'network.cosmik.collection',
			rkey: collectionRkey
		}).catch(() => undefined),
		list('network.cosmik.collectionLink'),
		list('network.cosmik.card')
	]);

	if (!collection) return undefined;

	const linkedCardUris = new Set(
		allLinks
			.filter((link: any) => link.value.collection?.uri === collectionUri)
			.map((link: any) => link.value.card?.uri)
	);

	const cards: SembleCard[] = allCards
		.filter((card: any) => linkedCardUris.has(card.uri))
		.map((card: any) => {
			const v = card.value;
			const content = v.content;
			if (v.type === 'URL') {
				return {
					uri: card.uri,
					type: 'URL' as const,
					url: content?.url,
					title: content?.metadata?.title,
					description: content?.metadata?.description,
					imageUrl: content?.metadata?.imageUrl,
					siteName: content?.metadata?.siteName,
					createdAt: v.createdAt
				};
			}
			return {
				uri: card.uri,
				type: 'NOTE' as const,
				text: content?.text,
				createdAt: v.createdAt
			};
		});

	return {
		name: collection.value.name as string,
		description: collection.value.description as string | undefined,
		cards
	};
}

export const SembleCollectionCardDefinition = {
	type: 'sembleCollection',
	contentComponent: SembleCollectionCard,
	creationModalComponent: CreateSembleCollectionCardModal,
	settingsComponent: SourceSettings,
	source: {
		label: 'Collection URL',
		placeholder: 'Paste a Semble collection link',
		errorMessage: "That doesn't look like a Semble collection link"
	},
	createNew: (card) => {
		card.w = 4;
		card.mobileW = 8;
		card.h = 4;
		card.mobileH = 6;
	},
	loadData: async (items) => {
		const lists = new Map<string, Promise<Listed[]>>();
		const loaded: (SembleCollectionData | undefined)[] = [];
		// The cards at the same time, a few at once; results keep the order of the cards.
		const queue = items.map((item, index) => ({ item, index }));
		const worker = async () => {
			for (let next = queue.shift(); next; next = queue.shift()) {
				const { handle, collectionRkey: rkey } = next.item.cardData;
				if (!handle || !rkey) continue;
				loaded[next.index] = await loadCollectionData(handle, rkey, lists).catch(
					() => undefined // skip failed fetches
				);
			}
		};
		await Promise.all(Array.from({ length: Math.min(3, items.length) }, worker));
		const results: Record<string, SembleCollectionData> = {};
		items.forEach((item, index) => {
			const data = loaded[index];
			if (data) results[`${item.cardData.handle}/${item.cardData.collectionRkey}`] = data;
		});
		return results;
	},
	// Kept for an hour; a stale copy is shown while a new one loads in the background.
	cacheLoadData: { ttl: 3600 },
	onUrlHandler: (url, item) => {
		const parsed = parseSembleUrl(url);
		if (!parsed) return null;
		item.cardData.handle = parsed.handle;
		item.cardData.collectionRkey = parsed.rkey;
		item.cardData.href = url;
		item.w = 4;
		item.mobileW = 8;
		item.h = 4;
		item.mobileH = 6;
		return item;
	},
	urlHandlerPriority: 5,
	minH: 2,

	keywords: ['semble', 'collection', 'bookmarks', 'links', 'cards', 'cosmik'],
	groups: ['Social'],
	name: 'Semble Collection',
	icon: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M2.25 12.75V12A2.25 2.25 0 0 1 4.5 9.75h15A2.25 2.25 0 0 1 21.75 12v.75m-8.69-6.44-2.12-2.12a1.5 1.5 0 0 0-1.061-.44H4.5A2.25 2.25 0 0 0 2.25 6v12a2.25 2.25 0 0 0 2.25 2.25h15A2.25 2.25 0 0 0 21.75 18V9a2.25 2.25 0 0 0-2.25-2.25h-5.379a1.5 1.5 0 0 1-1.06-.44Z" /></svg>`
} as CardDefinition & { type: 'sembleCollection' };
