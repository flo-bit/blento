/**
 * Loads a site for the v3 editor as the kit's `PageDocument`: the stored `page.atmo` records with
 * their CIDs or a blank document. Only an explicit import converts Blento records. Read from the
 * owner's PDS through a strict reader: a failed read stops the load, it never looks like "no site".
 *
 * Plus the profile and the card data of every page, as the published site draws them, so the
 * editor shows the site as it will look.
 */
import type { Did } from '@atcute/lexicons';
import * as TID from '@atcute/tid';
import { isPlaceholderTile, migrateForDraft } from '@blento/legacy-migrate';
import { recordIssues } from '@atmo-dev/kit/page';
import { blankDocument, type PageDocument } from '@atmo-dev/kit/page-editor/core';
import { getClient, getPDS } from '#lib/atproto/methods.ts';
import type { CacheService } from '#lib/helpers/cache.ts';
import type { WebsiteData } from '#lib/types.ts';
import { isPlaced, type AnyNode } from '#lib/page/bridge/item.ts';
import { strictReader, type Reader } from '#lib/atmo/read.server.ts';
import { legacyRecords, loadView } from '#lib/atmo/view.server.ts';
import { repairGrid } from '#lib/atmo/repair.ts';
import type { AtmoView } from '#lib/page/types.ts';

type Data = Record<string, unknown>;
const SITE = 'page.atmo.site';
const PAGE = 'page.atmo.page';
const rkeyOf = (uri: string) => uri.slice(uri.lastIndexOf('/') + 1);

const sectionsOf = (value: Data): AnyNode[] =>
	Array.isArray(value.sections) ? (value.sections as AnyNode[]) : [];

export async function storedDocument(
	did: Did,
	read: Reader,
	requireHome = false
): Promise<PageDocument | null> {
	const site = await read.get(SITE, 'self');
	if (!site) return null;
	if (typeof site.value?.home !== 'string') throw new Error('page.atmo.site/self has no home');
	const siteUri = `at://${did}/${SITE}/self`;
	const homeKey = rkeyOf(String(site.value.home));
	const pages = (await read.list(PAGE))
		.filter((record) => record.value.site === siteUri)
		.map((record) => ({
			rkey: rkeyOf(record.uri),
			cid: record.cid ?? null,
			value: record.value as PageDocument['pages'][number]['value']
		}))
		.sort((a, b) => Number(b.rkey === homeKey) - Number(a.rkey === homeKey));
	// Discard must never substitute an empty recovery page for a missing publication.
	if (
		requireHome &&
		(pages[0]?.rkey !== homeKey || site.value.home !== `at://${did}/${PAGE}/${homeKey}`)
	)
		throw new Error('Missing published home');
	if (pages[0]?.rkey !== homeKey) {
		const home = await read.get(PAGE, homeKey);
		pages.unshift({
			rkey: homeKey,
			cid: home?.cid ?? null,
			value: (home?.value ?? {
				$type: PAGE,
				site: siteUri,
				path: '/',
				preset: 'bento',
				sections: []
			}) as PageDocument['pages'][number]['value']
		});
	}
	return {
		did,
		origin: 'stored',
		site: { cid: site.cid ?? null, value: site.value as PageDocument['site']['value'] },
		pages,
		tasks: [],
		deleted: []
	};
}

/**
 * Convert once for a local draft. Never turn unsupported or missing content into a blank page.
 */
