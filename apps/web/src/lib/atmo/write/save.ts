/**
 * The save of a `page.atmo` site (docs/phase-2.md, "Write step"), in this order:
 *
 * 1. the tasks in `todo` (tasks.ts);
 * 2. validation of every record that will be written (check.ts);
 * 3. the pages, each with `swapRecord`;
 * 4. `page.atmo.site/self`, last. Its presence is what makes a site migrated, so a save that
 *    stops anywhere before it leaves the site rendering from its legacy records, and a repeat
 *    writes the same page keys again.
 *
 * Legacy `app.blento.*` records are never read, changed or deleted here.
 */
import type { EditorDoc, PageDoc, StoredRecord } from '../editor/tree.ts';
import { PAGE, SITE } from '../editor/tree.ts';
import { pageIssues, siteIssues } from './check.ts';
import { runTasks, WriteError, type Skipped, type WriteIO } from './tasks.ts';

type Data = Record<string, unknown>;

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
	now(): string;
}

export interface SaveResult {
	/** URIs written, in order: pages, then the site. */
	written: string[];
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
}

const changed = (record: StoredRecord) => !record.cid || stored.get(record) !== body(record.value);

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
			pageIssues(page.value, doc.did).map((issue) => `page ${page.rkey}: ${issue.message}`)
		),
		...siteIssues(doc.site.value, doc.did).map((issue) => `site: ${issue.message}`)
	];
	const home = String(doc.site.value.home);
	if (!doc.pages.some((page) => `at://${doc.did}/${PAGE}/${page.rkey}` === home)) {
		problems.push('site: the home page is not one of the site’s pages');
	}
	if (problems.length) {
		throw new WriteError('invalid', 'This page cannot be saved as it is.', problems);
	}

	const written: string[] = [];
	const put = async (collection: string, rkey: string, record: StoredRecord) => {
		// A record this editor has not seen stored may still exist: a page from a save that stopped
		// before the site record. That one is overwritten, guarded by its CID. The site record is
		// never looked up: if it appeared meanwhile, the site was saved elsewhere.
		const swapRecord =
			record.cid ?? (collection === PAGE ? await io.recordCid(collection, rkey) : null);
		record.value.updatedAt = io.now();
		const result = await io.putRecord({ collection, rkey, record: record.value, swapRecord });
		record.cid = result.cid;
		stored.set(record, body(record.value));
		written.push(result.uri);
	};

	onstep?.('write');
	for (const page of pages) await put(PAGE, (page as PageDoc).rkey, page);
	if (writeSite) await put(SITE, 'self', doc.site);
	doc.migrated = true;
	return { written, skipped };
}
