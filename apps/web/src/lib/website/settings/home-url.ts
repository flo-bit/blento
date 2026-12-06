import { getClient, putRecord } from '#lib/atproto/methods.ts';
import type { Did } from '@atcute/lexicons';

/**
 * The stored home page record, not the editor state, so unsaved edits (and un-uploaded icons)
 * are not written along with the url. Home pages not re-saved since the move to app.blento.page
 * still only have the legacy record.
 */
async function getHomePageRecord(did: Did): Promise<Record<string, unknown>> {
	const client = await getClient({ did });
	for (const collection of ['app.blento.page', 'site.standard.publication'] as const) {
		const res = await client.get('com.atproto.repo.getRecord', {
			params: { repo: did, collection, rkey: 'blento.self' }
		});
		if (res.ok) return { ...(res.data.value as Record<string, unknown>) };
		// Only a missing record means "try the next one": on any other failure, writing
		// { url } on top of an empty record would wipe the home page's metadata.
		if (res.data.error !== 'RecordNotFound') {
			throw new Error(res.data.message ?? 'Failed to load your home page record.');
		}
	}
	return {};
}

/** Writes the page's public address (publication url) into the person's own repo. */
export async function setHomeUrl(did: Did, url: string): Promise<void> {
	const record = await getHomePageRecord(did);
	await putRecord({
		collection: 'app.blento.page',
		rkey: 'blento.self',
		record: { ...record, url }
	});
}
