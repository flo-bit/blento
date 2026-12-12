/**
 * `host.drafts` in IndexedDB (spec §4.3): unsaved edits survive a reload, on this device. Values
 * are JSON. Without IndexedDB (private windows, SSR) every call resolves and keeps nothing; the
 * core then keeps drafts in memory.
 */
import type { PageHost } from '@atmo-dev/kit/page';
import type { SiteIcons } from './site-icons.ts';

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

/** Kit drafts contain a replay log as well as the current page. Keep local uploads alongside
 * the log in IndexedDB; both the upload and its temporary self-link need the same live URL. */
export function draftImages() {
	const live = new Map<string, string>();
	const blobs = new Map<string, Blob>();
	return {
		async pack(value: unknown) {
			const urls = new Set<string>();
			const json = JSON.stringify(value ?? null, (_, item) => {
				if (
					item?.kind === 'uploadImage' &&
					typeof item.url === 'string' &&
					item.url.startsWith('blob:')
				)
					urls.add(item.url);
				return item;
			});
			const record = JSON.parse(json);
			if (!urls.size) return record;
			const images = new Map<string, Blob>();
			for (const url of urls) {
				let blob = blobs.get(url);
				if (!blob) {
					try {
						const response = await fetch(url);
						if (response.ok) blob = await response.blob();
					} catch {
						/* Older drafts may already have expired URLs. Keep their other edits. */
					}
				}
				if (blob) {
					blobs.set(url, blob);
					live.set(url, url);
					images.set(url, blob);
				}
			}
			if (images.size) record.localImages = images;
			return record;
		},
		unpack(record: unknown) {
			if (
				!record ||
				typeof record !== 'object' ||
				!('localImages' in record) ||
				!(record.localImages instanceof Map)
			)
				return record;
			const { localImages, ...draft } = record;
			for (const [previous, blob] of localImages) {
				if (live.has(previous)) continue;
				const url = URL.createObjectURL(blob);
				live.set(previous, url);
				blobs.set(url, blob);
			}
			return JSON.parse(
				JSON.stringify(draft, (key, value) =>
					(key === 'uri' || key === 'url') && localImages.has(value) ? live.get(value) : value
				)
			);
		}
	};
}

export function idbDrafts(icons?: SiteIcons): NonNullable<PageHost['drafts']> {
	const images = draftImages();
	return {
		get: async (key) => {
			const record = await run('readonly', (store) => store.get(key));
			if (record?.localIcon instanceof Blob && icons) {
				await icons.add(record.localIcon);
				delete record.localIcon;
			}
			return images.unpack(record);
		},
		set: async (key, value) => {
			const record = await images.pack(value);
			const icon = record?.collection === 'page.atmo.site' && icons?.file(record.value);
			if (icon) record.localIcon = icon;
			await run('readwrite', (store) => store.put(record, key));
		},
		delete: async (key) => {
			await run('readwrite', (store) => store.delete(key));
		}
	};
}
