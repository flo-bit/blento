/**
 * The Atmochi pet card: what it keeps of a pet record (checked field by field), its `load`
 * through the page's sources only, and what it renders with a sprite, without one and without a
 * pet. The global `fetch` throws while a load or a render runs.
 */
import { describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import type { DepRecorder } from '@atmo-dev/kit/page';
import {
	DEFAULT_ALLOWED_ORIGINS,
	depRecorder,
	jsonResponse,
	memoryCache,
	sourceReader,
	withoutGlobalFetch
} from '@atmo-dev/kit/page-sources';
import { PAGE_HOST, type PageViewHost } from '../../context.ts';
import { toLeaf, type AnyNode } from '../../bridge/item.ts';
import { nodeFor } from '../live.svelte.ts';
import * as loads from '../loads.ts';
import { VIEWS } from '../views.ts';
import {
	checkedPet,
	frameOf,
	petAge,
	petDate,
	petForm,
	petName,
	petScale,
	petSheet,
	petUri,
	readPet,
	roomUrl
} from './pet.ts';

const DID = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const OTHER = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
const PDS = 'https://pds.example.com';
const CID = 'bafkreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm';
const blob = { $type: 'blob', ref: { $link: CID }, mimeType: 'image/png', size: 900 };
const SHEET = {
	spriteSheet: blob,
	width: 144,
	height: 192,
	rows: 4,
	columns: 3,
	frames: 12,
	frameWidth: 48,
	frameHeight: 48,
	animationSpeed: 200,
	look: 'bytebot/sky',
	updatedAt: '2026-11-01T00:00:00.000Z'
};
/** A pet record with the private parts a card must never carry. */
const RECORD = {
	$type: 'dev.arigonzalez.atmochi.pet',
	name: 'Pebble',
	form: 'bytebot',
	hatchedAt: '2026-07-02T09:30:00.000Z',
	happiness: 4200,
	happinessAt: '2026-12-01T00:00:00.000Z',
	diet: { hunger: 12, social: 900 },
	dietAt: '2026-12-01T00:00:00.000Z',
	fedThrough: '2026-12-01T00:00:00.000Z',
	inventory: [{ id: 'i1', item: 'secretCouch', variant: 'red', boughtAt: '2026-08-01T00:00:00Z' }],
	bank: { code: 77 },
	claimedGifts: [`at://${OTHER}/dev.arigonzalez.atmochi.gift/3kgift`],
	spriteSheet: SHEET
};

describe('reading a pet record', () => {
	it('keeps the name, date, form and sheet, and nothing else', () => {
		const pet = readPet(RECORD, DID, PDS);
		expect(pet).toEqual({
			name: 'Pebble',
			hatchedAt: '2026-07-02T09:30:00.000Z',
			form: 'Bytebot',
			sheet: {
				url: `${PDS}/xrpc/com.atproto.sync.getBlob?did=did%3Aplc%3Aaaaaaaaaaaaaaaaaaaaaaaaa&cid=${CID}`,
				width: 144,
				height: 192,
				rows: 4,
				columns: 3,
				frameWidth: 48,
				frameHeight: 48,
				speed: 200
			}
		});
		expect(JSON.stringify(pet)).not.toMatch(/secretCouch|happiness|diet|bank|gift|look/);
	});

	it('is not a pet without a name; a bad date or form is left out', () => {
		expect(readPet({ ...RECORD, name: '  ​ ' }, DID, PDS)).toBeNull();
		expect(readPet(null, DID, PDS)).toBeNull();
		const pet = readPet({ name: 'A', hatchedAt: 'yesterday', form: '<img>' }, DID, PDS);
		expect(pet).toEqual({ name: 'A' });
	});

	it('cleans names', () => {
		expect(petName('  Pe\u0000bb\nle‮  ')).toBe('Pe bb le');
		expect(Array.from(petName('🐣'.repeat(40))!)).toHaveLength(32);
		expect(petName(7)).toBeUndefined();
	});

	it('takes only real datetimes and plain forms', () => {
		expect(petDate('2026-07-02T09:30:00Z')).toBe('2026-07-02T09:30:00.000Z');
		expect(petDate('2026-07-02T11:30:00+02:00')).toBe('2026-07-02T09:30:00.000Z');
		for (const bad of [
			'2026-07-02',
			'2026-13-45T00:00:00Z',
			'2026-02-29T00:00:00Z',
			'2026-04-31T12:00:00Z',
			'x',
			12,
			null
		])
			expect(petDate(bad)).toBeUndefined();
		expect(petForm('partypuff')).toBe('Partypuff');
		for (const bad of ['Party Puff', 'a', 'x'.repeat(40), 'java:script', 3])
			expect(petForm(bad)).toBeUndefined();
	});

	it.each([
		['a blob that is not a PNG', { spriteSheet: { ...blob, mimeType: 'image/svg+xml' } }],
		['a blob without a CID', { spriteSheet: { ...blob, ref: { $link: '../x?y=' } } }],
		['a plain URL in place of the blob', { spriteSheet: 'https://evil.example/x.png' }],
		['a blob over the size limit', { spriteSheet: { ...blob, size: 5_000_000 } }],
		['frames wider than the sheet', { frameWidth: 96 }],
		['rows taller than the sheet', { rows: 8 }],
		['more frames than cells', { frames: 13 }],
		['fewer frames than cells', { frames: 1 }],
		['a size that is not a whole number', { width: 144.5 }],
		['no rows', { rows: 0 }],
		['a missing size', { height: undefined }],
		['a huge frame', { frameHeight: 9999, height: 4096 }]
	])('refuses %s', (_name, change) => {
		expect(petSheet({ ...SHEET, ...change }, DID, PDS)).toBeUndefined();
	});

	it('refuses a sheet without a usable PDS or owner', () => {
		expect(petSheet(SHEET, DID, 'javascript:alert(1)')).toBeUndefined();
		expect(petSheet(SHEET, DID, 'https://user:pw@pds.example.com')).toBeUndefined();
		expect(petSheet(SHEET, DID, undefined)).toBeUndefined();
		expect(petSheet(SHEET, 'did:plc:x&cid=other', PDS)).toBeUndefined();
		expect(petSheet({ ...SHEET, animationSpeed: 1 }, DID, PDS)?.speed).toBe(180);
	});

	it('checks stored data again before drawing', () => {
		const pet = readPet(RECORD, DID, PDS)!;
		expect(checkedPet(JSON.parse(JSON.stringify(pet)))).toEqual(pet);
		const unsafe = { ...pet, sheet: { ...pet.sheet, url: 'javascript:alert(1)' } };
		expect(checkedPet(unsafe)).toEqual({ ...pet, sheet: undefined });
		expect(checkedPet({ ...pet, sheet: { ...pet.sheet, columns: 99 } })?.sheet).toBeUndefined();
		expect(checkedPet(undefined)).toBeNull();
	});

	it('links a room by handle only', () => {
		expect(roomUrl('Juno.Example')).toBe('https://atmochi.pet/@juno.example');
		expect(roomUrl('@juno.example')).toBe('https://atmochi.pet/@juno.example');
		for (const bad of [DID, 'handle.invalid', 'juno', 'a.b/../c', 'x.example?r=1', '', undefined])
			expect(roomUrl(bad)).toBeUndefined();
	});

	it('says an age only for a past date', () => {
		const now = Date.parse('2026-12-14T12:00:00Z');
		expect(petAge('2026-12-14T09:00:00.000Z', now)).toBe('Hatched today');
		expect(petAge('2026-12-13T09:00:00.000Z', now)).toBe('1 day old');
		expect(petAge('2026-07-02T09:30:00.000Z', now)).toBe('5 months old');
		expect(petAge('2023-07-02T09:30:00.000Z', now)).toBe('3 years old');
		expect(petAge('2027-01-01T00:00:00.000Z', now)).toBeUndefined();
		expect(petAge(undefined, now)).toBeUndefined();
	});

	it('walks 0, 1, 2, 1 in the row it faces and stays inside a smaller sheet', () => {
		const full = { rows: 4, columns: 3 };
		expect([0, 1, 2, 3, 4].map((step) => frameOf(full, 'right', step).column)).toEqual([
			0, 1, 2, 1, 0
		]);
		expect(frameOf(full, 'up', null)).toEqual({ row: 3, column: 1 });
		expect(frameOf({ rows: 1, columns: 2 }, 'up', 5)).toEqual({ row: 0, column: 1 });
		expect(frameOf({ rows: 2, columns: 1 }, 'right', null)).toEqual({ row: 0, column: 0 });
	});

	it('scales in whole pixels', () => {
		const frame = { frameWidth: 48, frameHeight: 48 };
		expect(petScale(frame, 400, 200)).toBe(2);
		expect(petScale(frame, 60, 60)).toBe(1);
		expect(petScale(frame, 24, 24)).toBeLessThan(0.5);
		expect(petScale(frame, 4000, 4000)).toBe(8);
	});
});

/** The fake network: PLC and a PDS that has the pet record, or not. */
const network = (record: unknown) => async (input: RequestInfo | URL) => {
	const url = new URL(String(input));
	if (url.hostname === 'plc.directory') {
		return jsonResponse({
			id: DID,
			service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: PDS }]
		});
	}
	if (url.pathname.endsWith('com.atproto.repo.getRecord') && record) {
		return jsonResponse({ uri: petUri(DID), cid: CID, value: record });
	}
	return jsonResponse({ error: 'RecordNotFound', message: 'not here' }, 400);
};

