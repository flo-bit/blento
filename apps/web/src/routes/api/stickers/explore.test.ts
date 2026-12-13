import { afterEach, expect, it, vi } from 'vitest';
import { GET } from './+server.ts';
import { ITEM } from '#lib/page-blocks/stickers/records.ts';

const mode = vi.hoisted(() => ({ dev: true }));
vi.mock('$app/env', () => mode);
const url = new URL('http://127.0.0.1/api/stickers?q=stars&start=30&pack=ignored');
const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const blob = {
	$type: 'blob',
	ref: { $link: `bafkrei${'a'.repeat(52)}` },
	mimeType: 'image/png',
	size: 1024
};
const item = {
	did,
	rkey: 'star',
	uri: `at://${did}/${ITEM}/star`,
	cid: `bafyrei${'b'.repeat(52)}`,
	name: 'Star',
	alt: 'Gold star',
	renditions: { sticker: blob },
	previewUrl: 'https://untrusted.invalid'
};

afterEach(() => {
	mode.dev = true;
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
});

it('uses only anonymous Explore through the atmo.page service binding and rejects redirects', async () => {
	mode.dev = false;
	const fetch = vi
		.fn()
		.mockResolvedValueOnce(Response.json({ items: [item], next: 60 }))
		.mockResolvedValueOnce(Response.redirect('https://untrusted.invalid'));
	const platform = { env: { STICKER_CATALOG: { fetch } } } as unknown as App.Platform;
	const request = { url: new URL('/api/stickers' + url.search, 'https://atmo.page'), platform };
	expect(await (await GET(request)).json()).toMatchObject({
		items: [
			{
				uri: item.uri,
				previewUrl: `https://cdn.bsky.app/img/feed_thumbnail/plain/${did}/${blob.ref.$link}@webp`
			}
		],
		cursor: '60'
	});
	expect(fetch).toHaveBeenCalledWith('https://stickers.atmo.pink/api/explore?q=stars&start=30', {
		redirect: 'manual',
		signal: expect.any(AbortSignal)
	});
	expect((await GET(request)).status).toBe(503);
	expect(await (await GET({ url, platform })).json()).toEqual({ items: [] });
	expect(fetch).toHaveBeenCalledTimes(2);
});

it('never contacts production when the local catalog is disabled', async () => {
	vi.stubEnv('VITE_LOCAL_STICKERS', 'false');
	const fetch = vi.fn();
	vi.stubGlobal('fetch', fetch);
	expect(await (await GET({ url })).json()).toEqual({ items: [] });
	expect(fetch).not.toHaveBeenCalled();
});

it('reads only anonymous Explore pages, checks identities and blobs and rebuilds previews', async () => {
	vi.stubEnv('VITE_LOCAL_STICKERS', 'true');
	const fetch = vi.fn().mockResolvedValue(
		Response.json({
			items: [
				item,
				null,
				{ ...item, did: 'did:web:example.org' },
				{ ...item, cid: 'broken' },
				{ ...item, copyOf: item.uri },
				{ ...item, labels: {} },
				{ ...item, renditions: { inline: { ...blob, size: 200000 } } },
				{ ...item, renditions: { sticker: { ...blob, mimeType: 'image/svg+xml' } } }
			],
			next: 60,
			hearts: [item.uri]
		})
	);
	vi.stubGlobal('fetch', fetch);
	const result = await GET({ url });
	expect(fetch).toHaveBeenCalledWith(
		new URL('http://127.0.0.1:5328/api/explore?q=stars&start=30'),
		{ credentials: 'omit', redirect: 'manual', signal: expect.any(AbortSignal) }
	);
	expect(await result.json()).toEqual({
		cursor: '60',
		items: [
			{
				uri: item.uri,
				cid: item.cid,
				name: item.name,
				alt: item.alt,
				sticker: { cid: blob.ref.$link, mimeType: blob.mimeType },
				previewUrl: `http://127.0.0.1:5328/sticker/${encodeURIComponent(did)}/star/sticker`
			}
		]
	});
});
