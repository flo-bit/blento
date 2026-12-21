import {
	blankDocument,
	isBlank,
	locate,
	toDraft,
	type PageDocument
} from '@atmo-dev/kit/page-editor/core';
import * as TID from '@atcute/tid';
import { validateProjects } from './projects.ts';
import { recoverDrawings } from './drawing-recovery.ts';
import type { WebsiteData } from '#lib/types.ts';

// A sandbox document is never a repo, and has no access to the signed-in draft store.
const guest = 'did:example:atmo-guest';
export const guestData: WebsiteData = {
	did: guest,
	handle: 'Your name',
	page: '/',
	publication: {},
	profile: { did: guest, handle: 'guest.invalid' },
	additionalData: {},
	updatedAt: 0
};
export const newGuest = () => blankDocument(guest, TID.now());
export type Trial = { doc: PageDocument; siteFiles?: ArrayBuffer[]; revision?: string };

function hasProjects(doc: PageDocument) {
	return (
		Object.hasOwn(doc.site.value.theme ?? {}, 'localProjects') ||
		doc.pages.some((p) => p.value.sections?.some((s) => s.preset === 'projects'))
	);
}

/** Only offer an explicit import into a pristine account. Never carry deletions or stored records. */
export function importTrial(source: PageDocument, target: PageDocument) {
	if (
		hasProjects(source) ||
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
	const draft = toDraft(recoverDrawings(source));
	// Owner queries are symbolic, but their portable fallback links contain the draft DID.
	const ownerLinks = new Map(
		['https://bsky.app/profile/', 'https://popfeed.social/profile/', 'https://pdsls.dev/at://'].map(
			(prefix) => [prefix + guest, prefix + target.did] as const
		)
	);
	const rewrite = (value: unknown, fallback = false): unknown => {
		if (typeof value === 'string') {
			if (value === guest) return target.did;
			if (value.startsWith(`at://${guest}/`))
				return value
					.replace(`at://${guest}/page.atmo.page/${first}`, `at://${guest}/page.atmo.page/${home}`)
					.replace(`at://${guest}/`, `at://${target.did}/`);
		}
		if (Array.isArray(value)) return value.map((entry) => rewrite(entry));
		if (value && typeof value === 'object')
			return Object.fromEntries(
				Object.entries(value).map(([k, v]) => [
					k,
					fallback && k === 'uri' && typeof v === 'string'
						? (ownerLinks.get(v) ?? rewrite(v))
						: rewrite(v, k === 'fallback')
				])
			);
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
// Older drafts kept only the portrait.
type Saved = Trial & { images: Map<string, Blob>; icon?: Blob };
// Existing unversioned drafts must not compare equal to an empty store.
const revisionOf = (trial?: Trial) => trial && (trial.revision ?? 'legacy');
function store<T>(
	mode: IDBTransactionMode,
	action: (s: IDBObjectStore, saved?: Saved) => T,
	key = 'draft',
	presenceOnly = false
): Promise<T> {
	return new Promise((resolve, reject) => {
		const open = indexedDB.open('atmo-page-trial', 1);
		open.onupgradeneeded = () => open.result.createObjectStore('local');
		open.onerror = () => reject(open.error);
		open.onsuccess = () => {
			const db = open.result;
			try {
				const tx = db.transaction('local', mode);
				tx.onabort = () => reject(tx.error);
				const local = tx.objectStore('local');
				const request = presenceOnly ? local.getKey(key) : local.get(key);
				request.onsuccess = () => {
					// Check and mutate in the same transaction, before another tab can write.
					const result = action(local, request.result);
					tx.oncomplete = () => resolve(result);
				};
			} catch (error) {
				reject(error);
			} finally {
				db.close();
			}
		};
	});
}
function changeTrial(
	expected: string | undefined,
	next?: Saved | null,
	current?: () => boolean,
	key = 'draft'
) {
	return store(
		next === undefined ? 'readonly' : 'readwrite',
		(local, saved) => {
			if (revisionOf(saved) !== expected || (current && !current())) return false;
			if (next === null) local.delete(key);
			else if (next) local.put(next, key);
			return true;
		},
		key
	);
}
// Never unpack guest media or attach it to an owner before consent.
export function hasTrial() {
	return store('readonly', (_, saved) => !!saved, 'draft', true);
}
export function trialRevision() {
	return store('readonly', (_, saved) => revisionOf(saved));
}

// Use the same writer and revision checks, but never offer an experimental draft to an owner
// or overwrite a normal guest draft when starting the local sandbox.
export async function openProjectTrial() {
	const key = 'local-projects';
	const saved = await readTrial(key);
	if (saved) {
		if (saved.doc.did !== guest || saved.doc.origin !== 'blank')
			throw new Error('Not a guest draft');
		validateProjects(saved.doc);
	}
	return {
		...(saved ?? { doc: newGuest() }),
		writer: trialWriter(saved, (revision, next, current) =>
			changeTrial(revision, next, current, key)
		)
	};
}

export async function readTrial(key = 'draft', expected?: string): Promise<Trial | undefined> {
	const saved = await store(
		'readonly',
		(_, value) => (expected === undefined || revisionOf(value) === expected ? value : undefined),
		key
	);
	if (!saved) return;
	// A separate prototype may own the projects shown by this draft. Do not edit or transfer
	// a page without its collection, even when the experiment is disabled.
	if (key === 'draft' && hasProjects(saved.doc)) throw new Error('Unsupported Projects draft');
	// Firefox backs a stored Blob by the record's file, which the next autosave replaces. Read the
	// bytes now, so the photos and the following saves never depend on the overwritten record.
	const copies = new Map<Blob, Blob>();
	for (const task of saved.doc.tasks)
		if (task.kind === 'uploadImage' && task.url.startsWith('blob:')) {
			const stored = saved.images.get(task.url);
			if (!stored) throw new Error('Image missing');
			let blob = copies.get(stored);
			if (!blob) {
				blob = new Blob([await stored.arrayBuffer()], { type: stored.type });
				copies.set(stored, blob);
			}
			const previous = task.url;
			task.url = URL.createObjectURL(blob);
			// A local image is a temporary self-link until the upload runs. Renew both references.
			const content = locate(saved.doc, task.page, task.node)?.node.content as
				{ uri?: string } | undefined;
			if (content?.uri === previous) content.uri = task.url;
		}
	return {
		doc: saved.doc,
		siteFiles: saved.siteFiles ?? (saved.icon ? [await saved.icon.arrayBuffer()] : []),
		revision: saved.revision
	};
}

/** One per Try session, even when Undo returns to the starter and unmounts the toolbar. */
export function trialWriter(initial?: Trial, change = changeTrial) {
	let revision = revisionOf(initial);
	let saved = initial?.doc;
	let version = 0;
	let tail = Promise.resolve();
	function queue<T>(run: () => Promise<T>) {
		const result = tail.then(run);
		tail = result.then(
			() => {},
			() => {}
		);
		return result;
	}
	return {
		get revision() {
			return revision;
		},
		check: () => queue(() => change(revision)),
		discard: () => queue(() => change(revision, null)),
		// A starter already has its photos packed. Check consent again inside the transaction:
		// Back or a late local edit can arrive while waiting for storage. Only the new editor
		// may write against the new revision, never an old autosave still in flight.
		replace: (copy: Saved, current: () => boolean) =>
			queue(() => change(revision, { ...copy, revision: crypto.randomUUID() }, current)),
		write(doc: PageDocument, siteFiles?: ArrayBuffer[]) {
			const current = ++version;
			return queue(async () => {
				if (current !== version) return;
				// Opening a saved draft in a second tab isn't itself an edit.
				if (doc === saved) return true;
				const images = new Map<string, Blob>();
				for (const task of doc.tasks) {
					if (task.kind !== 'uploadImage' || !task.url.startsWith('blob:')) continue;
					const response = await fetch(task.url);
					if (!response.ok) throw new Error('Could not keep this image');
					images.set(task.url, await response.blob());
					if (current !== version) return;
				}
				const next = crypto.randomUUID();
				if (!(await change(revision, { doc, images, siteFiles, revision: next }))) return false;
				revision = next;
				saved = doc;
				return true;
			});
		}
	};
}
export type TrialWriter = ReturnType<typeof trialWriter>;
