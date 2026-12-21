/**
 * The editor's load against a scripted PDS: what it loads is written back, so a PDS that could
 * not answer has to fail the load. It must never look like a site without records.
 */
import { describe, expect, it, vi } from 'vitest';
import type { Client } from '@atcute/client';
import { FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { TILES, isPlaceholderTile } from '@blento/legacy-migrate';
import { recordIssues } from '@atmo-dev/kit/page';
import { openEditor } from './document.ts';

vi.mock('$app/env/public', () => ({ PUBLIC_HANDLE_RESOLVER_URL: '' }));
vi.mock('#lib/atproto/settings.ts', () => ({
	BSKY_API_URL: 'https://public.api.bsky.app',
	PLC_URL: 'https://plc.directory',
	CDN_URL: 'https://cdn.bsky.app'
}));

const { importBlento, loadDocument } = await import('./load.server.ts');
const { ReadError, strictReader } = await import('../atmo/read.server.ts');
const PAGE = 'page.atmo.page';
const SITE = 'page.atmo.site';

async function loadDoc(...args: Parameters<typeof loadDocument>) {
	const loaded = await loadDocument(...args);
	if (loaded.kind !== 'document') throw new Error('Expected editor document');
	return loaded.doc;
}

const did = 'did:plc:alice';
const siteUri = `at://${did}/${SITE}/self`;
const home = '3lhomehomehom';
type Data = Record<string, unknown>;
type Response = { ok: boolean; status: number; data: Data };

const notFound: Response = {
	ok: false,
	status: 400,
	data: { error: 'RecordNotFound', message: 'Could not locate record' }
};
const down: Response = { ok: false, status: 502, data: { error: 'UpstreamFailure' } };

/** A PDS holding `records` (`collection/rkey` → value). `fail` answers instead when it returns. */
function scriptedClient(
	records: Record<string, Data>,
	fail?: (nsid: string, params: Data) => Response | void
) {
	const entry = (key: string) => ({
		uri: `at://${did}/${key}`,
		cid: `cid-${key}`,
		value: records[key]
	});
	const client = {
		async get(nsid: string, { params }: { params: Data }): Promise<Response> {
			const failed = fail?.(nsid, params);
			if (failed) return failed;
			if (nsid === 'com.atproto.repo.getRecord') {
				const key = `${params.collection}/${params.rkey}`;
				return records[key] ? { ok: true, status: 200, data: entry(key) } : notFound;
			}
			// Two per call, to walk the cursor.
			const keys = Object.keys(records).filter((key) => key.startsWith(`${params.collection}/`));
			const start = Number(params.cursor ?? 0);
			return {
				ok: true,
				status: 200,
				data: {
					records: keys.slice(start, start + 2).map(entry),
					cursor: start + 2 < keys.length ? String(start + 2) : undefined
				}
			};
		}
	};
	return client as unknown as Client;
}
function pds(...args: Parameters<typeof scriptedClient>) {
	return strictReader(scriptedClient(...args), did);
}

const card = (text: string) => ({
	$type: 'app.blento.card',
	cardType: 'text',
	cardData: { text },
	...{ x: 0, y: 0, w: 2, h: 2, mobileX: 0, mobileY: 0, mobileW: 4, mobileH: 4 },
	version: 2,
	page: 'blento.self'
});
const legacy = (cardType: string, cardData: Data = {}, page = 'blento.self') => ({
	...card(''),
	cardType,
	cardData,
	page
});
const page = (text: string, site = siteUri) => ({
	$type: PAGE,
	site,
	path: '/',
	preset: 'bento',
	sections: [{ id: 's', content: { $type: 'page.atmo.content#text', text } }]
});
const storedSite = {
	[`${SITE}/self`]: { $type: SITE, home: `at://${did}/${PAGE}/${home}` },
	[`${PAGE}/${home}`]: page('stored home'),
	[`${PAGE}/3lotherother1`]: page('second'),
	[`${PAGE}/3lotherother2`]: page('of another site', `at://${did}/${SITE}/other`),
	'app.blento.card/3text': card('legacy text')
};

it('native cards do not register competing renderers or adapted loaders', async () => {
	const { CardDefinitionsByType } = await import('../cards/index.ts');
	const { VIEWS } = await import('../page/cards/views.ts');
	const { hasAdapter } = await import('../atmo/cards.server.ts');
	for (const type of Object.keys(VIEWS)) {
		const definition = CardDefinitionsByType[type];
		expect(definition?.contentComponent, type).toBeUndefined();
		if (hasAdapter(type)) {
			expect(definition?.loadData, type).toBeUndefined();
			expect(definition?.loadDataServer, type).toBeUndefined();
		}
	}
});

it('reads only the signed-in publication for discard, without synthesizing a home or importing Blento', async () => {
	const { GET } = await import('../../routes/api/editor/published/+server.ts');
	const read = (client: Client, expected = did) =>
		GET({
			locals: { client, did, session: null },
			request: new Request('https://example.test/api/editor/published', {
				headers: { 'x-expected-did': expected }
			})
		} as unknown as Parameters<typeof GET>[0]);
	const client = scriptedClient(storedSite);
	const response = await read(client);
	expect(response.headers.get('cache-control')).toContain('no-store');
	expect(await response.json()).toEqual(await loadDoc(did, pds(storedSite)));
	await expect(read(client, 'did:plc:bob')).rejects.toMatchObject({ status: 409 });
	await expect(
		read(scriptedClient({ 'app.blento.card/3text': card('old') }))
	).rejects.toMatchObject({ status: 404 });
	await expect(
		read(scriptedClient({ [`${SITE}/self`]: storedSite[`${SITE}/self`] }))
	).rejects.toThrow('Missing published home');
	await expect(
		read(scriptedClient(storedSite, (_, params) => (params.cursor ? down : undefined)))
	).rejects.toThrow(ReadError);
});

describe('loading the editor document', () => {
	it('reads a stored site with its CIDs, the home page first', async () => {
		const doc = await loadDoc(did, pds(storedSite));
		expect(doc).toMatchObject({ origin: 'stored', site: { cid: `cid-${SITE}/self` } });
		expect(doc.pages.map((entry) => [entry.rkey, entry.cid])).toEqual([
			[home, `cid-${PAGE}/${home}`],
			['3lotherother1', `cid-${PAGE}/3lotherother1`]
		]);
	});

	it('offers reuse without converting; only an explicit import reads Blento settings', async () => {
		const records = { 'app.blento.card/3text': card('legacy text') };
		const loaded = await loadDocument(
			did,
			pds(records, (_, params) => (params.collection === 'app.blento.section' ? down : undefined))
		);
		expect(loaded).toMatchObject({ offerBlento: true, doc: { origin: 'blank' } });
		expect(JSON.stringify(loaded)).not.toContain('legacy text');
		const { doc, review } = await importBlento(did, pds(records));
		expect(review).toBe(false);
		if (!doc) throw new Error('Missing import');
		expect(doc).toMatchObject({ origin: 'legacy', site: { cid: null } });
		expect(JSON.stringify(doc.pages)).toContain('legacy text');
		// The older answer for a missing record.
		const old = pds({}, (nsid) =>
			nsid.endsWith('getRecord')
				? { ...notFound, data: { error: 'InvalidRequest', message: 'Could not locate record: x' } }
				: undefined
		);
		expect(await loadDoc(did, old)).toMatchObject({ origin: 'blank' });
		// Some PDS implementations answer a missing record with 404.
		const status404 = pds({}, (nsid) =>
			nsid.endsWith('getRecord') ? { ...notFound, status: 404 } : undefined
		);
		expect(await loadDoc(did, status404)).toMatchObject({ origin: 'blank' });
		// A 404 that does not say the record is missing is still a failed read.
		const gone = pds({}, (nsid) =>
			nsid.endsWith('getRecord') ? { ok: false, status: 404, data: {} } : undefined
		);
		await expect(loadDoc(did, gone)).rejects.toBeInstanceOf(ReadError);
	});

	it('fails when the site record cannot be read, instead of converting the legacy records', async () => {
		for (const answer of [down, { ok: false, status: 400, data: { error: 'InvalidRequest' } }]) {
			const read = pds(storedSite, (nsid, params) =>
				nsid.endsWith('getRecord') && params.collection === SITE ? answer : undefined
			);
			await expect(loadDoc(did, read)).rejects.toBeInstanceOf(ReadError);
		}
		const offline = strictReader(
			{ get: () => Promise.reject(new TypeError('fetch failed')) } as unknown as Client,
			did
		);
		await expect(loadDoc(did, offline)).rejects.toBeInstanceOf(ReadError);
	});

	it('fails when a site record is there but unreadable', async () => {
		const read = pds({ ...storedSite, [`${SITE}/self`]: { $type: SITE } });
		await expect(loadDoc(did, read)).rejects.toThrow('page.atmo.site/self has no home');
	});

	it('fails when the pages cannot be listed, instead of putting an empty home page', async () => {
		const first = pds(storedSite, (nsid, params) =>
			nsid.endsWith('listRecords') && params.collection === PAGE ? down : undefined
		);
		await expect(loadDoc(did, first)).rejects.toBeInstanceOf(ReadError);
		// Also on a later part of the list: a partial list would drop pages.
		const later = pds(storedSite, (nsid, params) =>
			nsid.endsWith('listRecords') && params.cursor ? down : undefined
		);
		await expect(loadDoc(did, later)).rejects.toBeInstanceOf(ReadError);
	});

	it('fails when a legacy collection cannot be listed, instead of converting a part', async () => {
		const read = pds({ 'app.blento.card/3text': card('legacy text') }, (nsid, params) =>
			nsid.endsWith('listRecords') && params.collection === 'app.blento.section' ? down : undefined
		);
		await expect(importBlento(did, read)).rejects.toBeInstanceOf(ReadError);
		const publication = pds({ 'app.blento.card/3text': card('legacy text') }, (nsid, params) =>
			params.collection === 'site.standard.publication' ? down : undefined
		);
		await expect(importBlento(did, publication)).rejects.toBeInstanceOf(ReadError);
	});

	it('a home page missing from the list is read by its key before an empty one stands in', async () => {
		// Stored, but naming another site record: kept with its CID, so a save swaps on it.
		const foreign = { ...storedSite, [`${PAGE}/${home}`]: page('mine', 'at://did:plc:x/s/self') };
		const kept = await loadDoc(did, pds(foreign));
		expect(kept.pages[0]).toMatchObject({ rkey: home, cid: `cid-${PAGE}/${home}` });
		expect(JSON.stringify(kept.pages[0].value)).toContain('mine');

		const unreadable = pds(foreign, (nsid, params) =>
			nsid.endsWith('getRecord') && params.collection === PAGE ? down : undefined
		);
		await expect(loadDoc(did, unreadable)).rejects.toBeInstanceOf(ReadError);

		// Really gone: an empty page without a CID, which a save writes only if none exists.
		const { [`${PAGE}/${home}`]: _gone, ...rest } = storedSite;
		const empty = await loadDoc(did, pds(rest));
		expect(empty.pages[0]).toMatchObject({ rkey: home, cid: null, value: { sections: [] } });
	});
});

it('recovers the same draft after an interrupted first publish without touching Blento', async () => {
	const owner = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
	const repo = new FakeRepo(owner);
	repo.seed('app.blento.card', '3text', card('Blento original'));
	repo.seed('app.blento.card', 'game', legacy('tetris'));
	repo.seed(
		'app.blento.card',
		'private',
		legacy('secretImage', {
			image: 'https://private.example/preview',
			href: 'https://private.example/url',
			label: 'hidden words'
		})
	);
	repo.seed('app.blento.card', 'thirdParty', legacy('merch', { url: 'https://shop.example/' }));
	const original = repo.list('app.blento.card');
	const records = (collection: string) =>
		repo.list(collection).map((entry) => ({ ...entry, value: entry.value as Data }));
	const read = {
		get: async (collection: string, key: string) =>
			records(collection).find((entry) => entry.uri.endsWith(`/${key}`)) ?? null,
		list: async (collection: string) => records(collection)
	};
	const { doc, review } = await importBlento(owner, read);
	expect(review).toEqual({ omitted: 2, partial: false });
	if (!doc) throw new Error('Missing copy');
	expect(doc.tasks).toEqual([]);
	expect(JSON.stringify(doc)).not.toMatch(/hidden words|private.example|ing.dasl.masl/);
	const resume = () =>
		openEditor(
			repo.host({ legacy: { migrate: async () => structuredClone(doc) } }),
			structuredClone(doc)
		);
	const first = resume();
	expect(repo.log).toEqual([]);
	repo.fail = (call) => call === 'putRecord page.atmo.site/self';
	expect((await first.save()).error).toBeTruthy();
	expect(repo.get(SITE, 'self')).toBeUndefined();
	expect(repo.list(PAGE)).toHaveLength(1);
	repo.fail = () => false;
	// A reload can finish an identical import without overwriting the existing page.
	const pages = structuredClone(repo.list(PAGE));
	const resumed = resume();
	expect((await resumed.save()).error).toBeFalsy();
	expect(repo.list(PAGE)).toEqual(pages);
	expect(repo.log.filter((call) => call.startsWith(`putRecord ${PAGE}/`))).toHaveLength(1);
	expect((await loadDocument(owner, read)).doc.origin).toBe('stored');
	expect(repo.list('app.blento.card')).toEqual(original);
	const saved = repo.list(PAGE)[0].value;
	expect(recordIssues(PAGE, saved, owner, { forbiddenRecords: isPlaceholderTile })).toEqual([]);
	expect(JSON.stringify(saved)).toContain('https://shop.example/');
	expect(JSON.stringify(saved)).toContain('Blento original');
	expect(JSON.stringify(saved)).not.toMatch(
		/hidden words|private.example|ing.dasl.masl|omitted|partial/
	);
	expect(repo.log.filter((call) => call.includes('app.blento'))).toEqual([]);
});

it('refuses reuse after publication and never prompts settings-only accounts', async () => {
	await expect(importBlento(did, pds(storedSite))).rejects.toThrow('Already published');
	expect((await loadDocument(did, pds(storedSite))).offerBlento).toBeFalsy();
	expect(
		(await loadDocument(did, pds({ 'app.blento.page/blento.self': { $type: 'app.blento.page' } })))
			.offerBlento
	).toBe(false);
});

it.each([
	'dino',
	'dino-game',
	'tetris',
	'unknown',
	'image',
	'gif',
	'video',
	'mapLocation',
	'friends',
	'link',
	'secretImage',
	'blueskyMedia',
	'blogroll',
	'draw',
	'countdown'
])('omits an unusable %s but never accepts an empty draft', async (type) => {
	const bad = { 'app.blento.card/bad': legacy(type) };
	expect(await importBlento(did, pds(bad))).toEqual({
		problem: expect.stringContaining('No cards')
	});
	const result = await importBlento(did, pds({ ...bad, 'app.blento.card/good': card('keep me') }));
	expect(result.review).toEqual({ omitted: 1, partial: false });
	expect(
		result.doc?.pages[0].value.sections?.flatMap((s) => s.children ?? []).map((n) => n.id)
	).toEqual(['good']);
});

it.each(['text', 'section', 'fluid-text'])(
	'keeps authored %s spacers but not synthetic fallback cells',
	async (type) => {
		const records = {
			'app.blento.card/ordinary': card('Keep me'),
			'app.blento.card/empty': {
				...legacy(type, { text: '' }),
				x: 2,
				mobileX: 4,
				mobileW: 2,
				color: 'accent'
			},
			'app.blento.card/space': {
				...legacy(type, { text: ' \t ' }),
				x: 4,
				mobileX: 6,
				mobileW: 2,
				color: 'transparent'
			}
		};
		const clean = await importBlento(did, pds(records));
		expect(clean.review).toBe(false);
		const page = clean.doc?.pages[0].value;
		expect(recordIssues(PAGE, page, did)).toEqual([]);
		expect(page?.sections?.flatMap((s) => s.children ?? [])).toMatchObject([
			{ id: 'ordinary', content: { text: 'Keep me' } },
			{
				id: 'empty',
				style: { surface: 'accent' },
				placement: { wide: { x: 2 }, default: { x: 4 } }
			},
			{
				id: 'space',
				style: { surface: 'transparent' },
				placement: { wide: { x: 4 }, default: { x: 6 } }
			}
		]);
		const mixed = await importBlento(
			did,
			pds({
				...records,
				'app.blento.card/unsupported': { ...legacy('unknown', { text: '' }), color: 'accent' }
			})
		);
		expect(mixed.review).toEqual({ omitted: 1, partial: false });
		expect(mixed.doc).toEqual(clean.doc);
	}
);

it('counts active source cards across pages, not warnings, stale records or preserved links', async () => {
	const records = {
		'app.blento.card/same': { ...legacy('unknown'), hideOnMobile: true },
		'app.blento.card/link': legacy('merch', { boothUrl: 'https://shop.example/' }),
		'app.blento.card/retired': legacy('roomy-chat', { href: 'https://room.example/' }),
		'app.blento.card/unsafe': legacy('unknown', { href: 'javascript:alert(1)' }),
		'app.blento.card/placeholder': legacy('event', { uri: TILES.dino }),
		'app.blento.card/old': legacy('secretImage', {}, 'blento.two'),
		'app.blento.node/same': {
			$type: 'app.blento.node',
			page: 'blento.two',
			kind: 'leaf',
			content: { cardType: 'secretImage', preview: 'sensitive', href: 'https://secret.example' }
		},
		'app.blento.node/good': {
			$type: 'app.blento.node',
			page: 'blento.two',
			kind: 'leaf',
			content: { cardType: 'text', text: 'Still here' }
		},
		'app.blento.card/video': legacy('video', {}, 'blento.three')
	};
	const before = structuredClone(records);
	const { doc, review } = await importBlento(did, pds(records));
	expect(records).toEqual(before);
	expect(review).toEqual({ omitted: 5, partial: false });
	expect(doc?.pages.map((p) => p.value.path)).toEqual(['/', '/three', '/two']);
	expect(doc?.tasks).toEqual([]);
	expect(JSON.stringify(doc)).not.toMatch(/sensitive|secret.example|javascript:|ing.dasl.masl/);
	expect(JSON.stringify(doc)).toContain('Still here');
	expect(JSON.stringify(doc)).toContain('https://shop.example/');
	expect(JSON.stringify(doc)).toContain('https://room.example/');
});

it('distinguishes partial content from removals and harmless hero or link conversions', async () => {
	const kept = {
		'app.blento.section/top': {
			$type: 'app.blento.section',
			page: 'blento.self',
			sectionType: 'hero'
		},
		'app.blento.card/h': { ...card('hero text'), sectionId: 'top' },
		'app.blento.card/link': legacy('unknown', { href: 'https://site.example/' })
	};
	const copy = await importBlento(did, pds(kept));
	expect(copy.review).toBe(true);
	expect(JSON.stringify(copy.doc)).toContain('hero text');
	const friends = Array.from({ length: 26 }, (_, i) => `friend${i}.example`);
	const partial = await importBlento(
		did,
		pds({ ...kept, 'app.blento.card/friends': legacy('friends', { friends }) })
	);
	expect(partial.review).toEqual({ omitted: 0, partial: true });
	expect(JSON.stringify(partial.doc)).toContain('friend24.example');
	expect(JSON.stringify(partial.doc)).not.toContain('friend25.example');
	const caption = await importBlento(
		did,
		pds({
			'app.blento.card/unfinished': legacy('link', { title: 'My words' }),
			'app.blento.card/empty': legacy('link')
		})
	);
	expect(caption.review).toEqual({ omitted: 1, partial: true });
	expect(JSON.stringify(caption.doc)).toContain('My words');
});

it('stops on an empty source, an invalid remaining record or a later failed read', async () => {
	expect(await importBlento(did, pds({}))).toHaveProperty('problem');
	const records = {
		'app.blento.card/good': card('kept'),
		'app.blento.card/bad': legacy('image'),
		'app.blento.card/invalid': legacy('event', { uri: 'at://did:plc:alice/not a collection/key' })
	};
	expect(await importBlento(did, pds(records))).toEqual({
		problem: expect.stringContaining('safely')
	});
	await expect(
		importBlento(
			did,
			pds(records, (_, params) => (params.cursor ? down : undefined))
		)
	).rejects.toBeInstanceOf(ReadError);
});

it('rejects foreign entries and broken pagination instead of importing a subset', async () => {
	for (const data of [
		{
			records: [{ uri: 'at://did:plc:bob/app.blento.card/x', cid: 'cid', value: card('foreign') }]
		},
		{ records: [], cursor: 'again' }
	]) {
		const read = pds({}, (_, params) =>
			params.collection === 'app.blento.card' ? { ok: true, status: 200, data } : undefined
		);
		await expect(loadDocument(did, read)).rejects.toBeInstanceOf(ReadError);
	}
});
