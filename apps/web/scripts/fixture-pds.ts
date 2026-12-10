/**
 * A stand-in network for the four fixture sites of `@atmo-dev/kit/page`: one local server that
 * answers as PLC directory, handle resolver, AppView profile lookup and PDS, so the app renders
 * the fixtures as if they were real accounts. Read-only.
 *
 *   pnpm exec tsx scripts/fixture-pds.ts            # http://127.0.0.1:5192
 *   PUBLIC_PLC_URL=http://127.0.0.1:5192 PUBLIC_HANDLE_RESOLVER_URL=http://127.0.0.1:5192 \
 *   PUBLIC_BSKY_API_URL=http://127.0.0.1:5192 pnpm exec vite dev --port 5191
 */
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';

const port = Number(process.env.FIXTURE_PORT ?? 5192);
const origin = `http://127.0.0.1:${port}`;
/** The kit's fixture sites (`@atmo-dev/kit/page/fixtures`). */
const root = `${dirname(dirname(createRequire(import.meta.url).resolve('@atmo-dev/kit/page/fixtures/bento/bundle.json')))}/`;

interface Bundle {
	did: string;
	handle: string;
	dir: string;
	blobs?: Record<string, string>;
	records: { uri: string; value: Record<string, unknown> }[];
}
const bundles: Bundle[] = ['bento', 'linktree', 'sections', 'multipage'].map((name) => ({
	...JSON.parse(readFileSync(`${root}${name}/bundle.json`, 'utf8')),
	dir: `${root}${name}/`
}));
const FIXTURE_CID = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm';
const byDid = (did: string) => bundles.find((bundle) => bundle.did === did);
/** A 1×1 grey PNG, for CDN images that are not fixture blobs. */
const GREY = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGO4BwAAzADLmNbsLwAAAABJRU5ErkJggg==',
	'base64'
);

createServer((request, response) => {
	const url = new URL(request.url ?? '/', origin);
	const param = (name: string) => url.searchParams.get(name) ?? '';
	const send = (status: number, body: unknown) => {
		response.writeHead(status, {
			'content-type': 'application/json',
			'access-control-allow-origin': '*'
		});
		response.end(JSON.stringify(body));
	};
	const repo = byDid(param('repo') || param('did') || param('actor'));
	const prefix = `at://${param('repo')}/${param('collection')}/`;

	const plc = byDid(decodeURIComponent(url.pathname.slice(1)));
	if (plc) {
		return send(200, {
			'@context': ['https://www.w3.org/ns/did/v1'],
			id: plc.did,
			alsoKnownAs: [`at://${plc.handle}`],
			service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: origin }]
		});
	}
	// The image CDN (`PUBLIC_CDN_URL`): a fixture's blob, or a grey square for any other image.
	const cdn = /^\/img\/[^/]+\/plain\/([^/]+)\/([a-z0-9]+)(@\w+)?$/.exec(url.pathname);
	if (cdn) {
		const owner = byDid(decodeURIComponent(cdn[1]));
		const file = owner?.blobs?.[cdn[2]];
		response.writeHead(200, { 'content-type': 'image/png', 'access-control-allow-origin': '*' });
		return response.end(file ? readFileSync(owner.dir + file) : GREY);
	}
	switch (url.pathname) {
		case '/xrpc/com.atproto.identity.resolveHandle': {
			const found = bundles.find((bundle) => bundle.handle === param('handle'));
			return found ? send(200, { did: found.did }) : send(400, { error: 'InvalidRequest' });
		}
		case '/xrpc/app.bsky.actor.getProfile': {
			if (!repo) return send(400, { error: 'InvalidRequest', message: 'Profile not found' });
			const profile = repo.records.find((r) => r.uri.endsWith('/app.bsky.actor.profile/self'));
			return send(200, {
				did: repo.did,
				handle: repo.handle,
				displayName: profile?.value.displayName,
				description: profile?.value.description
			});
		}
		case '/xrpc/com.atproto.repo.describeRepo':
			return repo
				? send(200, { did: repo.did, handle: repo.handle, collections: [], handleIsCorrect: true })
				: send(400, { error: 'RepoNotFound' });
		case '/xrpc/com.atproto.repo.getRecord': {
			const record = repo?.records.find((entry) => entry.uri === prefix + param('rkey'));
			return record ? send(200, record) : send(400, { error: 'RecordNotFound' });
		}
		case '/xrpc/com.atproto.repo.listRecords':
			return send(200, {
				// A real PDS always sends a CID; the bundles have none, so a placeholder stands in.
				records: (repo?.records ?? [])
					.filter((entry) => entry.uri.startsWith(prefix))
					.map((entry) => ({ cid: FIXTURE_CID, ...entry }))
			});
		case '/xrpc/com.atproto.sync.getBlob': {
			const file = repo?.blobs?.[param('cid')];
			if (!repo || !file) return send(400, { error: 'BlobNotFound' });
			response.writeHead(200, { 'content-type': 'image/png', 'access-control-allow-origin': '*' });
			return response.end(readFileSync(repo.dir + file));
		}
	}
	send(404, { error: 'NotFound' });
}).listen(port, '127.0.0.1', () => {
	console.log(`fixture network on ${origin}: ${bundles.map((b) => b.handle).join(', ')}`);
});
