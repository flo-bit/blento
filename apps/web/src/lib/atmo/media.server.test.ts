import { expect, it, vi } from 'vitest';
import { loadMedia } from './media.server.ts';
const review = (tmdbId: unknown, creativeWorkType = 'movie') => ({
	value: { creativeWorkType, identifiers: { tmdbId } }
});
const platform = (fetch: typeof globalThis.fetch) =>
	({ env: { TOOLS_MEDIA: { fetch } } }) as App.Platform;
it('resolves only typed media with a single bounded private call independent of the page host', async () => {
	const reviews = [
		review(1),
		review('1'),
		review('1', 'tv_show'),
		review(2, 'book'),
		review('3.5'),
		...Array.from({ length: 15 }, (_, i) => review(i + 3))
	];
	const fetch = vi.fn(async () =>
		Response.json({
			items: [
				{
					creativeWorkType: 'movie',
					tmdbId: 1,
					title: 'Film',
					logo: { url: 'https://example.org/a' },
					backdrop: { url: 'https://image.tmdb.org/t/p/w780/b.jpg' }
				},
				{ creativeWorkType: 'movie', tmdbId: 2, title: 'Unrequested' }
			]
		})
	);
	expect(await loadMedia(reviews, platform(fetch))).toEqual({
		'movie:1': {
			title: 'Film',
			creativeWorkType: 'movie',
			tmdbId: 1,
			genres: [],
			backdrop: { url: 'https://image.tmdb.org/t/p/w780/b.jpg' }
		}
	});
	expect(fetch).toHaveBeenCalledExactlyOnceWith(
		'https://api.atmo.tools/xrpc/tools.atmo.api.getMediaBatch?keys=movie:1,tv_show:1,movie:3,movie:4,movie:5,movie:6,movie:7,movie:8,movie:9,movie:10',
		expect.objectContaining({ redirect: 'manual' })
	);
});
it('has no public fallback on missing binding, invalid ids or provider failure', async () => {
	const fetch = vi.fn(async () => {
		throw new Error('offline');
	});
	expect(await loadMedia([review(1)], undefined)).toEqual({});
	expect(await loadMedia([review(0), review('bad'), review(2, 'song')], platform(fetch))).toEqual(
		{}
	);
	expect(fetch).not.toHaveBeenCalled();
	expect(await loadMedia([review(1)], platform(fetch))).toEqual({});
	expect(fetch).toHaveBeenCalledOnce();
});
