/**
 * A stand-in PDS for testing the reader's PDS mode without touching a real account: serves one
 * fixture bundle through the XRPC calls the reader makes (resolveHandle, the PLC document,
 * getRecord, listRecords, getBlob). Read-only, local, CORS open.
 */
import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { fileURLToPath } from 'node:url';

export function mockPds(fixture: string, port: number): Promise<Server> {
	const dir = fileURLToPath(new URL(`../fixtures/${fixture}/`, import.meta.url));
	const bundle = JSON.parse(readFileSync(`${dir}bundle.json`, 'utf8'));
	const origin = `http://127.0.0.1:${port}`;
	const server = createServer((request, response) => {
		const url = new URL(request.url ?? '/', origin);
		const param = (name: string) => url.searchParams.get(name) ?? '';
		const send = (status: number, body: unknown) => {
			response.writeHead(status, {
				'content-type': 'application/json',
				'access-control-allow-origin': '*'
			});
			response.end(JSON.stringify(body));
		};
		const prefix = `at://${param('repo')}/${param('collection')}/`;
		switch (url.pathname) {
			case '/xrpc/com.atproto.identity.resolveHandle':
				return param('handle') === bundle.handle
					? send(200, { did: bundle.did })
					: send(400, { error: 'InvalidRequest' });
			case `/${bundle.did}`:
				return send(200, {
					id: bundle.did,
					service: [
						{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: origin }
					]
				});
			case '/xrpc/com.atproto.repo.getRecord': {
				const record = bundle.records.find(
					(entry: { uri: string }) => entry.uri === prefix + param('rkey')
				);
				return record ? send(200, record) : send(400, { error: 'RecordNotFound' });
			}
			case '/xrpc/com.atproto.repo.listRecords':
				return send(200, {
					records: bundle.records.filter((entry: { uri: string }) => entry.uri.startsWith(prefix))
				});
			case '/xrpc/com.atproto.sync.getBlob': {
				const file = bundle.blobs?.[param('cid')];
				if (!file) return send(400, { error: 'BlobNotFound' });
				response.writeHead(200, {
					'content-type': 'image/png',
					'access-control-allow-origin': '*'
				});
				return response.end(readFileSync(dir + file));
			}
		}
		send(404, { error: 'NotFound' });
	});
	return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}
