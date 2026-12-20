import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import type { GenericSchema } from 'valibot';
import { previewShareCards } from './preview.remote.ts';
import starters from './starter-images.json';
import { localAssets } from './local-assets.ts';
import { shareCard } from './share.ts';
import { renderShareCard } from './render.ts';

const owner = 'did:example:owner';
const assets = vi.hoisted(() => ({ fetch: vi.fn() }));
vi.mock('$app/server', async () => {
	const v = await import('valibot');
	return {
		getRequestEvent: () => ({ locals: { did: owner } }),
		command: (schema: GenericSchema, handler: (input: unknown) => unknown) =>
			Object.assign(async (input: unknown) => handler(v.parse(schema, input)), {
				__: { type: 'command' }
			})
	};
});
vi.mock('#lib/server/platform.ts', () => ({ getPlatform: () => ({ env: { ASSETS: assets } }) }));
vi.mock('#lib/atmo/view.server.ts', () => ({
	loadIdentity: async () => ({ profile: { handle: 'mina.example' }, records: [] })
}));

it('checks the editor DID, then draws a single automatic card using only app assets', async () => {
	const site = { name: 'Blue Hour' };
	const page = {
		sections: Object.keys(starters)
			.slice(0, 3)
			.map((cid) => ({
				content: {
					$type: 'page.atmo.content#image',
					image: { $type: 'blob', mimeType: 'image/webp', ref: { $link: cid } }
				}
			}))
	};
	const request = { site, page, single: true, did: owner };
	await expect(previewShareCards({ ...request, did: 'did:example:another' })).rejects.toMatchObject(
		{ status: 403 }
	);
	expect(assets.fetch).not.toHaveBeenCalled();
	const local = localAssets((cid) =>
		readFileSync(`static${starters[cid as keyof typeof starters]}`)
	);
	assets.fetch.mockImplementation(async (url: URL) => {
		if (url.origin !== 'https://assets.local') throw Error('Not local');
		if (url.pathname.endsWith('.webp')) return new Response(readFileSync(`static${url.pathname}`));
		const font = await local.font(
			url.pathname.includes('NotoSans') ? 'noto-sans' : 'geist',
			url.pathname.includes('Bold') ? 700 : 400
		);
		return new Response(font instanceof ArrayBuffer ? font : Uint8Array.from(font));
	});
	const result = await previewShareCards(request);
	expect(result.auto).toBe('gallery');
	expect(result.images).toHaveLength(1);
	const card = shareCard({ site, page, handle: 'mina.example' });
	const jpeg = await renderShareCard(card, local);
	expect(result.images[0].src).toBe(
		'data:image/jpeg;base64,' + Buffer.from(jpeg).toString('base64')
	);
});
