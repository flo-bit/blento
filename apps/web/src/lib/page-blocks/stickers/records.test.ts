import { describe, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import { StickerPicker } from '@atmo-dev/kit/stickers';
import { stickerMaterialRecipes } from '@atmo-dev/kit/stickers-data';
import { FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { ITEM, option, pin, resolvePin, library } from './records.ts';
const owner = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const uri = `at://${owner}/${ITEM}/star`;
const blob = (id: string) => ({
	$type: 'blob',
	mimeType: 'image/png',
	size: 1024,
	ref: { $link: `bafkrei${id.repeat(52)}` }
});
const record = {
	uri,
	cid: `bafyrei${'b'.repeat(52)}`,
	value: {
		$type: ITEM,
		name: ':star:',
		alt: 'Gold star',
		stickerFormats: { $type: `${ITEM}#stickerFormats_v0`, png_512: blob('a') },
		formats: { $type: `${ITEM}#formats_v1`, png_128: blob('b') }
	}
};
const preview = (did: string, id: string) => `https://example.org/${did}/${id}`;

describe('Public sticker references', () => {
	it('only resolves a matching record and blob, without copying media', async () => {
		const entry = option(record, preview)!;
		expect(entry.previewUrl).toBe(preview(owner, blob('b').ref.$link));
		const ref = pin({ ...entry, rendition: entry.sticker })!;
		expect(ref).not.toHaveProperty('previewUrl');
		expect(await resolvePin(ref, async () => record, preview)).toEqual({
			src: preview(owner, blob('a').ref.$link),
			material: 'Matte'
		});
		// The creator's published material comes along with the verified artwork.
		const gold = { ...record, value: { ...record.value, material: stickerMaterialRecipes.Gold } };
		expect(await resolvePin(ref, async () => gold, preview)).toMatchObject({ material: 'Gold' });
		expect(
			await resolvePin(ref, async () => ({ ...record, cid: `bafyrei${'d'.repeat(52)}` }), preview)
		).toBeUndefined();
		expect(await resolvePin(ref, async () => null, preview)).toBeUndefined();
		expect(
			await resolvePin(
				{ ...ref, rendition: { cid: blob('e').ref.$link, mime: 'image/png' } },
				async () => record,
				preview
			)
		).toBeUndefined();
		expect(pin({ ...ref, uri: uri.replace(owner, 'example.org') })).toBeUndefined();
	});
	it('rejects unsafe records, and permits inline-only artwork', () => {
		for (const patch of [
			{ adultOnly: true },
			{ formats: { $type: 'unknown', png_128: blob('a') } },
			{
				stickerFormats: { ...record.value.stickerFormats, png_512: { ...blob('a'), size: 600000 } }
			},
			{ labels: { values: [{ val: 'graphic-media' }] } },
			{ copyOf: uri }
		])
			expect(option({ ...record, value: { ...record.value, ...patch } }, preview)).toBeUndefined();
		const inline = option(
			{
				...record,
				value: { ...record.value, stickerFormats: undefined }
			},
			preview
		)!;
		expect(inline.sticker).toBeUndefined();
		expect(inline.inline?.cid).toBe(blob('b').ref.$link);
	});
	it('reads created and saved packs through the page host, deduplicating membership', async () => {
		const repo = new FakeRepo(owner).host().repo;
		const pack = `at://${owner}/blue.moji.packs.pack/book`;
		const other = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
		const savedUri = uri.replace(owner, other);
		const member = {
			uri: `at://${owner}/blue.moji.packs.packitem/entry`,
			cid: record.cid,
			value: { pack, subject: savedUri }
		};
		vi.spyOn(repo, 'listRecords').mockImplementation(async (_did, nsid) =>
			nsid === ITEM
				? [record]
				: nsid.endsWith('.pack')
					? [{ uri: pack, cid: record.cid, value: { pinkAtmoSaved: true } }]
					: [member, member]
		);
		const get = vi.spyOn(repo, 'getRecord').mockResolvedValue({ ...record, uri: savedUri });
		const provider = library(owner, repo, preview);
		const query = { query: 'Gold', signal: new AbortController().signal };
		expect((await provider({ ...query, source: 'saved' })).items).toHaveLength(1);
		expect((await provider({ ...query, source: 'saved', query: 'silver' })).items).toEqual([]);
		expect((await provider({ ...query, source: 'created' })).items).toHaveLength(1);
		expect(get).toHaveBeenCalledTimes(1);
		expect(get).toHaveBeenCalledWith(other, ITEM, 'star');
	});
	it('renders the Kit picker without contacting a repo on the server', () => {
		const provider = vi.fn();
		const { body } = render(StickerPicker, {
			props: { sources: ['created', 'saved'], provider, onupload: () => {}, onselect: () => {} }
		});
		expect(provider).not.toHaveBeenCalled();
		expect(body).toContain('Upload sticker');
		expect(body).toContain('Search stickers');
	});
});
