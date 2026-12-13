import { expect, it, vi } from 'vitest';
import type { GenericSchema } from 'valibot';
import { myGalleries } from './grain.remote.ts';

const locals = vi.hoisted(() => ({ did: '' }));
vi.mock('$app/server', async () => {
	const v = await import('valibot');
	return {
		getRequestEvent: () => ({ locals }),
		command: (schema: GenericSchema, handler: (input: unknown) => unknown) =>
			Object.assign(async (input: unknown) => handler(v.parse(schema, input)), {
				__: { type: 'command' }
			})
	};
});
vi.mock('$app/env/public', () => ({
	PUBLIC_EDITOR: 'v3',
	PUBLIC_ATMO_WRITE: '0',
	PUBLIC_ATMO_WRITE_DIDS: 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa'
}));
vi.mock('#lib/server/platform.ts', () => ({ getPlatform: () => undefined }));
vi.mock('#lib/atproto/methods.ts', () => ({}));
vi.mock('#lib/atmo/sources.server.ts', () => ({
	sourceContext: ({ did }: { did: string }) => ({
		ownerDid: did,
		fetch: () => {
			throw Error('Offline only');
		},
		known: {
			collections: [
				{
					repo: did,
					collection: 'social.grain.gallery',
					records: [
						{
							uri: `at://${did}/social.grain.gallery/album`,
							value: { $type: 'social.grain.gallery', title: 'Trip' }
						}
					]
				}
			]
		}
	})
}));

it('lists only the current v3 editor owner, never a guest, another account or a switched session', async () => {
	const did = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
	await expect(myGalleries(did)).rejects.toMatchObject({ status: 401 });
	locals.did = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
	await expect(myGalleries(did)).rejects.toMatchObject({ status: 403 });
	await expect(myGalleries(locals.did)).rejects.toMatchObject({ status: 403 });
	locals.did = did;
	await expect(myGalleries(did)).resolves.toEqual([
		{
			name: 'Trip',
			galleryUri: `at://${did}/social.grain.gallery/album`,
			href: `https://grain.social/profile/${did}/gallery/album`
		}
	]);
});
