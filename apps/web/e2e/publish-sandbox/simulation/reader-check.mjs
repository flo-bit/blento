// Synthetic responder only. No listener, DNS or public traffic.
import test from 'node:test';
import assert from 'node:assert/strict';
import { collect, publicAddress, validActor } from './reader.mjs';
import { fixture } from './fixtures.mjs';

test('only handles and PLC DIDs, never URLs, paths or private targets', async () => {
	for (const actor of [
		'localhost',
		'127.0.0.1',
		'a.local',
		'foo.example/other',
		'user:pass@pds.example',
		'https://pds.example',
		'did:web:example.com',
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
		'https://evil.host.bsky.network.example',
		'https://test.us-east.host.bsky.network@private.example',
		'https://test.us-east.host.bsky.network:443',
		'https://test.us-east.host.bsky.network/path'
	])
		await assert.rejects(fixture(0, { endpoint }), /Unsupported identity/);
});
test('identity mismatch and response byte limits fail closed', async () => {
	await assert.rejects(
		collect('other.example', new AbortController().signal, async (_, __, signal, consume) => {
			assert.equal(signal.aborted, false);
			assert.equal(consume(64001), false);
			return Buffer.from(
				JSON.stringify({ did: 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa', handle: 'river.example' })
			);
		}),
		/Identity mismatch/
	);
});
test('distinguish absent and incomplete sites and legacy data', async () => {
	assert.equal((await fixture(2)).website, 'missing');
	assert.equal((await fixture(0)).website, 'present');
	const truncated = await fixture(0, { truncated: 'page.atmo.page' });
	assert.equal(truncated.website, 'unknown');
	assert.ok(truncated.warnings.length);
	assert.equal((await fixture(1, { truncated: 'app.blento.card' })).legacy, 'unknown');
});
