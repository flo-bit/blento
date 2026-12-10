/**
 * The save of a `page.atmo` site (docs/phase-2.md, "Write step"), in this order:
 *
 * 1. the tasks in `todo` (tasks.ts);
 * 2. validation of every record that will be written (`@atmo-dev/kit/page`'s checks, refusing
 *    placeholder tiles);
 * 3. the pages, each with `swapRecord`: the CID the editor loaded or last wrote, or "no record";
 * 4. `page.atmo.site/self`, last. Its presence is what makes a site migrated, so a save that
 *    stops anywhere before it leaves the site rendering from its legacy records, and a repeat
 *    writes the same page keys again.
 *
 * Legacy `app.blento.*` records are never read, changed or deleted here.
 */
import type { EditorDoc, PageDoc, StoredRecord } from '../editor/tree.ts';
import { PAGE, SITE } from '../editor/tree.ts';
import { markPaths, navigationProblems, pageProblems } from '../editor/pages.ts';
import { pageIssues, siteIssues } from '@atmo-dev/kit/page';
import { isPlaceholderTile } from '@blento/legacy-migrate';
import { runTasks, WriteError, type Skipped, type WriteIO } from './tasks.ts';

type Data = Record<string, unknown>;

export const CHANGED_ELSEWHERE =
	'This page was changed somewhere else. Reload it, then make your changes again.';

export interface RepoIO {
	/** The CID of a record of the signed-in account, or null when there is none. */
	recordCid(collection: string, rkey: string): Promise<string | null>;
	/**
	 * `com.atproto.repo.putRecord`. `swapRecord`: the CID the record must have now; null: there
	 * must be no record. Throws a `WriteError('conflict')` when the repository says otherwise.
	 */
	putRecord(input: {
		collection: string;
		rkey: string;
		record: Data;
		swapRecord: string | null;
	}): Promise<{ uri: string; cid: string }>;
	/**
	 * `com.atproto.repo.deleteRecord` of a `page.atmo.page`, swapped on `swapRecord`. A record that
	 * is already gone is not an error.
	 */
	deleteRecord(input: { collection: string; rkey: string; swapRecord: string }): Promise<void>;
	now(): string;
}

export interface SaveResult {
	/** URIs written, in order: pages, then the site. */
	written: string[];
	/** Page records deleted, after the site record. */
	deleted: string[];
	skipped: Skipped[];
}

/** What a record looked like when it was last read from or written to the repository. */
const stored = new WeakMap<StoredRecord, string>();
const body = (value: Data) => {
	const { updatedAt: _updatedAt, ...rest } = value;
	return JSON.stringify(rest);
};

/** Remembers the stored form of every record that has a CID, so only changed ones are written. */
export function markStored(doc: EditorDoc): void {
	for (const record of [doc.site, ...doc.pages]) {
		if (record.cid) stored.set(record, body(record.value));
	}
	// Paths as stored are kept, even ones a new page could not use (`/blog`, `/event/create`).
	markPaths(doc);
}

const changed = (record: StoredRecord) => !record.cid || stored.get(record) !== body(record.value);

/**
 * Whether a stored site holds edits the repository does not have: a record that differs from
 * what was last read or sent, or a page deleted here and not yet in the repository. Catches what
 * was edited while a save was writing.
 */
export function hasUnsent(doc: EditorDoc): boolean {
	if (!doc.migrated) return false;
	return [doc.site, ...doc.pages].some(changed) || !!doc.deleted?.length;
}

export async function saveSite(
	doc: EditorDoc,
	io: WriteIO & RepoIO,
	onstep?: (step: string) => void
): Promise<SaveResult> {
	const skipped = await runTasks(doc, io, onstep);
	if (doc.todo.length) {
		throw new WriteError('task', 'Some content could not be prepared for saving.');
	}

	onstep?.('validate');
	const pages = doc.pages.filter(changed);
	const writeSite = changed(doc.site);
	const problems = [
		...pages.flatMap((page) =>
			pageIssues(page.value, doc.did, { forbiddenRecords: isPlaceholderTile }).map(
				(issue) => `page ${page.rkey}: ${issue.message}`
			)
		),
		...siteIssues(doc.site.value, doc.did).map((issue) => `site: ${issue.message}`)
	];
	const home = String(doc.site.value.home);
	if (!doc.pages.some((page) => `at://${doc.did}/${PAGE}/${page.rkey}` === home)) {
		problems.push('site: the home page is not one of the site’s pages');
	}
	problems.push(...pageProblems(doc), ...navigationProblems(doc));
	if (problems.length) {
		throw new WriteError('invalid', 'This page cannot be saved as it is.', problems);
	}

	const written: string[] = [];
	const put = async (collection: string, rkey: string, record: StoredRecord) => {
		// A record without a CID must not exist yet. The one exception is a page of a site that is
		// not migrated (checked below): a save that stopped before the site record left it, nothing
		// shows it, and it is overwritten, guarded by the CID it has now. On a migrated site a page
		// this editor holds no CID for was written by someone else, and is never swapped on.
		const leftover = collection === PAGE && !doc.migrated;
		const swapRecord = record.cid ?? (leftover ? await io.recordCid(collection, rkey) : null);
		record.value.updatedAt = io.now();
		// What is sent, not what the record holds once the write returns: an edit made meanwhile
		// is still a change, written by the next save.
		const sent = structuredClone(record.value);
		const result = await io.putRecord({ collection, rkey, record: sent, swapRecord });
		record.cid = result.cid;
		stored.set(record, body(sent));
		written.push(result.uri);
	};

	// This editor loaded a site without a site record. If there is one now, another save migrated
	// the site meanwhile, and its pages are the live ones: stop before touching any of them.
	if (!doc.migrated && (await io.recordCid(SITE, 'self')) !== null) {
		throw new WriteError('conflict', CHANGED_ELSEWHERE);
	}

	onstep?.('write');
	for (const page of pages) await put(PAGE, (page as PageDoc).rkey, page);
	if (writeSite) await put(SITE, 'self', doc.site);
	const wasMigrated = doc.migrated;
	doc.migrated = true;

	// Deleted pages go last: the site record and every page that pointed at them are written
	// already, so nothing refers to a missing page at any moment. A page this editor holds no CID
	// for was never stored, except the leftover of an interrupted first save, looked up by key.
	const deleted: string[] = [];
	for (const entry of [...(doc.deleted ?? [])]) {
		if (doc.pages.some((page) => page.rkey === entry.rkey)) continue;
		const swapRecord = entry.cid ?? (wasMigrated ? null : await io.recordCid(PAGE, entry.rkey));
		if (swapRecord) {
			onstep?.('delete');
			await io.deleteRecord({ collection: PAGE, rkey: entry.rkey, swapRecord });
			deleted.push(`at://${doc.did}/${PAGE}/${entry.rkey}`);
		}
		doc.deleted = (doc.deleted ?? []).filter((other) => other !== entry);
	}
	// What is stored now is never refused for its path later (`pageProblems`).
	markPaths(doc);
	return { written, deleted, skipped };
}
