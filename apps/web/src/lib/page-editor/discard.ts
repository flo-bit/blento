import { isValidRecordKey, recordIssues } from '@atmo-dev/kit/page';
import type { PageDocument } from '@atmo-dev/kit/page-editor/core';
import type { idbDrafts } from './drafts.ts';
import type { EditorState } from './editor.svelte.ts';

// A blank, migrated, incomplete or foreign response is never a replacement for a draft.
function published(doc: PageDocument, did: string) {
	return (
		doc.did === did &&
		doc.origin === 'stored' &&
		!!doc.site.cid &&
		!recordIssues('page.atmo.site', doc.site.value, did).length &&
		!doc.tasks.length &&
		!doc.deleted.length &&
		doc.pages.length > 0 &&
		doc.site.value.home === `at://${did}/page.atmo.page/${doc.pages[0].rkey}` &&
		new Set(doc.pages.map((page) => page.rkey)).size === doc.pages.length &&
		doc.pages.every(
			(page) =>
				!!page.cid &&
				isValidRecordKey('page.atmo.page', page.rkey) &&
				!recordIssues('page.atmo.page', page.value, did).length
		)
	);
}

const changed = 'The draft changed. Check your edits before trying again.';
const account = 'Your sign-in changed. Check the account in another tab.';
const storage =
	'Couldn’t verify your local draft. Check browser storage and other tabs. Nothing was discarded.';

/** Confirm exactly the document reviewed, not whatever is current after a slow read. */
export async function discardChanges(
	ed: EditorState,
	reviewed: PageDocument,
	drafts: Pick<ReturnType<typeof idbDrafts>, 'discard'>,
	ownerReady: () => boolean
): Promise<PageDocument | string> {
	const { did } = reviewed;
	const current = () =>
		ownerReady() &&
		ed.doc === reviewed &&
		ed.hasDiscardableChanges &&
		ed.publish === 'idle' &&
		!ed.snap.saving &&
		!ed.imageChanges.pending &&
		!ed.mapSnapshots.pending;
	if (ed.mapSnapshots.pending) return 'Finish editing the map, then try again.';
	if (ed.imageChanges.pending) return 'Wait for the picture to finish processing, then try again.';
	if (ed.discarding || !current()) return changed;
	ed.discarding = true;
	try {
		// The signed-in reader verifies the account before fetching the records. Check
		// again after that round trip and Kit's entire queued autosave, just before IDB.
		const options = {
			cache: 'no-store',
			redirect: 'error',
			signal: AbortSignal.timeout(20000)
		} as const;
		const response = await fetch('/api/editor/published', {
			...options,
			headers: { 'x-expected-did': did }
		});
		if (response.status === 409) return account;
		if (!response.ok) throw new Error('Unavailable');
		const fresh: PageDocument = await response.json();
		if (!published(fresh, did)) throw new Error('Invalid publication');
		if (!current()) return changed;
		try {
			await ed.core.drafts.flush();
		} catch {
			return storage;
		}
		const session = await fetch('/api/session', options);
		if (!session.ok || (await session.json()).did !== did) return account;
		if (!current()) return changed;
		try {
			await drafts.discard(did, current);
		} catch {
			return storage;
		}
		return fresh;
	} catch {
		return 'Couldn’t load the published website. Your edits are still here. Try again later.';
	} finally {
		ed.discarding = false;
	}
}
