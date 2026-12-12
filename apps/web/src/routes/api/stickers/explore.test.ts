import { afterEach, expect, it, vi } from 'vitest';
import { GET } from './+server.ts';
import { ITEM } from '#lib/page-blocks/stickers/records.ts';

vi.mock('$app/env', () => ({ dev: true }));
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
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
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
	const fetch = vi
		.fn()
		.mockResolvedValue(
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
		{ credentials: 'omit', redirect: 'error', signal: expect.any(AbortSignal) }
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
