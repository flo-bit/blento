/**
 * Editable copies of the homepage layouts, in a database of their own. The guest trial, signed-in
 * drafts and earlier copies are never read or replaced: each Edit adds one copy.
 */
import { locate, type PageDocument } from '@atmo-dev/kit/page-editor/core';
import { trialWriter, type Trial } from '#lib/page-editor/guest.ts';
import type { Copy } from './edit-draft.ts';

const DB = 'atmo-home-preview';
const STORE = 'copies';

/** `from`: the preview's own query, to go back to it. */
export type About = { name: string; from: string; created: number };
type Change = NonNullable<Parameters<typeof trialWriter>[1]>;
type Saved = About & NonNullable<Parameters<Change>[1]>;

function run<T>(
	mode: IDBTransactionMode,
	action: (store: IDBObjectStore, done: (value: T) => void) => void
): Promise<T> {
	return new Promise((resolve, reject) => {
		const open = indexedDB.open(DB, 1);
		open.onupgradeneeded = () => open.result.createObjectStore(STORE);
		open.onerror = () => reject(open.error);
		open.onsuccess = () => {
			const db = open.result;
			try {
				const tx = db.transaction(STORE, mode);
				let result: T;
				tx.onabort = () => reject(tx.error ?? new Error('Storage stopped'));
				tx.oncomplete = () => resolve(result);
				action(tx.objectStore(STORE), (value) => (result = value));
			} catch (error) {
				reject(error);
			} finally {
				db.close();
			}
		};
	});
}

/** Stores a new copy and returns its id. `add` refuses an id that is taken. */
export async function addCopy(copy: Copy, about: About): Promise<string> {
	const id = crypto.randomUUID();
	const saved: Saved = { ...about, ...copy, revision: crypto.randomUUID() };
	await run<void>('readwrite', (store) => void store.add(saved, id));
	return id;
}

export const listCopies = () =>
	run<(About & { id: string })[]>('readonly', (store, done) => {
		const found: (About & { id: string })[] = [];
		done(found);
		const request = store.openCursor();
		request.onsuccess = () => {
			const cursor = request.result;
			if (!cursor) return void found.sort((a, b) => b.created - a.created);
			const { name, from, created } = cursor.value as Saved;
			found.push({ id: String(cursor.key), name, from, created });
			cursor.continue();
		};
	});

/** Gives each kept file a live URL. Throws when one is gone, and leaves the stored copy alone. */
export function revive(doc: PageDocument, images: Map<string, Blob>) {
	const live = new Map<string, string>();
	const local = doc.tasks.filter((task) => task.kind === 'uploadImage');
	for (const { url } of local)
		if (url.startsWith('blob:') && !images.has(url)) throw new Error('Photo missing');
	for (const task of local) {
		const previous = task.url;
		const blob = images.get(previous);
		if (!blob) continue;
		const url = live.get(previous) ?? URL.createObjectURL(blob);
		live.set(previous, url);
		task.url = url;
		const content = locate(doc, task.page, task.node)?.node.content as { uri?: string } | undefined;
		if (content?.uri === previous) content.uri = url;
	}
	return doc;
}

export async function openCopy(id: string): Promise<(Trial & About) | undefined> {
	const saved = await run<Saved | undefined>('readonly', (store, done) => {
		const request = store.get(id);
		request.onsuccess = () => done(request.result);
	});
	if (!saved) return;
	const { images, doc, siteFiles, revision, name, from, created } = saved;
	return { doc: revive(doc, images), siteFiles, revision, name, from, created };
}

/** The guest editor's change step, for one copy: compares and writes in one transaction. */
const changeCopy =
	(id: string): Change =>
	(expected, next) =>
		run<boolean>(next === undefined ? 'readonly' : 'readwrite', (store, done) => {
			const request = store.get(id);
			request.onsuccess = () => {
				const saved: Saved | undefined = request.result;
				const same = !!saved && saved.revision === expected;
				done(same);
				if (!same || next === undefined) return;
				if (next === null) store.delete(id);
				else {
					const { name, from, created } = saved;
					store.put({ name, from, created, ...next }, id);
				}
			};
		});

/**
 * The guest editor's own writer, with one step left out. It calls `check` only on the way to
 * signing in and importing, and that never goes on from here: the copy holds demo content.
 */
export function copyWriter(id: string, trial: Trial, onpublish: () => void) {
	return {
		...trialWriter(trial, changeCopy(id)),
		check() {
			onpublish();
			return new Promise<boolean>(() => {});
		}
	};
}
