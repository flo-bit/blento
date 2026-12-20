import { FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { did } from './session.ts';

export const repo = new FakeRepo(did);
const urls = new Map<string, string>();
export function imageUrl(cid?: string) {
	const image = cid && repo.blobs.get(cid);
	if (!cid || !image) return;
	if (!urls.has(cid))
		urls.set(cid, URL.createObjectURL(new Blob([image.bytes.slice()], { type: image.mimeType })));
	return urls.get(cid);
}

// Keep the real Kit save pipeline (including swaps and blob checks). Only this in-browser
// snapshot is durable. A concurrent editor must reload, never replace another tab's snapshot.
let revision: string | undefined;
export function snapshot(save = false) {
	return new Promise<void>((resolve, reject) => {
		const open = indexedDB.open('repo', 1);
		open.onupgradeneeded = () => open.result.createObjectStore('sites');
		open.onerror = () => reject(open.error);
		open.onsuccess = () => {
			const db = open.result;
			const tx = db.transaction('sites', save ? 'readwrite' : 'readonly');
			db.close();
			const sites = tx.objectStore('sites');
			const read = sites.get(did);
			tx.onabort = () => reject(tx.error);
			read.onsuccess = () => {
				const previous = read.result;
				if (save && previous?.revision !== revision) {
					reject(Object.assign(Error('InvalidSwap'), { status: 409 }));
					tx.abort();
					return;
				}
				const next = save ? crypto.randomUUID() : previous?.revision;
				if (save) sites.put({ revision: next, records: repo.records, blobs: repo.blobs }, did);
				else if (previous) {
					repo.records = previous.records;
					repo.blobs = previous.blobs;
				}
				tx.oncomplete = () => {
					revision = next;
					resolve();
				};
			};
		};
	});
}