async function load(record: unknown, node = nodeFor('atmochiPet', {}, DID)) {
	const deps = depRecorder();
	const sources = sourceReader({
		ownerDid: DID,
		fetch: network(record) as typeof fetch,
		allowedOrigins: DEFAULT_ALLOWED_ORIGINS,
		cache: memoryCache(),
		deps: deps as DepRecorder
	});
	const { result, attempts } = await withoutGlobalFetch(() => loads.atmochiPet(node, sources));
	expect(attempts).toEqual([]);
	return {
		data: result,
		deps: deps
			.list()
			.map(({ dep }) =>
				dep.kind === 'records' ? `${dep.collection}${dep.rkey ? ` ${dep.rkey}` : ''}` : dep.kind
			)
	};
}

describe('load', () => {
	it('reads the pet through the sources and records the read', async () => {
		const { data, deps } = await load(RECORD);
		expect(data).toEqual(readPet(RECORD, DID, PDS));
		expect(data?.sheet?.url).toContain(`${PDS}/xrpc/com.atproto.sync.getBlob?`);
		expect(deps).toEqual(['#identity', 'dev.arigonzalez.atmochi.pet self']);
	});

	it('is null without a pet, and still records the read', async () => {
		const { data, deps } = await load(undefined);
		expect(data).toBeNull();
		expect(deps).toEqual(['#identity', 'dev.arigonzalez.atmochi.pet self']);
	});

	it("reads only the page owner's own pet record", async () => {
		for (const uri of [petUri(OTHER), `at://${DID}/dev.arigonzalez.atmochi.pet/other`]) {
			const node = { ...nodeFor('atmochiPet', {}, DID) };
			node.content = { $type: 'page.atmo.content#recordRef', uri } as never;
			const { data, deps } = await load(RECORD, node);
			expect(data).toBeNull();
			expect(deps).toEqual([]);
		}
	});
});

