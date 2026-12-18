import { getRecord } from '#lib/atproto/index.ts';
import type { Item, PronounsRecord, WebsiteData } from '#lib/types.ts';
import type { Did } from '@atcute/lexicons';
import { getCDNImageBlobUrl } from '#lib/atproto/methods.ts';
import { CardDefinitionsByType } from '#lib/cards/index.ts';
import type { CacheService } from '#lib/helpers/cache.ts';
import type { AppBskyActorDefs } from '@atcute/bluesky';

export function formatPronouns(
	record: PronounsRecord | undefined,
	profile: WebsiteData['profile'] | undefined
): string | undefined {
	if (record?.value?.sets?.length) {
		const sets = record.value.sets;
		const displayMode = record.value.displayMode ?? 'all';
		const setsToShow = displayMode === 'firstOnly' ? sets.slice(0, 1) : sets;
		return setsToShow.map((s) => s.forms.join('/')).join(' · ');
	}
	const pronouns = (profile as Record<string, unknown>)?.pronouns;
	if (pronouns && typeof pronouns === 'string') return pronouns;
	return undefined;
}

export type ContrailProfile = {
	did: string;
	handle?: string;
	collection?: string;
	rkey?: string;
	value?: unknown;
};

/**
 * Extract a bsky-style profile, publication, and pronouns from contrail profile entries.
 */
export function extractProfileData(
	did: string,
	profiles: ContrailProfile[]
): {
	profile: AppBskyActorDefs.ProfileViewDetailed;
	publication: WebsiteData['publication'] | undefined;
	pronounsRecord: PronounsRecord | undefined;
} {
	let bskyRecord: Record<string, unknown> | undefined;
	let pubRecord: Record<string, unknown> | undefined;
	let pronounsValue: Record<string, unknown> | undefined;
	let handle = did;

	for (const p of profiles) {
		if (p.did !== did) continue;
		if (p.handle && p.handle !== 'handle.invalid') handle = p.handle;

		const value = p.value as Record<string, unknown> | undefined;
		if (p.collection === 'app.bsky.actor.profile' && value) {
			bskyRecord = value;
		}
		if (p.collection === 'site.standard.publication' && value && !pubRecord) {
			pubRecord = value;
		}
		if (p.collection === 'app.blento.page' && p.rkey === 'blento.self' && value) {
			pubRecord = value;
		}
		if (p.collection === 'app.nearhorizon.actor.pronouns' && value) {
			pronounsValue = value;
		}
	}

	const avatar = bskyRecord?.avatar
		? getCDNImageBlobUrl({
				did,
				blob: bskyRecord.avatar as { $type: 'blob'; ref: { $link: string } }
			})
		: undefined;

	const profile = {
		did: did as Did,
		handle: handle as `${string}.${string}`,
		displayName: (bskyRecord?.displayName as string) ?? handle,
		description: bskyRecord?.description as string | undefined,
		avatar
	} as AppBskyActorDefs.ProfileViewDetailed;

	const publication = pubRecord ? (pubRecord as WebsiteData['publication']) : undefined;

	const pronounsRecord = pronounsValue ? ({ value: pronounsValue } as PronounsRecord) : undefined;

	return { profile, publication, pronounsRecord };
}

export async function tryContrail<T>(
	label: string,
	fn: () => Promise<T | null>
): Promise<T | null> {
	try {
		return await fn();
	} catch (e) {
		console.error(`Contrail ${label} failed`, e);
		return null;
	}
}

export function getPronounsFromPDS(did: Did) {
	return getRecord({
		did,
		collection: 'app.nearhorizon.actor.pronouns',
		rkey: 'self'
	}).catch(() => undefined) as Promise<PronounsRecord | undefined>;
}

function hashCardData(items: Item[]): string {
	const str = JSON.stringify(items.map((i) => i.cardData ?? null));
	let hash = 0x811c9dc5;
	for (let i = 0; i < str.length; i++) {
		hash ^= str.charCodeAt(i);
		hash = Math.imul(hash, 0x01000193);
	}
	return (hash >>> 0).toString(36);
}

export async function loadAdditionalData(
	cards: Item[],
	{
		did,
		handle,
		cache,
		platform
	}: { did: Did; handle: string; cache?: CacheService; platform?: App.Platform }
) {
	const cardTypes = new Set(cards.map((v) => v.cardType ?? '') as string[]);
	const cardTypesArray = Array.from(cardTypes);
	const additionDataPromises: Record<string, Promise<unknown>> = {};

	for (const cardType of cardTypesArray) {
		const cardDef = CardDefinitionsByType[cardType];
		const items = cards.filter((v) => cardType === v.cardType);

		try {
			if (cardDef?.loadDataServer) {
				additionDataPromises[cardType] = cardDef.loadDataServer(items, {
					did,
					handle,
					cache,
					platform
				});
			} else if (cardDef?.loadData) {
				const db = platform?.env?.DB;
				const load = () => cardDef.loadData!(items, { did, handle, cache, db });
				if (cache && cardDef.cacheLoadData) {
					// As KV gives it back (no shared objects, no undefined fields): a fresh result
					// serializes into the page the same as a cached one.
					const loader = () => load().then((value) => JSON.parse(JSON.stringify(value ?? null)));
					const opts = typeof cardDef.cacheLoadData === 'object' ? cardDef.cacheLoadData : {};
					const key = `${cardType}:${did}:${hashCardData(items)}`;
					additionDataPromises[cardType] = cache.swr('card-data', key, loader, {
						ttl: opts.ttl,
						staleWindow: opts.staleWindow,
						waitUntil: platform?.ctx?.waitUntil
					});
				} else {
					additionDataPromises[cardType] = load();
				}
			}
		} catch {
			console.error('error getting additional data for', cardType);
		}
	}

	await Promise.all(Object.values(additionDataPromises));

	const additionalData: Record<string, unknown> = {};
	for (const [key, value] of Object.entries(additionDataPromises)) {
		try {
			additionalData[key] = await value;
		} catch (error) {
			console.log('error loading', key, error);
		}
	}

	return additionalData;
}
