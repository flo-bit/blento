/**
 * A read-only stand-in for the network, so today's app renders real sites without touching one:
 * PLC directory, PDS, the Bluesky profile query and the image CDN, all from the local snapshot of
 * public records. Images are generated placeholders (the snapshot holds no blobs).
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';

export const SNAPSHOT =
	process.env.BLENTO_SNAPSHOT ??
	'/Users/florian/1-projects/11-atproto/01-blento/planning/card-usage/snapshot';

interface Entry {
	uri: string;
	cid?: string;
	value: Record<string, unknown>;
}

export function records(did: string, collection: string): Entry[] {
	const file = `${SNAPSHOT}/repos/${did}/${collection}.json`;
	if (!/^did:[a-z]+:[a-zA-Z0-9._:%-]+$/.test(did) || !/^[a-zA-Z0-9.-]+$/.test(collection))
		return [];
	if (!existsSync(file)) return [];
	return (JSON.parse(readFileSync(file, 'utf8')).records ?? []) as Entry[];
}

export function handleOf(did: string): string {
	const file = `${SNAPSHOT}/repos/${did}/did.json`;
	const handle = existsSync(file) && /"at:\/\/([^"]+)"/.exec(readFileSync(file, 'utf8'))?.[1];
	return handle || 'handle.invalid';
}

/** A soft two-colour picture, the same for the same CID. */
export function placeholder(cid: string): string {
	const hash = createHash('sha256').update(cid).digest();
	const hue = (hash[0] * 360) / 255;
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" preserveAspectRatio="none"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 60% 70%)"/><stop offset="1" stop-color="hsl(${(hue + 60) % 360} 60% 45%)"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/><circle cx="${100 + hash[1]}" cy="${100 + hash[2] / 2}" r="${50 + hash[3] / 4}" fill="#fff" fill-opacity=".25"/></svg>`;
}

export const cdnUrl = (origin: string, did: string, cid: string) =>
	`${origin}/img/feed_thumbnail/plain/${did}/${cid}@webp`;

export function network(port: number): Promise<Server> {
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
		const path = decodeURIComponent(url.pathname);
		if (path.startsWith('/img/') || path === '/xrpc/com.atproto.sync.getBlob') {
			response.writeHead(200, {
				'content-type': 'image/svg+xml',
				'access-control-allow-origin': '*',
				'cache-control': 'max-age=3600'
			});
			return response.end(placeholder(param('cid') || path.split('/').pop()!.split('@')[0]));
		}
		if (path.startsWith('/did:')) {
			const did = path.slice(1);
			return send(200, {
				id: did,
				alsoKnownAs: [`at://${handleOf(did)}`],
				service: [
					{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: origin }
				]
			});
		}
		const repo = param('repo');
		switch (path) {
			case '/xrpc/com.atproto.repo.describeRepo':
				return send(200, {
					did: repo,
					handle: handleOf(repo),
					collections: [],
					handleIsCorrect: true
				});
			case '/xrpc/com.atproto.repo.listRecords': {
				const all = records(repo, param('collection'));
				const start = Number(param('cursor') || 0);
				const limit = Number(param('limit') || 50);
				const page = all.slice(start, start + limit);
				return send(200, {
					records: page.map((entry) => ({ cid: 'bafyreiaaaa', ...entry })),
					...(start + limit < all.length ? { cursor: String(start + limit) } : {})
				});
			}
			case '/xrpc/com.atproto.repo.getRecord': {
				const uri = `at://${repo}/${param('collection')}/${param('rkey')}`;
				const record = records(repo, param('collection')).find((entry) => entry.uri === uri);
				return record
					? send(200, { cid: 'bafyreiaaaa', ...record })
					: send(400, { error: 'RecordNotFound', message: 'Record not found' });
			}
			case '/xrpc/app.bsky.actor.getProfile': {
				const did = param('actor');
				const profile = records(did, 'app.bsky.actor.profile')[0]?.value ?? {};
				const avatar = (profile.avatar as { ref?: { $link?: string } })?.ref?.$link;
				return send(200, {
					did,
					handle: handleOf(did),
					displayName: profile.displayName,
					description: profile.description,
					...(avatar ? { avatar: `${origin}/img/avatar/plain/${did}/${avatar}@jpeg` } : {})
				});
			}
			default:
				return send(400, { error: 'MethodNotImplemented', message: path });
		}
	});
	return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

if (process.argv[1]?.endsWith('network.ts')) {
	const port = Number(process.argv[2] ?? 5632);
	await network(port);
	console.log(`network on http://127.0.0.1:${port}`);
}