describe('the node', () => {
	const ctx = { did: DID, todo: [], platformHex: () => undefined, detectPlatform: () => null };
	const node = (uri: string): AnyNode => ({
		id: 'pet',
		content: { $type: 'page.atmo.content#recordRef', uri },
		fallback: { title: 'Atmochi pet', uri: 'https://atmochi.pet' }
	});

	it('is a record reference with a link for other apps, read back as the pet card', () => {
		const stored = nodeFor('atmochiPet', {}, DID);
		expect(stored.content).toEqual({ $type: 'page.atmo.content#recordRef', uri: petUri(DID) });
		expect(stored.fallback).toMatchObject({ title: 'Atmochi pet', uri: 'https://atmochi.pet' });
		expect(toLeaf(node(petUri(DID)), ctx)).toMatchObject({
			body: { kind: 'card' },
			item: { cardType: 'atmochiPet', cardData: {} }
		});
	});

	it('shows any other record of the collection as its fallback link', () => {
		expect(toLeaf(node(petUri(OTHER)), ctx)?.item.cardType).not.toBe('atmochiPet');
		const leaf = toLeaf(node(`at://${DID}/dev.arigonzalez.atmochi.pet/3kother`), ctx);
		expect(leaf?.item.cardType).not.toBe('atmochiPet');
	});
});