export async function importBlento(did: Did, read: Reader) {
	if (await read.get(SITE, 'self')) throw new Error('Already published');
	const records = await legacyRecords(did, undefined, read);
	const result = migrateForDraft(records);
	if (!result || !result.pages.some((page) => page.value.sections?.some((s) => s.children?.length)))
		return {
			problem: 'No cards could be copied. Check your Blento and try again, or start fresh.'
		} as const;
	const doc: PageDocument = {
		did,
		origin: 'legacy',
		site: { cid: null, value: result.site.value as unknown as PageDocument['site']['value'] },
		pages: result.pages.map((page) => ({
			rkey: rkeyOf(page.uri),
			key: page.legacyPage,
			cid: null,
			value: page.value as unknown as PageDocument['pages'][number]['value']
		})),
		tasks: result.todo as PageDocument['tasks'],
		deleted: []
	};
	// What the renderer shows for a converted site, and what gets stored.
	for (const page of doc.pages) {
		for (const section of sectionsOf(page.value as unknown as Data)) {
			const children = Array.isArray(section.children) ? section.children : [];
			if (
				(section.layout as Data | undefined)?.$type === 'page.atmo.layout#grid' &&
				children.length &&
				children.every(isPlaced)
			) {
				repairGrid(children);
			}
		}
	}
	// Only the mapper can decide to omit a card. Never salvage an unsafe or
	// otherwise invalid result by dropping whatever happens to fail validation.
	if (
		result.unmapped.length ||
		recordIssues(SITE, doc.site.value, did).length ||
		doc.pages.some(
			(page) => recordIssues(PAGE, page.value, did, { forbiddenRecords: isPlaceholderTile }).length
		)
	)
		return {
			problem: 'Couldn’t safely copy this Blento. Check it and try again, or start fresh.'
		} as const;
	const { omitted, partial } = result;
	const review =
		omitted || partial ? { omitted, partial } : result.notes.length > 0 || doc.tasks.length > 0;
	return { doc, review } as const;
}

function hasCards(cards: { value: Data }[], nodes: { value: Data }[]) {
	return cards.length > 0 || nodes.some((node) => node.value.kind !== 'container');
}

export type Loaded = { kind: 'document'; doc: PageDocument; offerBlento?: boolean };

export async function loadDocument(did: Did, read?: Reader): Promise<Loaded> {
	read ??= strictReader(await getClient({ did }), did);
	const stored = await storedDocument(did, read);
	if (stored) return { kind: 'document', doc: stored };
	const [cards, nodes] = await Promise.all([
		read.list('app.blento.card'),
		read.list('app.blento.node')
	]);
	return {
		kind: 'document',
		doc: blankDocument(did, TID.now()),
		offerBlento: hasCards(cards, nodes)
	};
}

/** How the published site draws one page: its sections, profile data and card data. */
export interface PageView {
	atmo: AtmoView;
	data: WebsiteData;
}

const PAGE_VIEWS = 12;

/** The pages as the site draws them, by record key (the home page and up to 12 more). */
export async function loadPageViews(
	doc: PageDocument,
	options: { base: string; cache?: CacheService; platform?: App.Platform }
): Promise<{ views: Record<string, PageView>; pds?: string }> {
	const pages = doc.pages.map((page) => ({
		uri: `at://${doc.did}/${PAGE}/${page.rkey}`,
		value: page.value as unknown as Data
	}));
	const loaded = (home: string) => ({
		site: { ...(doc.site.value as unknown as Data), home },
		pages,
		migrated: doc.site.cid !== null,
		todo: doc.tasks as never,
		known: []
	});
	const drawn = doc.pages
		.filter((page) => typeof page.value.path === 'string' && !page.value.path.includes(':'))
		.slice(0, PAGE_VIEWS + 1);
	const [pds, ...results] = await Promise.all([
		getPDS(doc.did as Did).catch(() => undefined),
		...drawn.map((page) =>
			loadView({
				did: doc.did as Did,
				base: options.base,
				cache: options.cache,
				platform: options.platform,
				path: '/',
				loaded: loaded(`at://${doc.did}/${PAGE}/${page.rkey}`)
			}).catch((cause) => {
				console.warn('v3 loadPageViews:', page.rkey, cause);
				return undefined;
			})
		)
	]);
	const views: Record<string, PageView> = {};
	drawn.forEach((page, index) => {
		const result = results[index];
		if (result) views[page.rkey] = { atmo: result.view, data: result.data };
	});
	return { views, pds: pds?.replace(/\/$/, '') };
}
