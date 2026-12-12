import {
	blankDocument,
	isBlank,
	locate,
	toDraft,
	type PageDocument
} from '@atmo-dev/kit/page-editor/core';
import * as TID from '@atcute/tid';
import type { WebsiteData } from '#lib/types.ts';

// A sandbox document is never a repo, and has no access to the signed-in draft store.
const guest = 'did:example:atmo-guest';
export const guestData: WebsiteData = {
	did: guest,
	handle: 'Your name',
	page: '/',
	publication: {},
	profile: { did: guest, handle: 'guest.invalid' },
	cards: [],
	sections: [],
	additionalData: {},
	updatedAt: 0
};
export const newGuest = () => blankDocument(guest, TID.now());
export type Trial = { doc: PageDocument; icon?: Blob };

/** Only offer an explicit import into a pristine account. Never carry deletions or stored records. */
export function importTrial(source: PageDocument, target: PageDocument) {
	if (
		!isBlank(target) ||
		target.tasks.length ||
		target.deleted.length ||
		source.did !== guest ||
		source.origin !== 'blank' ||
		isBlank(source) ||
		source.site.cid !== null ||
		!source.pages.length ||
		source.pages.some((p) => p.cid !== null) ||
		source.tasks.some((t) => !['uploadImage', 'uploadDrawing', 'resolveHandle'].includes(t.kind))
	)
		throw new Error('This draft needs a new, empty site.');
	const first = source.pages[0].rkey;
	const home = target.pages[0].rkey;
	// Only rewrite references, not occurrences of IDs in prose or URLs to other people.
	const draft = toDraft(source);
	const rewrite = (value: unknown): unknown => {
		if (typeof value === 'string') {
			if (value === guest) return target.did;
			if (value.startsWith(`at://${guest}/`))
				return value
					.replace(`at://${guest}/page.atmo.page/${first}`, `at://${guest}/page.atmo.page/${home}`)
					.replace(`at://${guest}/`, `at://${target.did}/`);
		}
		if (Array.isArray(value)) return value.map(rewrite);
		if (value && typeof value === 'object')
			return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, rewrite(v)]));
		return value;
	};
	draft.did = target.did;
	draft.deleted = [];
	draft.site.value = rewrite(draft.site.value) as typeof draft.site.value;
	for (const page of draft.pages) {
		if (page.rkey === first) page.key = page.rkey = home;
		page.value = rewrite(page.value) as typeof page.value;
	}
	for (const task of draft.tasks) if (task.page === first) task.page = home;
	return draft;
}

// IndexedDB structured-clones the image bytes. Object URLs alone die at reload.
type Saved = Trial & { images: Map<string, Blob> };
function store<T>(
	mode: IDBTransactionMode,
	action: (s: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
	return new Promise((resolve, reject) => {
		const open = indexedDB.open('atmo-page-trial', 1);
		open.onupgradeneeded = () => open.result.createObjectStore('local');
		open.onerror = () => reject(open.error);
		open.onsuccess = () => {
			const db = open.result;
			const tx = db.transaction('local', mode);
			tx.onabort = () => reject(tx.error);
			try {
				const request = action(tx.objectStore('local'));
				tx.oncomplete = () => resolve(request.result);
			} catch (error) {
				reject(error);
			}
			db.close();
		};
	});
}
export async function discardTrial() {
	await store('readwrite', (s) => s.delete('draft'));
}
export async function readTrial(): Promise<Trial | undefined> {
	const saved: Saved | undefined = await store('readonly', (s) => s.get('draft'));
	if (!saved) return;
	for (const task of saved.doc.tasks)
		if (task.kind === 'uploadImage' && task.url.startsWith('blob:')) {
			const blob = saved.images.get(task.url);
			if (!blob) throw new Error('Image missing');
			const previous = task.url;
			task.url = URL.createObjectURL(blob);
			// A local image is a temporary self-link until the upload runs. Renew both references.
			const content = locate(saved.doc, task.page, task.node)?.node.content as
				{ uri?: string } | undefined;
			if (content?.uri === previous) content.uri = task.url;
		}
	return { doc: saved.doc, icon: saved.icon };
}
export function trialWriter() {
	let version = 0;
	return async (doc: PageDocument, icon?: Blob) => {
		const current = ++version;
		const images = new Map<string, Blob>();
		for (const task of doc.tasks)
			if (task.kind === 'uploadImage' && task.url.startsWith('blob:')) {
				const response = await fetch(task.url);
				if (!response.ok) throw new Error('Could not keep this image');
				images.set(task.url, await response.blob());
			}
		if (current !== version) return false;
		await store('readwrite', (s) => s.put({ doc, images, icon } satisfies Saved, 'draft'));
		return current === version;
	};
}
