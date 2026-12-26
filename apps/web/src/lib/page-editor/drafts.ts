/**
 * `host.drafts` in IndexedDB (spec §4.3): unsaved edits survive a reload, on this device. Values
 * are JSON. Without IndexedDB (private windows, SSR) every call resolves and keeps nothing; the
 * core then keeps drafts in memory.
 */
import type { PageDocument, RecordDraft } from '@atmo-dev/kit/page-editor/core';
import type { PageHost } from '@atmo-dev/kit/page';
import type { SiteIcons } from './site-icons.ts';

const DB = 'page-editor-v3';
const STORE = 'drafts';

let opened: Promise<IDBDatabase | null> | undefined;

function db(): Promise<IDBDatabase | null> {
	return (opened ??= new Promise<IDBDatabase | null>((resolve) => {
		// A denied IDB getter or synchronous open failure is the same memory-only
		// session as an asynchronous open error. Never retry mid-session.
		if (typeof indexedDB === 'undefined') return resolve(null);
		const request = indexedDB.open(DB, 1);
		request.onupgradeneeded = () => request.result.createObjectStore(STORE);
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => resolve(null);
	}).catch(() => null));
}

// Boolean reviews (including older drafts) are advisory. Actual loss requires
// acknowledgement on each open. Keep it beside the base, never in the records.
export type BlentoReview = boolean | { omitted: number; partial: boolean };
export type StartingPoint = { doc: PageDocument; review?: BlentoReview };

// Kit stores changes relative to the original document. Keep that immutable base even
// before the first edit. Race two choices against each other AND the Kit draft index.
export async function startingPoint(did: string, choice?: StartingPoint, resumeKey?: string) {
	return readStartingPoint(did, { choice, resumeKey });
}

/** Only a fresh template can start in memory. Imports and existing stores still
 * require a successful check of the exact base and draft index. */
export async function templateStartAllowed(initial: PageDocument, choseBlank: boolean) {
	if (initial.origin !== 'blank' || initial.site.cid !== null) return false;
	if (!(await db())) return !choseBlank;
	const { base, existing } = await startingPoint(initial.did);
	return (
		!existing &&
		!!base === choseBlank &&
		(!base || (base.doc.origin === 'blank' && base.doc.site.value.home === initial.site.value.home))
	);
}

async function readStartingPoint(
	did: string,
	{
		choice,
		resumeKey,
		published
	}: { choice?: StartingPoint; resumeKey?: string; published?: boolean }
) {
	const database = await db();
	if (!database) throw new Error('Local drafts unavailable');
	return new Promise<{ base?: StartingPoint; existing: boolean; legacyDraft: boolean }>(
		(resolve, reject) => {
			const tx = database.transaction(STORE, choice || published ? 'readwrite' : 'readonly');
			const store = tx.objectStore(STORE);
			const key = `onboarding:${did}`;
			const saved = store.get(key);
			const index = store.get(`page.atmo.draft:${did}:index`);
			tx.onabort = () => reject(tx.error);
			index.onsuccess = () => {
				const entries: string[] = index.result === undefined ? [] : index.result;
				if (
					!Array.isArray(entries) ||
					entries.some(
						(entry) => typeof entry !== 'string' || !entry.startsWith(`page.atmo.draft:${did}:`)
					)
				) {
					tx.abort();
					return;
				}
				const existing = entries.length > 0;
				const legacyDraft = !!resumeKey && entries.includes(resumeKey);
				const base: StartingPoint | undefined =
					saved.result ??
					(!existing || (legacyDraft && choice?.doc.origin === 'legacy') ? choice : undefined);
				if (
					base &&
					(base.doc?.did !== did ||
						(base.review !== undefined &&
							typeof base.review !== 'boolean' &&
							(base.doc.origin !== 'legacy' ||
								!Number.isSafeInteger(base.review?.omitted) ||
								base.review.omitted < 0 ||
								typeof base.review.partial !== 'boolean')) ||
						base.doc.site?.cid !== null ||
						!Array.isArray(base.doc.pages) ||
						!base.doc.pages.length ||
						base.doc.site.value?.home !== `at://${did}/page.atmo.page/${base.doc.pages[0].rkey}` ||
						base.doc.pages.some(
							(page) => page?.cid !== null || page.value?.site !== `at://${did}/page.atmo.site/self`
						) ||
						!Array.isArray(base.doc.tasks) ||
						!Array.isArray(base.doc.deleted) ||
						!!base.doc.deleted.length ||
						!['blank', 'legacy'].includes(base.doc.origin))
				) {
					tx.abort();
					return;
				}
				// Publication on another device supersedes a starting choice, but never
				// remove the replay base from under even one outstanding Kit draft.
				if (published && base && !existing) store.delete(key);
				if (base && !saved.result) store.add(base, key);
				tx.oncomplete = () => resolve({ base, existing, legacyDraft });
			};
		}
	);
}

