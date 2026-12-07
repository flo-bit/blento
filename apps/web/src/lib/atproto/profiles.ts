/**
 * `getBlentoOrBskyProfile` for many DIDs at once, with the same output per DID:
 *
 * - Bluesky profiles through the AppView's `getProfiles`, 25 per call. A DID the batch does not
 *   return (or returns as `handle.invalid`) goes through `getDetailedProfile` as before.
 * - "Has a Blento site" (`app.blento.page/blento.self`, else `site.standard.publication/blento.self`)
 *   from the index instead of two PDS reads per DID:
 *   - an indexed page or publication record is used as is;
 *   - a DID with no Blento records in the index has neither (both collections are Blento's own;
 *     the index sees every `app.blento.*` writer);
 *   - a DID with Blento records but neither record indexed (the index holds the publication only
 *     of accounts it has looked at), and no recent not-found for the publication in the index:
 *     both are read from its PDS, at the same time.
 *   Without an index (the browser), or when it fails, both are read from the PDS for every DID.
 *
 * Runs in the browser too (the cards load again there); only the server passes `db`.
 */
import type { Did } from '@atcute/lexicons';
import type { D1Database } from '@cloudflare/workers-types';
import { Client, simpleFetchHandler } from '@atcute/client';
import {
	getBlentoOrBskyProfile,
	getCDNImageBlobUrl,
	getDetailedProfile,
	getRecord
} from './methods';
import { BSKY_API_URL } from './settings';

export type BlentoOrBskyProfile = Awaited<ReturnType<typeof getBlentoOrBskyProfile>>;
type Detailed = Awaited<ReturnType<typeof getDetailedProfile>>;
type Value = Record<string, unknown>;

const BATCH = 25;
const PAGE = 'app.blento.page';
const PUBLICATION = 'site.standard.publication';
const SQL_BATCH = 50;
const HOUR = 3_600_000;

const chunks = <T>(list: T[], size: number) =>
	Array.from({ length: Math.ceil(list.length / size) }, (_, i) =>
		list.slice(i * size, (i + 1) * size)
	);

/** Bluesky profiles by DID; a DID missing from the map gets `getDetailedProfile` on its own. */
async function bskyProfiles(dids: Did[]): Promise<Map<string, Detailed | undefined>> {
	const client = new Client({ handler: simpleFetchHandler({ service: BSKY_API_URL }) });
	const found = new Map<string, Detailed>();
	await Promise.all(
		chunks(dids, BATCH).map(async (actors) => {
			try {
				const res = await client.get('app.bsky.actor.getProfiles', { params: { actors } });
				if (!res.ok) return;
				for (const profile of res.data.profiles) {
					if (profile.handle !== 'handle.invalid') found.set(profile.did, profile);
				}
			} catch {
				// Each DID of the batch is asked for on its own below.
			}
		})
	);
	const out = new Map<string, Detailed | undefined>();
	await Promise.all(
		dids.map(async (did) => {
			out.set(did, found.get(did) ?? (await getDetailedProfile({ did }).catch(() => undefined)));
		})
	);
	return out;
}

async function query(db: D1Database, sql: (marks: string) => string, values: string[]) {
	const rows: Value[] = [];
	for (const chunk of chunks(values, SQL_BATCH)) {
		const marks = chunk.map(() => '?').join(',');
		const { results } = await db
			.prepare(sql(marks))
			.bind(...chunk)
			.all<Value>();
		rows.push(...(results ?? []));
	}
	return rows;
}

const parse = (record: unknown): Value | undefined => {
	try {
		const value = typeof record === 'string' ? JSON.parse(record) : undefined;
		return value && typeof value === 'object' ? value : undefined;
	} catch {
		return undefined;
	}
};

/**
 * The Blento page record of each DID as the old loaders read it: `value` (or undefined for none),
 * or `null` where the index cannot tell and the PDS has to be asked.
 */
async function indexedBlento(
	db: D1Database,
	dids: Did[]
): Promise<Map<string, Value | undefined | null>> {
	const uris = (collection: string) => dids.map((did) => `at://${did}/${collection}/blento.self`);
	const [pages, publications, misses, writers] = await Promise.all([
		query(db, (m) => `SELECT did, record FROM records_page WHERE uri IN (${m})`, uris(PAGE)),
		query(
			db,
			(m) => `SELECT did, record FROM records_publication WHERE uri IN (${m})`,
			uris(PUBLICATION)
		),
		// Contrail's own record of a publication its profile lookup did not find (it expires).
		query(
			db,
			(m) => `SELECT key, value FROM _contrail_meta WHERE key IN (${m})`,
			uris(PUBLICATION).map((uri) => `profile-miss:${uri}`)
		),
		// Accounts with any Blento record: only those can have a page or publication.
		Promise.all(
			['card', 'section', 'node', 'page'].map((name) =>
				query(db, (m) => `SELECT DISTINCT did FROM records_${name} WHERE did IN (${m})`, dids)
			)
		)
	]);
	const page = new Map(pages.map((row) => [String(row.did), parse(row.record)]));
	const publication = new Map(publications.map((row) => [String(row.did), parse(row.record)]));
	const now = Date.now();
	// A not-found answer is remembered for a day, a failed read for an hour: only the first say
	// the record is not there.
	const missing = new Set(
		misses
			.filter((row) => Number(row.value) > now + HOUR)
			.map((row) => String(row.key).split('/')[2])
	);
	const blento = new Set(writers.flat().map((row) => String(row.did)));
	const out = new Map<string, Value | undefined | null>();
	for (const did of dids) {
		const known = page.get(did) ?? publication.get(did);
		out.set(did, known ?? (blento.has(did) && !missing.has(did) ? null : undefined));
	}
	return out;
}

const publicationFromPds = (did: Did) =>
	getRecord({ did, collection: PUBLICATION, rkey: 'blento.self' })
		.then((record) => record?.value as Value | undefined)
		.catch(() => undefined);

const pageFromPds = (did: Did) =>
	getRecord({ did, collection: PAGE, rkey: 'blento.self' })
		.then((record) => record?.value as Value | undefined)
		.catch(() => undefined);

/** `getBlentoOrBskyProfile` for each DID (in order, without duplicates). */
export async function blentoOrBskyProfiles(
	dids: Did[],
	{ db }: { db?: D1Database } = {}
): Promise<Map<string, BlentoOrBskyProfile>> {
	const unique = [...new Set(dids)];
	const indexed = db ? await indexedBlento(db, unique).catch(() => undefined) : undefined;
	const [bsky, blento] = await Promise.all([
		bskyProfiles(unique),
		Promise.all(
			unique.map(async (did) => {
				const known = indexed?.get(did);
				if (indexed && known !== null) return known;
				// Both at once: the page wins, as in `getBlentoOrBskyProfile`.
				const [page, publication] = await Promise.all([pageFromPds(did), publicationFromPds(did)]);
				return page ?? publication;
			})
		)
	]);
	const out = new Map<string, BlentoOrBskyProfile>();
	unique.forEach((did, i) => {
		const page = blento[i];
		const response = bsky.get(did);
		const avatar = page?.icon
			? getCDNImageBlobUrl({ did, blob: page.icon as never })
			: response?.avatar;
		out.set(did, {
			did,
			handle: response?.handle ?? (did as `${string}.${string}`),
			displayName: (page?.name as string) || response?.displayName || response?.handle,
			avatar: avatar as `${string}:${string}`,
			hasBlento: Boolean(page),
			url: page?.url as string | undefined
		} as BlentoOrBskyProfile);
	});
	return out;
}
