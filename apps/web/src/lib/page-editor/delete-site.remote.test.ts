import { beforeEach, expect, it, vi } from 'vitest';
import type { GenericSchema } from 'valibot';
import { enqueueSave } from '#lib/atmo/store/triggers.ts';
import { deleteSite, prepareSiteDeletion } from './delete-site.remote.ts';

// Exercise both command schemas and handlers against an offline, paginated PDS.
const locals = vi.hoisted(() => ({ did: '', client: { post: vi.fn(), get: vi.fn() } }));
vi.mock('$app/server', async () => {
	const v = await import('valibot');
	return {
		getRequestEvent: () => ({ locals }),
		command: (schema: GenericSchema, handler: (input: unknown) => unknown) =>
			Object.assign(async (input: unknown) => handler(v.parse(schema, input)), {
				__: { type: 'command' }
			})
	};
});
vi.mock('$app/env/public', async (original) => ({
	...(await original<typeof import('$app/env/public')>()),
	PUBLIC_ATMO_WRITE: '1',
	PUBLIC_ATMO_WRITE_DIDS: 'did:plc:alice,did:plc:bob'
}));
vi.mock('#lib/server/platform.ts', () => ({ getPlatform: () => undefined }));
vi.mock('#lib/atmo/store/triggers.ts', () => ({ enqueueSave: vi.fn() }));

const did = 'did:plc:alice';
const client = locals.client;
const site = `at://${did}/page.atmo.site/self`;
const home = `at://${did}/page.atmo.page/home`;
const cid = (letter: string) => `bafyrei${letter.repeat(52)}`;
const head = (letter = 'a') => ({ ok: true, data: { cid: cid(letter), rev: '3lcqwrgw7yy22' } });
function row(collection: string, key: string, fields: Record<string, unknown> = {}) {
	return {
		uri: `at://${did}/${collection}/${key}`,
		cid: cid('b'),
		value: { $type: collection, ...fields }
	};
}
const other = `at://${did}/page.atmo.site/other`;
const legacy = ['app.blento.page', 'app.blento.node', 'app.blento.card', 'app.blento.section'];
const targets = [
	row('page.atmo.site', 'self', { home }),
	row('page.atmo.page', 'home', { site }),
	row('page.atmo.page', 'about', { site }),
	row('site.standard.publication', 'blento.self'),
	...legacy.map((name) => row(name, 'blento.self'))
];
let records: ReturnType<typeof row>[];
let pageSize: number;
let commit: string;
beforeEach(() => {
	vi.clearAllMocks();
	locals.did = did;
	pageSize = 1;
	commit = 'a';
	records = [
		row('page.atmo.site', 'other', { home: `${home}2` }),
		row('page.atmo.page', 'home2', { site: other }),
		row('page.atmo.page', 'foreign', { site: site.replace('alice', 'bob') }),
		row('site.standard.publication', 'blento.other'),
		row('site.standard.publication', 'blog'),
		row('site.standard.document', 'post'),
		row('app.bsky.actor.profile', 'self'),
		row('app.blento.settings', 'self'),
		...structuredClone(targets)
	];
	client.get.mockReset().mockImplementation(async (method, { params }) => {
		if (method === 'com.atproto.sync.getLatestCommit') return head(commit);
		const start = Number(params.cursor ?? 0);
		const rows = records.filter((r) => r.value.$type === params.collection);
		const end = start + pageSize;
		return {
			ok: true,
			data: { records: rows.slice(start, end), cursor: end < rows.length ? String(end) : undefined }
		};
	});
	client.post.mockReset().mockResolvedValue({ ok: true, data: {} });
});

it('previews counts, then atomically deletes only this site and its exact legacy fallback', async () => {
	const plan = await prepareSiteDeletion({ did });
	expect(plan).toEqual({
		did,
		revision: expect.any(String),
		hasSite: true,
		pages: 2,
		legacyRecords: 5,
		total: 8
	});
	expect(client.post).not.toHaveBeenCalled();
	expect(await deleteSite({ did, revision: plan.revision })).toEqual({ deleted: 8 });
	expect(client.post).toHaveBeenCalledExactlyOnceWith('com.atproto.repo.applyWrites', {
		input: {
			repo: did,
			swapCommit: cid('a'),
			writes: expect.arrayContaining(
				targets.map((record) => ({
					$type: 'com.atproto.repo.applyWrites#delete',
					collection: record.value.$type,
					rkey: record.uri.split('/').at(-1)
				}))
			)
		}
	});
	expect(client.post.mock.calls[0][1].input.writes).toHaveLength(8);
	expect(enqueueSave).toHaveBeenCalledExactlyOnceWith(undefined, did);
});

it('includes an otherwise standalone legacy home but never submits an empty commit', async () => {
	records = [row('site.standard.publication', 'blento.self')];
	expect(await prepareSiteDeletion({ did })).toMatchObject({
		hasSite: false,
		pages: 0,
		legacyRecords: 1,
		total: 1
	});
	records = [];
	const { revision, total } = await prepareSiteDeletion({ did });
	expect(total).toBe(0);
	await expect(deleteSite({ did, revision })).rejects.toMatchObject({ status: 409 });
	expect(client.post).not.toHaveBeenCalled();
});