describe('the view', () => {
	const host = (extra: Partial<PageViewHost> = {}): PageViewHost => ({
		did: DID,
		handle: 'juno.example',
		blobUrl: () => undefined,
		...extra
	});
	const draw = async (loaded: unknown, view = host()) => {
		const { result, attempts } = await withoutGlobalFetch(() =>
			render(VIEWS.atmochiPet, {
				props: {
					node: { id: 'n', kind: 'leaf' },
					data: { settings: {}, loaded },
					live: undefined,
					editing: false
				},
				context: new Map([[PAGE_HOST, view]])
			})
		);
		expect(attempts).toEqual([]);
		return result.body;
	};
	const pet = readPet(RECORD, DID, PDS)!;

	it('draws the shared sprite crisp, with a pat and a separate details button', async () => {
		const html = await draw(pet);
		expect(html).toContain('data-atmochi="sprite"');
		expect(html).toContain('aria-label="Pet Pebble"');
		expect(html).toContain('aria-label="About Pebble"');
		expect(html).toContain(`url(${PDS}/xrpc/com.atproto.sync.getBlob?`);
		expect(html.match(/<button/g)).toHaveLength(2);
		// The record's other fields never reach the page.
		expect(html).not.toMatch(/secretCouch|happiness|4200/);
	});

	it('shows the name without invented artwork when no sprite is shared', async () => {
		const html = await draw({ ...pet, sheet: undefined });
		expect(html).toContain('data-atmochi="name"');
		expect(html).toContain('Pebble');
		expect(html).toContain('Atmochi pet');
		expect(html).not.toMatch(/background-image|<img|rpg\.actor/);
	});

	it('tells the owner how to share the sprite, not how to publish a tile', async () => {
		const html = await draw({ ...pet, sheet: undefined }, host({ canEdit: () => true }));
		expect(html).toContain('pick rpg.actor and share the sprite');
		expect(html).not.toMatch(/webtile|tile/i);
	});

	it('says so when there is no pet, and points the owner to Atmochi', async () => {
		expect(await draw(null)).toContain('No Atmochi pet yet');
		const own = await draw(null, host({ canEdit: () => true }));
		expect(own).toContain('href="https://atmochi.pet/"');
		expect(own).toContain('Hatch a pet on Atmochi');
	});

	it('never draws an unsafe sheet address or markup from the record', async () => {
		const html = await draw({
			name: '<img src=x onerror=alert(1)>',
			form: '"><script>',
			sheet: { ...pet.sheet, url: 'javascript:alert(1)' }
		});
		expect(html).not.toMatch(/javascript:|<img|<script/i);
		expect(html).toContain('data-atmochi="name"');
	});

	it('shows nothing it has not loaded yet', async () => {
		const html = await draw(undefined);
		expect(html).toContain('data-atmochi="loading"');
		expect(html).not.toMatch(/No Atmochi pet|<button/);
	});
});
