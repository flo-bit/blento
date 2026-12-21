import { beforeEach, expect, it, vi } from 'vitest';
import type { GenericSchema } from 'valibot';
import { blankDocument } from '@atmo-dev/kit/page-editor/core';
import { blentoHost } from './host.ts';
import { SiteIcons } from './site-icons.ts';
import { createRecord, deleteRecord, putRecord, uploadBlob } from '#lib/atproto/repo.remote.ts';

// Run the actual host, command schemas and handlers offline, changing only the request's login.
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
vi.mock('#lib/contrail/index.ts', () => ({}));
vi.mock('#lib/atmo/store/triggers.ts', () => ({ enqueueSave: vi.fn() }));
vi.mock('#lib/atmo/site-absence.server.ts', () => ({ forgetSiteAbsence: vi.fn() }));
vi.mock('./registry.ts', () => ({ registry: {} }));
vi.mock('#lib/atproto/methods.ts', () => ({}));
vi.mock('#lib/atproto/image-helper.ts', () => ({}));

const alice = 'did:plc:alice';
const cid = 'a'.repeat(32);
const file = new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3])], {
	type: 'image/png'
});
const page = { collection: 'page.atmo.page', rkey: '3lcqwrgw7yy22' };
const site = { collection: 'page.atmo.site', rkey: 'self' };
const client = locals.client;
beforeEach(() => {
	locals.did = alice;
	client.post
		.mockReset()
		.mockResolvedValue({ ok: true, data: { uri: 'uri', cid, blob: { ref: { $link: cid } } } });
	client.get
		.mockReset()
		.mockImplementation(async () => ({ ok: true, headers: new Headers(), data: file.stream() }));
});

it.each([
	[alice, 'did:plc:bob', /account changed/],
	['did:plc:disabled', 'did:plc:disabled', /turned off/]
] as const)(
	'blocks all editor writes for %s with request account %s before touching the PDS',
	async (did, current, message) => {
		const { repo, images } = blentoHost({ viewer: { did }, write: true });
		const icons = new SiteIcons();
		icons.attach(repo);
		const image = await icons.add(file);
		locals.did = current;
		const refusal = { name: 'PageSaveError', message: expect.stringMatching(message) };
		await expect(
			repo.uploadBlob!({ repo: did, bytes: file, mimeType: file.type })
		).rejects.toMatchObject(refusal);
		await expect(
			repo.putRecord!({ ...site, repo: did, record: { icon: { image } }, swapRecord: null })
		).rejects.toMatchObject(refusal);
		await expect(
			repo.putRecord!({ ...site, repo: did, record: {}, swapRecord: null })
		).rejects.toMatchObject(refusal);
		await expect(repo.deleteRecord!({ ...page, repo: did, swapRecord: cid })).rejects.toMatchObject(
			refusal
		);
		await expect(images.copyOwnBlob!({ cid, as: 'video' })).rejects.toMatchObject(refusal);
		expect(client.get).not.toHaveBeenCalled();
		expect(client.post).not.toHaveBeenCalled();
	}
);

it('only creates a guestbook post in the account that confirmed it', async () => {
	const post = {
		expectedDid: alice,
		collection: 'app.bsky.feed.post',
		record: { text: 'Guestbook' }
	};
	locals.did = '';
	await expect(createRecord(post)).rejects.toMatchObject({ status: 401 });
	locals.did = 'did:plc:bob';
	await expect(createRecord(post)).rejects.toMatchObject({ status: 403 });
	expect(client.post).not.toHaveBeenCalled();
	locals.did = alice;
	await createRecord(post);
	expect(client.post).toHaveBeenCalledWith('com.atproto.repo.createRecord', {
		input: { repo: alice, collection: post.collection, record: post.record }
	});
});

it('publishes, deletes, uploads and copies for the same signed-in owner', async () => {
	const { repo, images } = blentoHost({ viewer: { did: alice }, write: true });
	const record = { ...blankDocument(alice, page.rkey).site.value };
	await repo.putRecord!({ ...site, repo: alice, record, swapRecord: null });
	await repo.deleteRecord!({ ...page, repo: alice, swapRecord: cid });
	await repo.uploadBlob!({ repo: alice, bytes: file, mimeType: file.type });
	await images.copyOwnBlob!({ cid, as: 'image' });
	expect(client.get).toHaveBeenCalledWith(
		'com.atproto.sync.getBlob',
		expect.objectContaining({ params: { did: alice, cid } })
	);
	expect(client.post.mock.calls.map(([method]) => method)).toEqual([
		'com.atproto.repo.putRecord',
		'com.atproto.repo.deleteRecord',
		'com.atproto.repo.uploadBlob',
		'com.atproto.repo.uploadBlob'
	]);
});

it('requires an owner for native writes, refuses Blento mutations and keeps blog uploads', async () => {
	await expect(putRecord({ ...site, record: {} })).rejects.toMatchObject({ status: 400 });
	await expect(deleteRecord(page)).rejects.toMatchObject({ status: 400 });
	expect(client.post).not.toHaveBeenCalled();
	locals.did = 'did:plc:disabled';
	for (const collection of [
		'app.blento.page',
		'app.blento.card',
		'app.blento.node',
		'app.blento.section',
		'site.standard.publication'
	]) {
		await expect(putRecord({ collection, record: {} })).rejects.toThrow();
		await expect(deleteRecord({ collection })).rejects.toThrow();
	}
	expect(client.post).not.toHaveBeenCalled();
	await putRecord({ collection: 'site.standard.document', record: {} });
	await deleteRecord({ collection: 'site.standard.document' });
	await uploadBlob({ bytes: [1], mimeType: file.type });
	expect(client.post).toHaveBeenCalledTimes(3);
});
