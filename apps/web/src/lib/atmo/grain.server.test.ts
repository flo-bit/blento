import { expect, it, vi } from 'vitest';
import { depRecorder, type ResolveContext } from '@blento/sources';
import { grainAddress } from '#lib/page/cards/grain/grain.ts';
import { loadGrain, ownGalleries } from './grain.server.ts';

vi.mock('#lib/atproto/methods.ts', () => ({
	getCDNImageBlobUrl: ({ did }: { did: string }) => `https://cdn.example/${did}/image`
}));
const ownerDid = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const foreign = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
const gallery = `at://${ownerDid}/social.grain.gallery/album`;
const photo = (n: number) => `at://${ownerDid}/social.grain.photo/${n}`;
const cid = 'bafyreie5737gdxlw5i64vzichcalba3z2v5n6icifvx5xytvske7mr3hpm';
function fixture(count: number) {
	const members = Array.from({ length: count }, (_, i) => ({
		gallery,
		item: photo(i),
		position: count - i
	}));
	const fetch = vi.fn(async () => {
		throw Error('Offline only');
	});
	const deps = depRecorder();
	const ctx: ResolveContext = {
		ownerDid,
		fetch,
		deps,
		known: {
			collections: [
				{
					repo: ownerDid,
					collection: 'social.grain.gallery',
					records: [
						{
							uri: gallery,
							value: { $type: 'social.grain.gallery', title: 'Trip', privateField: 'omit' }
						}
					]
				},
				{
					repo: ownerDid,
					collection: 'social.grain.gallery.item',
					records: members.map((m, i) => ({
						uri: `at://${ownerDid}/social.grain.gallery.item/${i}`,
						value: { $type: 'social.grain.gallery.item', ...m }
					}))
				},
				{
					repo: ownerDid,
					collection: 'social.grain.photo',
					records: members.map((m, i) => ({
						uri: m.item,
						value: {
							$type: 'social.grain.photo',
							alt: `Photo ${i}`,
							photo: { $type: 'blob', ref: { $link: cid } },
							aspectRatio: { width: 3, height: 2 },
							privateField: 'omit'
						}
					}))
				}
			]
		}
	};
	return { ctx, fetch, deps };
}

it('only accepts complete Grain pointers and canonicalizes handles, never record keys', () => {
	expect(
		grainAddress('https://grain.social/profile/ALICE.example/gallery/K.12?share=1')?.galleryUri
	).toBe('at://alice.example/social.grain.gallery/K.12');
	expect(grainAddress(gallery)?.galleryUri).toBe(gallery);
	for (const input of [
		'https://notgrain.social/profile/alice.example/gallery/a',
		'https://grain.social/profile/alice.example/gallery/a/b',
		'at://alice.example/social.grain.photo/a',
		'at://alice.example/social.grain.gallery/..',
		'at://alice.example/social.grain.gallery/a?b',
		'https://grain.social/profile/a%2Fb/gallery/g'
	])
		expect(grainAddress(input)).toBeUndefined();
});

it('offers only owner titles and canonical links, and loads only ordered, explicit, same-repo members', async () => {
	const { ctx, fetch, deps } = fixture(5);
	const records = ctx.known!.collections![1].records;
	Object.assign(records[0].value as object, { gallery: gallery + '-other' });
	Object.assign(records[1].value as object, { item: photo(1).replace(ownerDid, foreign) });
	Object.assign(records[2].value as object, {
		item: photo(2).replace('social.grain.photo', 'app.example.private')
	});
	expect(await ownGalleries(ctx)).toEqual([{ ...grainAddress(gallery), name: 'Trip' }]);
	const result = await loadGrain(gallery, ctx);
	expect(result?.photos.map((p) => p.alt)).toEqual(['Photo 4', 'Photo 3']);
	expect(result?.photos[0].ratio).toBe(1.5);
	expect(result?.partial).toBe(true);
	expect(JSON.stringify(result)).not.toContain('omit');
	expect(fetch).not.toHaveBeenCalled();
	expect(deps.list().map((d) => d.dep)).toEqual(
		expect.arrayContaining([
			expect.objectContaining({ collection: 'social.grain.gallery.item' }),
			expect.objectContaining({ collection: 'social.grain.photo', rkey: '4' })
		])
	);
});

it('distinguishes empty from unavailable and caps photo reads', async () => {
	const { ctx, deps } = fixture(19);
	expect(await loadGrain(gallery, ctx)).toMatchObject({ partial: true, photos: { length: 12 } });
	expect(
		deps
			.list()
			.filter(({ dep }) => dep.kind === 'records' && dep.collection === 'social.grain.photo')
	).toHaveLength(12);
	expect(await loadGrain(gallery, fixture(0).ctx)).toMatchObject({ partial: false, photos: [] });
	expect(await loadGrain(gallery + '-missing', ctx)).toBeUndefined();
});
