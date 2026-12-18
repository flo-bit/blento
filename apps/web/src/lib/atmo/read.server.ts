/**
 * Reads from the owner's PDS for the editor. Unlike the readers the renderer uses, these never
 * turn a failure into "no record" or a shorter list: what the editor loads is written back, so a
 * PDS that could not answer must stop the load.
 */
import type { Client } from '@atcute/client';
import type { Did } from '@atcute/lexicons';

type Data = Record<string, unknown>;
export type ReadEntry = { uri: string; cid?: string; value: Data };

export interface Reader {
	/** One record, or null when the repository has none under that key. */
	get(collection: string, rkey: string): Promise<ReadEntry | null>;
	/** Every record of a collection. */
	list(collection: string): Promise<ReadEntry[]>;
}

/** The PDS could not answer. Not thrown for a record that does not exist. */
export class ReadError extends Error {}

export function strictReader(client: Client, did: Did): Reader {
	// `Client.get` is typed by lexicon; these collections have none here.
	const get = (nsid: string, params: Data) =>
		(
			client as unknown as {
				get(
					nsid: string,
					options: { params: Data }
				): Promise<{ ok: boolean; status: number; data: Data }>;
			}
		)
			.get(nsid, { params })
			.catch((cause) => {
				throw new ReadError(`${nsid}: ${cause instanceof Error ? cause.message : cause}`);
			});
	const failed = (nsid: string, response: { status: number; data: Data }) =>
		new ReadError(`${nsid}: ${response.status} ${String(response.data?.error ?? '')}`);

	function checked(collection: string, entry: ReadEntry, key?: string) {
		const prefix = `at://${did}/${collection}/`;
		if (
			typeof entry?.uri !== 'string' ||
			!entry.uri.startsWith(prefix) ||
			!entry.uri.slice(prefix.length) ||
			entry.uri.slice(prefix.length).includes('/') ||
			(key && entry.uri !== prefix + key) ||
			!entry.cid ||
			entry.value?.$type !== collection
		)
			throw new ReadError(`Invalid ${collection} record`);
		return entry;
	}

	return {
		async get(collection, rkey) {
			const nsid = 'com.atproto.repo.getRecord';
			const response = await get(nsid, { repo: did, collection, rkey });
			if (response.ok) return checked(collection, response.data as ReadEntry, rkey);
			// Older PDS versions answer InvalidRequest with this message; some answer 404.
			const missing =
				(response.status === 400 || response.status === 404) &&
				(response.data?.error === 'RecordNotFound' ||
					/^could not locate record/i.test(String(response.data?.message ?? '')));
			if (missing) return null;
			throw failed(nsid, response);
		},
		async list(collection) {
			const nsid = 'com.atproto.repo.listRecords';
			const out: ReadEntry[] = [];
			const seen = new Set<string>();
			const cursors = new Set<string>();
			let cursor: string | undefined;
			do {
				const response = await get(nsid, { repo: did, collection, limit: 100, cursor });
				if (!response.ok) throw failed(nsid, response);
				const { records } = response.data;
				if (!Array.isArray(records)) throw new ReadError('Missing list');
				for (const record of records) {
					const entry = checked(collection, record);
					if (seen.has(entry.uri)) throw new ReadError('Duplicate record');
					seen.add(entry.uri);
					out.push(entry);
				}
				cursor = response.data.cursor as string | undefined;
				if (cursor !== undefined) {
					if (!records.length || typeof cursor !== 'string' || !cursor || cursors.has(cursor))
						throw new ReadError('Invalid cursor');
					cursors.add(cursor);
				}
			} while (cursor);
			return out;
		}
	};
}
