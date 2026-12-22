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
