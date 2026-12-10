/**
 * `host.drafts` in IndexedDB (spec §4.3): unsaved edits survive a reload, on this device. Values
 * are JSON. Without IndexedDB (private windows, SSR) every call resolves and keeps nothing; the
 * core then keeps drafts in memory.
 */
import type { PageHost } from '@atmo-dev/kit/page';

const DB = 'page-editor-v3';
const STORE = 'drafts';

let opened: Promise<IDBDatabase | null> | undefined;

function db(): Promise<IDBDatabase | null> {
	if (typeof indexedDB === 'undefined') return Promise.resolve(null);
	return (opened ??= new Promise((resolve) => {
		const request = indexedDB.open(DB, 1);
		request.onupgradeneeded = () => request.result.createObjectStore(STORE);
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => resolve(null);
	}));
}

function run<T>(mode: IDBTransactionMode, act: (store: IDBObjectStore) => IDBRequest<T>) {
	return db().then(
		(database) =>
			new Promise<T | undefined>((resolve) => {
				if (!database) return resolve(undefined);
				const request = act(database.transaction(STORE, mode).objectStore(STORE));
				request.onsuccess = () => resolve(request.result);
				request.onerror = () => resolve(undefined);
			})
	);
}

export function idbDrafts(): NonNullable<PageHost['drafts']> {
	return {
		get: (key) => run('readonly', (store) => store.get(key)),
		set: async (key, value) => {
			await run('readwrite', (store) =>
				store.put(value === undefined ? null : JSON.parse(JSON.stringify(value)), key)
			);
		},
		delete: async (key) => {
			await run('readwrite', (store) => store.delete(key));
		}
	};
}
