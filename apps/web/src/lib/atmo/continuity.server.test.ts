/** Characterize current reads, not transition policy. No repository write methods exist here. */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetSiteAbsence } from './site-absence.server.ts';
import { route } from '@atmo-dev/kit/page';
import type { Reader } from './read.server.ts';

const pds = vi.hoisted(() => ({ getRecord: vi.fn(), listRecords: vi.fn() }));
vi.mock('#lib/atproto/methods.ts', async (original) => ({
	...(await original<typeof import('#lib/atproto/methods.ts')>()),
	...pds
}));
const { loadSite } = await import('./view.server.ts');
const { loadDocument, importBlento } = await import('../page-editor/load.server.ts');

const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const home = 'page.atmo.page/3lhomehomehom';
const site = 'page.atmo.site/self';
const uri = (key: string) => `at://${did}/${key}`;
const card = (page: string) => ({
	$type: 'app.blento.card',
	cardType: 'text',
	cardData: { text: 'Original' },
	page,
	x: 0,
	y: 0,
	w: 2,
	h: 2,
	mobileX: 0,
	mobileY: 0,
	mobileW: 4,
	mobileH: 4,
	version: 2
});
const legacy = {
	'app.blento.card/one': card('blento.self'),
	'app.blento.card/two': card('blento.archive')
};
const page = (path: string) => ({
	$type: 'page.atmo.page',
	site: uri(site),
	path,
	title: 'Published',
	sections: []
});
const native = {
	[site]: { $type: 'page.atmo.site', home: uri(home) },
	[home]: page('/'),
	'page.atmo.page/3lotherother1': page('/work/new')
};
type Records = Record<string, Record<string, unknown>>;

/** The same repository for the public PDS adapter (throws on absence) and strict editor reader. */
function repository(records: Records, down?: string): Reader {
	function entry(key: string) {
		return { uri: uri(key), cid: `cid-${key}`, value: records[key] };
	}
	const check = (collection: string) => {
		if (collection === down) throw new Error('Unavailable');
	};
	const reader: Reader = {
		async get(collection, rkey) {
			check(collection);
			const key = `${collection}/${rkey}`;
			return records[key] ? entry(key) : null;
		},
		async list(collection) {
			check(collection);
			return Object.keys(records)
				.filter((key) => key.startsWith(`${collection}/`))
				.map(entry);
		}
	};
	pds.getRecord.mockImplementation(async ({ collection, rkey }) => {
		const record = await reader.get(collection, rkey);
		if (!record) throw new Error('RecordNotFound');
		return record;
	});
	pds.listRecords.mockImplementation(({ collection }) => reader.list(collection));
	return reader;
}

async function visitor(path = '/') {
	const loaded = await loadSite(did, undefined, path, undefined);
	return route(loaded.pages, String(loaded.site.home), path)?.page;
}

describe('Blento continuity: direct repository reads', () => {
	beforeEach(() => forgetSiteAbsence(undefined, did));
	it('cached absence hides a newly visible site until invalidation', async () => {
		repository(legacy);
		expect(JSON.stringify(await visitor())).toContain('Original');
		repository({ ...legacy, ...native });
		expect(JSON.stringify(await visitor())).toContain('Original');
		await forgetSiteAbsence(undefined, did);
		expect((await visitor())?.uri).toBe(uri(home));
	});
	it.each([
		['Blento only', legacy, 'legacy'],
		['both', { ...legacy, ...native }, 'native'],
		['atmo.page only', native, 'native'],
		['no site or all website records deleted', {}, 'empty'],
		[
			'interrupted first publish or site marker removed',
			{ ...legacy, [home]: native[home] },
			'legacy'
		],
		['orphan page without Blento', { [home]: native[home] }, 'empty']
	] as const)('%s', async (_, records, source) => {
		const reader = repository(records);
		const { doc, offerBlento } = await loadDocument(did, reader);
		expect(doc.origin).toBe(source === 'native' ? 'stored' : 'blank');
		expect(Boolean(offerBlento)).toBe(source === 'legacy');
		const root = await visitor();
		if (source === 'legacy') expect(JSON.stringify(root)).toContain('Original');
		else expect(root?.uri).toBe(source === 'native' ? uri(home) : uri('page.atmo.page/empty'));
		expect(Boolean(await visitor('/archive'))).toBe(source === 'legacy');
		expect(Boolean(await visitor('/work/new'))).toBe(source === 'native');
		expect(await visitor('/missing/path')).toBeUndefined();
	});

	it('import and local edits without a commit (cancel or refusal) leave the live site alone', async () => {
		const reader = repository(legacy);
		const { doc } = await importBlento(did, reader);
		if (!doc) throw new Error('Expected imported draft');
		doc.pages[0].value.title = 'Local edit';
		expect(JSON.stringify(await visitor())).toContain('Original');
		expect((await visitor())?.value.title).not.toBe('Local edit');
	});

	it('a changed page under an existing site is visible even if the site update failed', async () => {
		const reader = repository({
			...legacy,
			...native,
			[home]: { ...native[home], title: 'Partial' }
		});
		expect((await visitor())?.value.title).toBe('Partial');
		expect((await loadDocument(did, reader)).doc.pages[0].value.title).toBe('Partial');
	});

	// These are hazards, not guarantees to preserve when a transition is implemented.
	it('unavailable site lookup currently exposes legacy while editor load fails', async () => {
		const reader = repository({ ...legacy, ...native }, 'page.atmo.site');
		await expect(loadDocument(did, reader)).rejects.toThrow('Unavailable');
		expect(JSON.stringify(await visitor())).toContain('Original');
	});
	it('unavailable legacy cards currently look like no site to visitors only', async () => {
		const reader = repository(legacy, 'app.blento.card');
		await expect(loadDocument(did, reader)).rejects.toThrow('Unavailable');
		expect((await visitor())?.uri).toBe(uri('page.atmo.page/empty'));
	});
	it('a site marker with no home masks Blento and the editor synthesizes a home', async () => {
		const reader = repository({ ...legacy, [site]: native[site] });
		expect(await visitor()).toEqual({ uri: uri(home), value: {} });
		expect((await loadDocument(did, reader)).doc.pages[0].cid).toBeNull();
	});
	it('unavailable page reads give an empty direct home and no deep match', async () => {
		const reader = repository(native, 'page.atmo.page');
		await expect(loadDocument(did, reader)).rejects.toThrow('Unavailable');
		expect((await visitor())?.value).toEqual({});
		expect(await visitor('/work/new')).toBeUndefined();
	});
});
