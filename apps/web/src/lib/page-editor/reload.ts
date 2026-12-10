/**
 * Reload after a conflict: the site's records as the repository has them now, read through the
 * host (the owner's PDS). Another device stored the site meanwhile, so it is read as stored; if
 * it is still not stored, the document as it was opened comes back.
 */
import type { PageHost } from '@atmo-dev/kit/page';
import type { PageDocument } from '@atmo-dev/kit/page-editor/core';

const SITE = 'page.atmo.site';
const PAGE = 'page.atmo.page';
const rkeyOf = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1);

export async function loadStored(host: PageHost, opened: PageDocument): Promise<PageDocument> {
	const did = opened.did;
	const site = await host.repo.getRecord(did, SITE, 'self');
	if (!site) return structuredClone(opened);
	const value = site.value as PageDocument['site']['value'];
	const siteUri = `at://${did}/${SITE}/self`;
	const home = rkeyOf(String(value.home ?? ''));
	const pages = (await host.repo.listRecords(did, PAGE))
		.filter((record) => (record.value as { site?: string }).site === siteUri)
		.map((record) => ({
			rkey: rkeyOf(record.uri),
			cid: record.cid,
			value: record.value as PageDocument['pages'][number]['value']
		}))
		.sort((a, b) => Number(b.rkey === home) - Number(a.rkey === home));
	return { did, origin: 'stored', site: { cid: site.cid, value }, pages, tasks: [], deleted: [] };
}
