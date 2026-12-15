import type { D1Database } from '@cloudflare/workers-types';
import { resultFrom, placeQuery, type Place } from '#lib/page/cards/atlas/location.ts';
import { json } from '@sveltejs/kit';

// One atomic reservation on the primary shared by all atmo.page isolates and users.
// This existing table stores only an integer deadline, never a search, result or IP.
// Unix seconds truncate: add two full ticks *after* the response for at least 1s
// between requests. A crashed caller leaves its longer reservation in place.
export async function reserve(db: D1Database) {
	const lease = await db
		.prepare(
			`INSERT INTO render_state (key,value) VALUES ('geocoding',unixepoch()+30)
 ON CONFLICT(key) DO UPDATE SET value=excluded.value WHERE value<=unixepoch() RETURNING value`
		)
		.first<number>('value');
	if (lease === null) return;
	return async (seconds: number) => {
		await db
			.prepare(`UPDATE render_state SET value=unixepoch()+? WHERE key='geocoding' AND value=?`)
			.bind(seconds + 1, lease)
			.run();
	};
}

async function boundedJSON(message: Request | Response, limit: number) {
	if (!message.body || Number(message.headers.get('content-length')) > limit) return;
	const reader = message.body.getReader();
	const bytes = new Uint8Array(limit);
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		if (size + value.length > limit) {
			await reader.cancel();
			return;
		}
		bytes.set(value, size);
		size += value.length;
	}
	return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, size)));
}
function reply(status: number, place?: Place | null, retry?: number) {
	return json(
		{ place },
		{
			status,
			headers: {
				'cache-control': 'private, no-store',
				...(retry ? { 'retry-after': String(retry) } : {})
			}
		}
	);
}

// A small, short-lived memory cache also covers misses. No KV, D1 or HTTP cache of queries.
export function geocoder() {
	const cache = new Map<string, { place: Place | null; until: number }>();
	const attempts = new Map<string, { count: number; until: number }>();
	let localUntil = 0;
	return async (request: Request, client: string, db: D1Database | undefined, loopback = false) => {
		const url = new URL(request.url);
		if (request.headers.get('origin') !== url.origin) return reply(403);
		if (url.search || request.headers.get('content-type')?.split(';')[0] !== 'application/json')
			return reply(400);
		const now = Date.now();
		for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
		const budget = attempts.get(client) ?? { count: 0, until: now + 60_000 };
		if (++budget.count > 8 || (!attempts.has(client) && attempts.size >= 1024))
			return reply(429, undefined, 60);
		attempts.set(client, budget);
		const input = await boundedJSON(request, 1024).catch(() => undefined);
		const query = placeQuery(input?.q);
		if (!query) return reply(400);
		const key = query.toLowerCase();
		for (const [k, v] of cache) if (v.until <= now) cache.delete(k);
		const hit = cache.get(key);
		if (hit) return reply(200, hit.place);
		if (!db && !loopback) return reply(503);
		if (localUntil > Date.now())
			return reply(429, undefined, Math.ceil((localUntil - Date.now()) / 1000));
		let cooldown = 1;
		try {
			const started = Date.now();
			// The single-process development server has no production bindings. Never
			// substitute its process-local clock for the shared gate on a public Worker.
			const release = db ? await reserve(db) : async () => {};
			if (!release) return reply(429, undefined, 2);
			if (Date.now() - started > 10_000) return reply(503);
			localUntil = Date.now() + 30_000;
			try {
				const params = new URLSearchParams({ q: query, format: 'jsonv2', limit: '1' });
				const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`, {
					headers: {
						'User-Agent':
							'atmo.page/1.0 (https://atmo.page/imprint; contact: flobit.dev@gmail.com)',
						Accept: 'application/json'
					},
					signal: AbortSignal.timeout(7000),
					// Workers at our compatibility date reject 'error'. Reject 3xx via !response.ok below.
					redirect: 'manual'
				});
				if (response.status === 429 || response.status === 503 || response.status === 403) {
					const retry = response.headers.get('retry-after');
					const wait =
						retry && /^\d+$/.test(retry)
							? Number(retry)
							: Math.ceil((Date.parse(retry ?? '') - Date.now()) / 1000);
					cooldown = Math.max(60, Number.isSafeInteger(wait) ? wait : 0);
					return reply(response.status === 429 ? 429 : 503, undefined, cooldown);
				}
				if (!response.ok) return reply(502);
				const rows = await boundedJSON(response, 65536);
				if (!Array.isArray(rows)) return reply(502);
				const place = rows.length ? resultFrom(rows[0]) : null;
				if (place === undefined) return reply(502);
				if (cache.size >= 128) cache.delete(cache.keys().next().value!);
				cache.set(key, { place, until: Date.now() + 600_000 });
				return reply(200, place);
			} finally {
				localUntil = Date.now() + cooldown * 1000;
				await release(cooldown);
			}
		} catch {
			return reply(503);
		}
	};
}
