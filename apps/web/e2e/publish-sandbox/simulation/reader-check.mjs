// Synthetic responder only. No listener, DNS or public traffic.
import test from 'node:test';
import assert from 'node:assert/strict';
import { collect, publicAddress, validActor } from './reader.mjs';
import { fixture, ids } from './fixtures.mjs';
import { migrateForDraft } from '@blento/legacy-migrate';

for (const name of ['app.blento.card', 'app.blento.node']) {
	test(`${name}: omit private images before requesting blobs or saving the snapshot`, async () => {
		const node = name === 'app.blento.node';
		const blobs = [];
		const blob = (key) => ({
			$type: 'blob',
			mimeType: 'image/png',
			ref: { $link: 'b' + key.repeat(55) }
		});
		const secrets = { preview: blob('p'), image: blob('i'), caption: 'private sentinel' };
		const snapshot = await fixture(2, {
			blobs,
			seed(add) {
				function card(key, cardType, data) {
					add(name, key, {
						page: 'blento.self',
						...(node
							? { kind: 'leaf', content: { cardType, ...data } }
							: { cardType, cardData: data })
					});
				}
				card('public', 'link', { href: 'https://public.example', title: 'Keep this' });
				card('secret', 'secretImage', secrets);
				card('private', 'privateImage', secrets);
				card('encrypted', 'image', { ...secrets, encryptedImage: blob('e') });
			}
		});
		const serialized = JSON.stringify(snapshot);
		assert.doesNotMatch(serialized, /private sentinel|encryptedImage|"preview"/);
		for (const key of ['p', 'i', 'e']) {
			const cid = blob(key).ref.$link;
			assert.ok(!blobs.includes(cid));
			assert.ok(!serialized.includes(cid));
		}
		assert.equal(blobs.length, 1, 'only the public profile picture');
		const rows = snapshot.records[name];
		const result = migrateForDraft({
			did: snapshot.did,
			cards: node ? [] : rows,
			nodes: node ? rows : [],
			sections: [],
			pages: []
		});
		assert.equal(result.omitted, 3);
		assert.match(JSON.stringify(result.pages), /Keep this/);
	});
}

test('custom handles and direct DIDs use the public PDS, even without Bluesky', async () => {
	for (const [index, actor, dns] of [
		[0, 'river.example', true],
		[0, ids[0], false],
		[1, 'sky.example', false],
		[1, ids[1], true],
		[2, 'new.example', false]
	]) {
		const reads = [];
		const result = await fixture(index, {
			actor,
			dns,
			reads,
			noProfile: true,
			failedFeed: index === 0
		});
		assert.equal(result.did, ids[index]);
		assert.equal(result.profile.displayName, undefined);
		assert.equal(result.handle, ['river.example', 'sky.example', 'new.example'][index]);
		assert.equal(result.website, index === 0 ? 'present' : 'missing');
		assert.equal(result.legacy, index === 1 ? 'present' : 'missing');
		assert.ok(
			reads.some(
				([host, path]) =>
					host === (index === 1 ? 'test.us-east.host.bsky.network' : 'independent.pds.example') &&
					path.includes('describeRepo')
			)
		);
	}
	const direct = await fixture(0, { actor: ids[0], noHandle: true, noProfile: true });
	assert.equal(direct.handle, 'handle.invalid');
	assert.equal(direct.website, 'present');
});

test('only handles and Atmosphere DIDs, never URLs, paths or private targets', async () => {
	for (const actor of [
		'localhost',
		'127.0.0.1',
		'a.local',
		'foo.example/other',
		'user:pass@pds.example',
		'https://pds.example',
		'did:web:example.com:path',
		'did:web:localhost',
		'did:web:127.0.0.1',
		'did:web:example.com%3A443',
		'did:plc:a',
		'x'.repeat(300)
	])
		assert.equal(validActor(actor), false, actor);
	for (const address of [
		'127.0.0.1',
		'10.1.1.1',
		'100.64.0.1',
		'::1',
		'169.254.169.254',
		'192.168.1.2',
		'172.31.0.1',
		'0.0.0.0',
		'224.0.0.1'
	])
		assert.equal(publicAddress(address), false, address);
	assert.equal(publicAddress('1.1.1.1'), true);
	for (const endpoint of [
		'http://test.us-east.host.bsky.network',
		'https://localhost',
		'https://127.0.0.1',
		'https://[::1]',
		'https://0x7f000001',
		'https://machine.local',
		'https://test.us-east.host.bsky.network@private.example',
		'https://test.us-east.host.bsky.network:444',
		'https://test.us-east.host.bsky.network/path'
	]) {
		const reads = [];
		await assert.rejects(fixture(0, { endpoint, reads }));
		assert.ok(!reads.some(([, path]) => path.startsWith('/xrpc/')));
	}
});
test('identity mismatch and response byte limits fail closed', async () => {
	await assert.rejects(fixture(0, { noHandle: true }), /Identity mismatch/);
	await assert.rejects(fixture(0, { documentDid: ids[1] }));
	await assert.rejects(fixture(0, { repoDid: ids[1] }), /Unverified repository/);
	let withinLimit;
	await assert.rejects(
		collect(ids[0], new AbortController().signal, async (_, __, signal, consume) => {
			withinLimit = consume(64001);
			signal.throwIfAborted();
			throw Error('over budget');
		})
	);
	assert.equal(withinLimit, false);
});
test('distinguish absent and incomplete sites and legacy data', async () => {
	assert.equal((await fixture(2)).website, 'missing');
	assert.equal((await fixture(0)).website, 'present');
	const truncated = await fixture(0, { truncated: 'page.atmo.page' });
	assert.equal(truncated.website, 'unknown');
	assert.ok(truncated.warnings.length);
	assert.equal((await fixture(1, { truncated: 'app.blento.card' })).legacy, 'unknown');
});
