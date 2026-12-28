import { reading } from './reading.mjs';

export type Snapshot = {
	did: string;
	handle: string;
	profile: {
		did: string;
		handle: string;
		displayName?: string;
		description?: string;
		avatar?: string;
		website?: string;
	};
	collections: string[];
	records: Record<string, { uri: string; cid: string; value: Record<string, unknown> }[]>;
	// Freeze the import base on first refresh, including the absence of a legacy home.
	importPublication?: Snapshot['records'][string][number] | null;
	website: 'present' | 'missing' | 'unknown';
	legacy: 'present' | 'missing' | 'unknown';
	warnings: string[];
	images: Record<string, { type: string; data: string }>;
	feed?: { post: { uri: string; embed?: unknown } }[];
};
export type Identity = {
	did: string;
	handle: string;
	generation: string;
	mode: 'Website' | 'Blento' | 'Blank';
	created: number;
};
export const prefix = (entry: Identity) => `atmo-simulation:${entry.did}:${entry.generation}:`;
export const channel = new BroadcastChannel('atmo-simulation');

// Snapshot and active generation change atomically. A stale tab can't delete a newer account.
function transaction<T>(write: boolean, run: (tx: IDBTransaction) => IDBRequest<T>) {
	return new Promise<T>((resolve, reject) => {
		const open = window.indexedDB.open('atmo-simulation', 1);
		open.onupgradeneeded = () => {
			open.result.createObjectStore('accounts');
			open.result.createObjectStore('snapshots');
		};
		open.onerror = () => reject(open.error);
		open.onsuccess = () => {
			const db = open.result;
			const tx = db.transaction(['accounts', 'snapshots'], write ? 'readwrite' : 'readonly');
			db.close();
			tx.onabort = () => reject(Error('Storage changed or full. Reopen Simulation.'));
			const request = run(tx);
			tx.oncomplete = () => resolve(request.result);
		};
	});
}
export const recent = () =>
	transaction<Identity[]>(false, (tx) => tx.objectStore('accounts').getAll());
export const load = (generation: string) =>
	transaction<Snapshot | undefined>(false, (tx) => tx.objectStore('snapshots').get(generation));
// Keep the generation, draft databases, local repo, site and import source intact. Open frames
// keep their in-memory state until the user reloads, so this cannot interrupt an active edit.
export async function updateReading(entry: Identity, fresh: Snapshot) {
	if (entry.did !== fresh.did) throw Error('Account changed');
	await transaction(true, (tx) => {
		const snapshots = tx.objectStore('snapshots');
		const check = snapshots.get(entry.generation);
		check.onsuccess = () => {
			const saved: Snapshot = check.result;
			if (saved?.did !== entry.did) return tx.abort();
			for (const name of Object.keys(reading)) {
				const present = fresh.collections.includes(name);
				if (present && !fresh.records[name]) continue;
				if (name === 'site.standard.publication' && saved.importPublication === undefined)
					saved.importPublication =
						saved.records[name]?.find((r) => r.uri === `at://${entry.did}/${name}/blento.self`) ??
						null;
				saved.collections = saved.collections.filter((c) => c !== name);
				if (present) saved.collections.push(name);
				delete saved.records[name];
				if (present) saved.records[name] = fresh.records[name];
				saved.warnings = saved.warnings.filter((w) => !w.startsWith(name + ' '));
				saved.warnings.push(...fresh.warnings.filter((w) => w.startsWith(name + ' ')));
			}
			snapshots.put(saved, entry.generation);
		};
		return check;
	});
}
export async function replace(previous?: Identity, next?: Identity, data?: Snapshot) {
	const did = (previous ?? next)!.did;
	await transaction(true, (tx) => {
		const accounts = tx.objectStore('accounts');
		const snapshots = tx.objectStore('snapshots');
		const check = accounts.get(did);
		check.onsuccess = () => {
			if (check.result?.generation !== previous?.generation) {
				tx.abort();
				return;
			}
			if (previous) {
				accounts.delete(did);
				snapshots.delete(previous.generation);
			}
			if (next && data) {
				accounts.put(next, did);
				snapshots.put(data, next.generation);
			}
		};
		return check;
	});
	if (previous) {
		channel.postMessage(previous.generation);
		for (const name of ['repo', 'page-editor-v3', 'atmo-page-trial'])
			window.indexedDB.deleteDatabase(prefix(previous) + name);
		for (const name of Object.keys(window.localStorage))
			if (name.startsWith(prefix(previous))) window.localStorage.removeItem(name);
	}
}
