import { origin, simulation } from '../options.mjs';
import { serve } from '../server.mjs';
import { collect, validActor } from './reader.mjs';

if (!simulation) throw Error('Use pnpm dev:simulate');
let busy = false;
serve(async (req, res) => {
	if (
		req.method !== 'POST' ||
		req.url !== '/snapshot' ||
		req.headers.origin !== origin ||
		req.headers['sec-fetch-site'] !== 'same-origin' ||
		req.headers['x-simulation'] !== 'snapshot' ||
		req.headers['content-length'] !== '0' ||
		req.headers.cookie ||
		req.headers.authorization
	)
		return res.writeHead(403).end();
	const actor = req.headers['x-actor'];
	if (!validActor(actor)) return res.writeHead(400).end();
	if (busy) return res.writeHead(429).end();
	busy = true;
	const cancel = new AbortController();
	res.once('close', () => cancel.abort());
	try {
		const result = await collect(actor, cancel.signal);
		res
			.writeHead(200, {
				'content-type': 'application/json',
				'cache-control': 'no-store',
				'x-content-type-options': 'nosniff'
			})
			.end(JSON.stringify(result));
	} catch {
		res.writeHead(502).end();
	} finally {
		busy = false;
	}
});
