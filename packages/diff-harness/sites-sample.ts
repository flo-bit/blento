/** The sample of sites (`live-parity-sites.json`) and the public record reads the checks use. */
import { readFileSync } from 'node:fs';

export interface Site {
	did: string;
	handle?: string;
	reasons: string[];
}

export function loadSites(only?: string, limit = Infinity): Site[] {
	const all: Site[] = JSON.parse(
		readFileSync(new URL('./live-parity-sites.json', import.meta.url), 'utf8')
	).sites;
	const wanted = only?.split(',').map((site) => site.trim());
	return (
		wanted
			? wanted.map(
					(key) =>
						all.find((site) => site.handle === key || site.did === key) ?? {
							did: key,
							handle: key.startsWith('did:') ? undefined : key,
							reasons: ['given on the command line']
						}
				)
			: all
	).slice(0, limit);
}

export const safeName = (key: string) => key.replace(/[^a-z0-9.-]/gi, '_');

export interface ListedRecord {
	rkey: string;
	cid: string;
	value: Record<string, unknown>;
}

/** Contrail's cross-actor `listRecords` on an origin's index (`/xrpc/<collection>.listRecords`). */
export async function listRecords(origin: string, actor: string, collection: string) {
	const records: ListedRecord[] = [];
	let cursor: string | undefined;
	for (let request = 0; request < 20; request++) {
		const url = new URL(`${origin}/xrpc/${collection}.listRecords`);
		url.searchParams.set('actor', actor);
		url.searchParams.set('limit', '100');
		if (cursor) url.searchParams.set('cursor', cursor);
		const response = await fetch(url, { headers: { 'user-agent': 'blento-live-parity' } });
		if (!response.ok) throw new Error(`${collection}.listRecords ${response.status}`);
		const data = (await response.json()) as { records: ListedRecord[]; cursor?: string };
		records.push(...data.records);
		cursor = data.cursor;
		if (!cursor || !data.records.length) break;
	}
	return records;
}