it.each(['', 'did:plc:bob', 'did:plc:disabled'])(
	'requires the original enabled login for both commands (%s)',
	async (current) => {
		locals.did = current;
		const request = { did: current.endsWith('disabled') ? current : did };
		await expect(prepareSiteDeletion(request)).rejects.toBeDefined();
		await expect(deleteSite({ ...request, revision: '0'.repeat(64) })).rejects.toBeDefined();
		expect(client.get).not.toHaveBeenCalled();
		expect(client.post).not.toHaveBeenCalled();
	}
);

it('rejects supplied writes and changes to either the head or confirmed targets', async () => {
	const { revision } = await prepareSiteDeletion({ did });
	const injection = { did, revision, writes: [] };
	await expect(deleteSite(injection)).rejects.toBeDefined();
	client.get.mockResolvedValueOnce(head('c'));
	await expect(deleteSite({ did, revision })).rejects.toMatchObject({ status: 409 });
	commit = 'c';
	await expect(deleteSite({ did, revision })).rejects.toMatchObject({ status: 409 });
	commit = 'a';
	records[records.length - 1].cid = cid('d');
	await expect(deleteSite({ did, revision })).rejects.toMatchObject({ status: 409 });
	records.pop();
	await expect(deleteSite({ did, revision })).rejects.toMatchObject({ status: 409 });
	expect(client.post).not.toHaveBeenCalled();
});

it.each([
	{ ok: false, data: { error: 'Forbidden' } },
	{ ok: true, data: {} },
	{ ok: true, data: { records: [], cursor: '' } },
	{ ok: true, data: { records: [targets[0], targets[0]] } },
	{ ok: true, data: { records: [targets[1]] } },
	{ ok: true, data: { records: [{ ...targets[0], uri: site.replace('alice', 'bob') }] } },
	{ ok: true, data: { records: [{ ...targets[0], uri: `${site}/extra` }] } },
	{ ok: true, data: { records: [{ ...targets[0], cid: '' }] } }
])('fails closed on unreadable or malformed lists ($#)', async (response) => {
	const { revision } = await prepareSiteDeletion({ did });
	client.get.mockResolvedValueOnce(head()).mockResolvedValueOnce(response);
	await expect(deleteSite({ did, revision })).rejects.toMatchObject({ status: 502 });
	expect(client.post).not.toHaveBeenCalled();
});

it('rejects a repeated cursor, a later read failure, a shared home or an incomplete site', async () => {
	const { revision } = await prepareSiteDeletion({ did });
	const part = (record: (typeof targets)[number]) => ({
		ok: true,
		data: { records: [record], cursor: 'next' }
	});
	client.get
		.mockResolvedValueOnce(head())
		.mockResolvedValueOnce(part(targets[0]))
		.mockResolvedValueOnce(part(records[0]));
	await expect(deleteSite({ did, revision })).rejects.toMatchObject({ status: 502 });
	client.get
		.mockResolvedValueOnce(head())
		.mockResolvedValueOnce(part(targets[0]))
		.mockRejectedValueOnce(new Error('offline'));
	await expect(deleteSite({ did, revision })).rejects.toMatchObject({ status: 502 });
	records[0] = row('page.atmo.site', 'other', { home });
	await expect(deleteSite({ did, revision })).rejects.toMatchObject({ status: 502 });
	records = [targets[0]];
	await expect(deleteSite({ did, revision })).rejects.toMatchObject({ status: 502 });
	expect(client.post).not.toHaveBeenCalled();
});

it('refuses conflicting legacy ownership, unavailable commit and unbounded unrelated scans', async () => {
	const { revision } = await prepareSiteDeletion({ did });
	records.push(row('app.blento.page', 'extra', { site: other }));
	await expect(deleteSite({ did, revision })).rejects.toMatchObject({ status: 502 });
	client.get.mockResolvedValueOnce({ ok: true, data: { rev: '3lcqwrgw7yy22' } });
	await expect(deleteSite({ did, revision })).rejects.toMatchObject({ status: 502 });
	records = Array.from({ length: 33 }, (_, i) => row('site.standard.publication', String(i)));
	await expect(deleteSite({ did, revision })).rejects.toMatchObject({ status: 413 });
	expect(client.post).not.toHaveBeenCalled();
});

it('refuses oversized deletions instead of batching writes', async () => {
	pageSize = 25;
	records = Array.from({ length: 201 }, (_, i) => row('app.blento.card', String(i)));
	await expect(deleteSite({ did, revision: '0'.repeat(64) })).rejects.toMatchObject({
		status: 413
	});
	expect(client.post).not.toHaveBeenCalled();
});

it.each([
	[{ ok: false, data: { error: 'InvalidSwap' } }, 409],
	[{ ok: false, data: { error: 'Forbidden' } }, 502],
	[{ ok: true, data: { results: [] } }, 502]
] as const)(
	'never retries or reports a failed commit as successful ($#)',
	async (response, status) => {
		const { revision } = await prepareSiteDeletion({ did });
		client.post.mockResolvedValueOnce(response);
		await expect(deleteSite({ did, revision })).rejects.toMatchObject({ status });
		expect(client.post).toHaveBeenCalledTimes(1);
		expect(enqueueSave).not.toHaveBeenCalled();
	}
);