export async function clearStartingPoint(did: string, publishedBase: PageDocument) {
	const database = await db();
	if (!database) return;
	const store = database.transaction(STORE, 'readwrite').objectStore(STORE);
	const key = `onboarding:${did}`;
	const saved = store.get(key);
	saved.onsuccess = () => {
		if (
			publishedBase.did === did &&
			JSON.stringify(saved.result?.doc) === JSON.stringify(publishedBase)
		)
			store.delete(key);
	};
}

// Kit 0.46.2 gives each edit a UUID. Older drafts can lack one; compare their original
// JSON before unpacking (which replaces temporary URLs and restores the icon).
type StoredDraft = { revision?: string; localIcon?: Blob; siteBytes?: ArrayBuffer[] };
function revision(record?: StoredDraft): string | undefined {
	return record?.revision ?? JSON.stringify(record);
}

function ownerRecord(record: RecordDraft | undefined, key: string, did: string) {
	if (record?.v !== 1 || record.did !== did || !record.revision) return false;
	const prefix = `page.atmo.draft:${did}:`;
	return record.collection === 'page.atmo.site'
		? record.rkey === 'self' && key === `${prefix}site:self`
		: record.collection === 'page.atmo.page' && key === `${prefix}page:${record.rkey}`;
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

/** One store per signed-in editor. Its initial restoreDrafts()/list() reads the index,
 * then each listed draft. Later reads (including flush's undo/save checks) must never
 * grant permission to replace another tab's edits, even for an initially absent key. */
export function idbDrafts(
	icons?: Pick<SiteIcons, 'bytes' | 'restore'>,
	onConflict?: () => void,
	blankSite = false
): NonNullable<PageHost['drafts']> & {
	openPublished: (did: string) => Promise<void>;
	currentGeneration: () => Promise<boolean>;
	discard: (did: string, current: () => boolean) => Promise<void>;
} {
	const images = draftImages();
	const expected = new Map<string, string>();
	const conflicts = new Set<string>();
	let initial: Set<string> | undefined;
	let indexKey: string | undefined;
	// Replayed edits get fresh revisions. Never discard an entry that Kit ignored,
	// couldn't replay, or hasn't committed through this editor's store.
	const written = new Set<string>();
	let generation: string | undefined;
	let retired = false;
	// Only the validated base already present when we opened a stored site can
	// be retired alongside the last draft. Never adopt a later choice.
	let priorBase: { key: string; snapshot: string } | undefined;

	function conflict(key: string) {
		if (!conflicts.has(key)) {
			conflicts.add(key);
			onConflict?.();
		}
		return false;
	}

	function matches(key: string, stored?: StoredDraft) {
		if (conflicts.has(key)) return false;
		return expected.get(key) === revision(stored) || conflict(key);
	}

	// Maintain Kit's index in the same transaction. Its separate read/modify/write can
	// otherwise lose another tab's entry or remove a draft after a rejected delete.
	async function change(key: string, record?: StoredDraft) {
		const database = await db();
		const index = indexKey;
		if (!database || !index || retired || conflicts.has(key)) return;
		await new Promise<void>((resolve) => {
			const tx = database.transaction(STORE, 'readwrite');
			const store = tx.objectStore(STORE);
			const current = store.get(key);
			const epoch = store.get(`${index}:generation`);
			const keys = store.get(index);
			let changed = false;
			keys.onsuccess = () => {
				// Even a different page in an older tab must not revive discarded edits.
				if (epoch.result !== generation) {
					conflict(key);
					return;
				}
				if (!matches(key, current.result)) return;
				const entries = new Set<string>(keys.result);
				// Fresh accounts get a different home TID on every load. Don't mix two
				// independently started sites just because the page keys differ.
				if (blankSite && record && [...entries].some((entry) => !expected.has(entry))) {
					conflict(key);
					return;
				}
				if (record) {
					store.put(record, key);
					entries.add(key);
				} else {
					store.delete(key);
					entries.delete(key);
					const prior = priorBase;
					if (!entries.size && prior) {
						const saved = store.get(prior.key);
						saved.onsuccess = () => {
							if (JSON.stringify(saved.result) === prior.snapshot) store.delete(prior.key);
						};
					}
				}
				store.put([...entries], index);
				changed = true;
			};
			tx.onabort = () => {
				conflict(key);
				resolve();
			};
			tx.oncomplete = () => {
				if (changed) {
					const next = revision(record);
					if (next === undefined) {
						expected.delete(key);
						written.delete(key);
					} else {
						expected.set(key, next);
						written.add(key);
					}
				}
				resolve();
			};
		});
	}

	return {
		async openPublished(did) {
			const { base, existing } = await readStartingPoint(did, { published: true });
			if (base && existing)
				priorBase = { key: `onboarding:${did}`, snapshot: JSON.stringify(base) };
		},
		async currentGeneration() {
			// No IDB when the editor opened? There is no shared draft to fence.
			if (retired) return false;
			if (!indexKey) return true;
			const database = await db();
			if (!database) throw new Error('Local drafts unavailable');
			const request = database.transaction(STORE).objectStore(STORE).get(`${indexKey}:generation`);
			return new Promise<boolean>((resolve, reject) => {
				request.onsuccess = () => resolve(request.result === generation);
				request.onerror = () => reject(request.error);
			});
		},
		get: async (key) => {
			const database = await db();
			if (!database) return;
			const store = database.transaction(STORE).objectStore(STORE);
			const epoch = !initial && key.endsWith(':index') ? store.get(`${key}:generation`) : undefined;
			const request = store.get(key);
			const result = await new Promise<unknown>((resolve) => {
				request.onsuccess = () => resolve(request.result);
				request.onerror = () => {
					conflict(key);
					resolve(undefined);
				};
			});
			if (!initial && key.endsWith(':index') && !request.error) {
				indexKey = key;
				generation = epoch?.result;
				initial = new Set(Array.isArray(result) ? result : []);
			}
			if (key === indexKey) return result;
			const record = result as StoredDraft | undefined;
			if (initial?.delete(key)) {
				const version = revision(record);
				if (version !== undefined) expected.set(key, version);
			} else matches(key, record);
			if (record && icons) {
				icons.restore(
					record.siteBytes ?? (record.localIcon ? [await record.localIcon.arrayBuffer()] : [])
				);
				delete record.localIcon;
				delete record.siteBytes;
			}
			return images.unpack(record);
		},
		set: async (key, value) => {
			if (key === indexKey || conflicts.has(key)) return;
			const record = await images.pack(value);
			if (record?.collection === 'page.atmo.site' && icons) {
				const files = icons.bytes(record.value);
				if (files.length) record.siteBytes = files;
			}
			await change(key, record);
		},
		delete: (key) => change(key),
		async discard(did, current) {
			const database = await db();
			const index = `page.atmo.draft:${did}:index`;
			if (
				!database ||
				retired ||
				index !== indexKey ||
				!written.size ||
				written.size !== expected.size
			)
				throw new Error('Unverified drafts');
			// Compare the entire index and every revision in ONE transaction. A failed
			// read, changed tab or aborted delete must leave all pages and media intact.
			await new Promise<void>((resolve, reject) => {
				const tx = database.transaction(STORE, 'readwrite');
				const store = tx.objectStore(STORE);
				const epoch = store.get(`${index}:generation`);
				const onboarding = store.get(`onboarding:${did}`);
				const drafts = [...written].map((key) => ({ key, request: store.get(key) }));
				const keys = store.get(index);
				tx.onabort = () => reject(tx.error ?? new Error('Drafts changed'));
				tx.oncomplete = () => {
					retired = true;
					resolve();
				};
				keys.onsuccess = () => {
					const entries = keys.result;
					if (
						!current() ||
						conflicts.size ||
						epoch.result !== generation ||
						(onboarding.result !== undefined &&
							(priorBase?.key !== `onboarding:${did}` ||
								JSON.stringify(onboarding.result) !== priorBase.snapshot)) ||
						!Array.isArray(entries) ||
						entries.length !== drafts.length ||
						!drafts.every(({ key, request }) => {
							const record = request.result;
							return (
								entries.includes(key) &&
								ownerRecord(record, key, did) &&
								record.revision === expected.get(key)
							);
						})
					)
						return tx.abort();
					for (const { key } of drafts) store.delete(key);
					store.delete(index);
					if (onboarding.result !== undefined) store.delete(`onboarding:${did}`);
					const fence = store.put(crypto.randomUUID(), `${index}:generation`);
					fence.onsuccess = () => {
						if (!current()) tx.abort();
					};
				};
			});
		}
	};
}
