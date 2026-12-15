import { DatabaseSync } from 'node:sqlite';
import type { D1Database } from '@cloudflare/workers-types';
import { afterEach, expect, it, vi } from 'vitest';
import { RENDER_SCHEMA } from '#lib/atmo/store/schema.ts';
import { geocoder } from './search.server.ts';

const origin = 'https://atmo.page';
const request = (q: unknown = 'Berlin', from = origin) =>
	new Request(`${origin}/api/geocoding`, {
		method: 'POST',
		headers: { origin: from, 'content-type': 'application/json' },
		body: JSON.stringify({ q })
	});
const city = {
	lat: '52.517',
	lon: '13.39',
	display_name: 'Berlin, Germany',
	addresstype: 'city',
	unneeded: 'removed'
};
afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

it('bounds anonymous submissions and refuses cross-site, oversized and invalid queries without upstream traffic', async () => {
	const upstream = vi.fn();
	vi.stubGlobal('fetch', upstream);
	const search = geocoder();
	for (const q of [
		' ',
		null,
		{},
		'x',
		'a\nb',
		'x'.repeat(121),
		'x'.repeat(2000),
		'a@b.org',
		'https://example.org'
	])
		expect((await search(request(q), String(q), undefined, true)).status).toBe(400);
	expect(
		(await search(request('Berlin', 'https://elsewhere.test'), 'a', undefined, true)).status
	).toBe(403);
	expect((await search(request(), 'a', undefined)).status).toBe(503);
	expect(
		(
			await search(request(), 'a', {
				prepare: () => {
					throw Error();
				}
			} as unknown as D1Database)
		).status
	).toBe(503);
	expect(upstream).not.toHaveBeenCalled();
});

it('identifies the app, caches normalized successes and misses, and limits bursts even from cache', async () => {
	vi.useFakeTimers();
	const search = geocoder();
	const upstream = vi
		.fn()
		.mockResolvedValueOnce(Response.json([city]))
		.mockResolvedValueOnce(Response.json([]));
	vi.stubGlobal('fetch', upstream);
	const find = (q: string) => search(request(q), 'one', undefined, true);
	const res = await find(' Berlin ');
	expect(res.headers.get('cache-control')).toContain('no-store');
	expect(await res.json()).toEqual({
		place: { name: 'Berlin', label: 'Berlin, Germany', lat: city.lat, lon: city.lon, zoom: 11 }
	});
	expect(upstream.mock.calls[0][0]).toContain('nominatim.openstreetmap.org/search?q=Berlin');
	expect(upstream.mock.calls[0][1].headers['User-Agent']).toContain('atmo.page');
	expect(upstream.mock.calls[0][1].redirect).toBe('manual');
	expect((await find('berlin')).status).toBe(200);
	expect((await find('Missing')).status).toBe(429);
	vi.advanceTimersByTime(1100);
	expect(await (await find('Missing')).json()).toEqual({ place: null });
	for (let i = 0; i < 4; i++) expect((await find('missing')).status).toBe(200);
	expect((await find('Berlin')).status).toBe(429);
	expect(upstream).toHaveBeenCalledTimes(2);
});

it.each([302, 429, 403, 503, 500, 200])(
	'does not turn a provider failure (%i) into an empty result',
	async (status) => {
		const upstream = vi
			.fn()
			.mockResolvedValue(
				Response.json([{ ...city, lat: '999' }], { status, headers: { 'retry-after': '90' } })
			);
		vi.stubGlobal('fetch', upstream);
		const response = await geocoder()(request(), 'a', undefined, true);
		expect(response.status).toBe(
			status === 429 ? 429 : status === 403 || status === 503 ? 503 : 502
		);
		if (status === 429) expect(response.headers.get('retry-after')).toBe('90');
	}
);

it('serializes independent Workers in one D1 row through completion and cooldown without storing searches', async () => {
	const sqlite = new DatabaseSync(':memory:');
	try {
		for (const sql of RENDER_SCHEMA) sqlite.exec(sql);
		let seconds = 100;
		sqlite.function('unixepoch', () => seconds);
		const db = {
			prepare: (query: string) => ({
				first: async (key: string) => sqlite.prepare(query).get()?.[key] ?? null,
				bind: (...values: number[]) => ({ run: async () => sqlite.prepare(query).run(...values) })
			})
		} as unknown as D1Database;
		let finish!: (response: Response) => void;
		const upstream = vi
			.fn()
			.mockImplementationOnce(
				() =>
					new Promise<Response>((resolve) => {
						finish = resolve;
					})
			)
			.mockResolvedValueOnce(Response.json([]));
		vi.stubGlobal('fetch', upstream);
		const first = geocoder()(request(), 'guest', db);
		await vi.waitFor(() => expect(upstream).toHaveBeenCalledTimes(1));
		seconds += 4;
		expect((await geocoder()(request('London'), 'signed-in', db)).status).toBe(429);
		finish(Response.json([city]));
		expect((await first).status).toBe(200);
		expect(sqlite.prepare('SELECT * FROM render_state').all()).toEqual([
			{ key: 'geocoding', value: 106 }
		]);
		seconds++;
		expect((await geocoder()(request('London'), 'signed-in', db)).status).toBe(429);
		seconds++;
		expect((await geocoder()(request('London'), 'signed-in', db)).status).toBe(200);
		expect(upstream).toHaveBeenCalledTimes(2);
	} finally {
		sqlite.close();
	}
});
