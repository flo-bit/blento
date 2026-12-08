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

	return {
		async get(collection, rkey) {
			const nsid = 'com.atproto.repo.getRecord';
			const response = await get(nsid, { repo: did, collection, rkey });
			if (response.ok) return response.data as ReadEntry;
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
			let cursor: string | undefined;
			do {
				const response = await get(nsid, { repo: did, collection, limit: 100, cursor });
				if (!response.ok) throw failed(nsid, response);
				out.push(...(response.data.records as ReadEntry[]));
				cursor = response.data.cursor as string | undefined;
			} while (cursor);
			return out;
		}
	};
}
