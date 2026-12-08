import StandardSiteDocumentListCard from './StandardSiteDocumentListCard.svelte';
import { getRecord, listRecords, parseUri } from '#lib/atproto/index.ts';
import { SiteStandardDocument } from '@atcute/standard-site';
import { isGenericUri } from '@atcute/lexicons/syntax';
import type { BlogItem } from './BlogEntry.svelte';
import type { CardDefinition } from '../../types';
import { is } from '@atcute/lexicons';

/** The web address in a publication record, or undefined. */
async function publicationUrl(
	site: string
): Promise<SiteStandardDocument.Main['site'] | undefined> {
	const siteParts = parseUri(site);
	if (!siteParts) return undefined;
	try {
		const publicationRecord = await getRecord({
			did: siteParts.repo as `did:${string}:${string}`,
			collection: siteParts.collection!,
			rkey: siteParts.rkey
		});
		const url = publicationRecord.value?.url;
		return isGenericUri(url) && url.startsWith('http') ? url : undefined;
	} catch {
		return undefined;
	}
}

export const StandardSiteDocumentListCardDefinition = {
	type: 'publicationList',
	contentComponent: StandardSiteDocumentListCard,
	createNew: (card) => {
		card.w = 4;
		card.mobileW = 8;
		card.mobileH = 6;
	},

	loadData: async (_, { did }) => {
		const records = await listRecords({ did, collection: 'site.standard.document' });
		const itemsByHref = new Map<string, BlogItem>();

		// Every distinct publication once, all at the same time; a missing one is asked for once too.
		const documents = records.filter((record) => is(SiteStandardDocument.mainSchema, record.value));
		const publications = new Map<string, Promise<SiteStandardDocument.Main['site'] | undefined>>();
		for (const record of documents) {
			const site = (record.value as SiteStandardDocument.Main).site;
			if (site.startsWith('at://') && !publications.has(site)) {
				publications.set(site, publicationUrl(site));
			}
		}

		for (const record of documents) {
			if (!is(SiteStandardDocument.mainSchema, record.value)) continue;

			if (record.value.site.startsWith('at://')) {
				record.value.site = (await publications.get(record.value.site))!;
				if (!record.value.site) continue;
			}

			const href = `${record.value.site}${record.value.path}`;
			const candidate: BlogItem = {
				href,
				title: record.value.title,
				description: record.value.description,
				date: record.value.publishedAt
			};
			const existing = itemsByHref.get(href);
			if (!existing || Date.parse(candidate.date) > Date.parse(existing.date)) {
				itemsByHref.set(href, candidate);
			}
		}

		return [...itemsByHref.values()].toSorted((a, b) => Date.parse(b.date) - Date.parse(a.date));
	},

	name: 'Blog Posts',

	keywords: ['articles', 'writing', 'blog', 'posts', 'frontpage'],
	groups: ['Content'],
	icon: `<svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" class="size-4"><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" /></svg>`
} as CardDefinition & { type: 'site.standard.document list' };
