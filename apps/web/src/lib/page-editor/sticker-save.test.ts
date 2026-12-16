import { expect, it } from 'vitest';
import { collectBlobs } from '@atcute/lexicons/interfaces';
import { blankDocument, FakeRepo, type PageDocument } from '@atmo-dev/kit/page-editor/core';
import type { PageHost, PageNode } from '@atmo-dev/kit/page';
import { openEditor } from './document.ts';
import { EditorState } from './editor.svelte.ts';
import { addSticker, setSticker } from './stickers.ts';
import { readSticker } from '../page/stickers.ts';
import { pin, upgradePins } from '../page/sticker-pin.ts';
import { ITEM, resolvePin } from '../page-blocks/stickers/records.ts';
import { readScene } from '../page-blocks/studio/scene.ts';
import { blockOptions } from '../page/blocks.ts';

const owner = 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa';
const artist = 'did:plc:bbbbbbbbbbbbbbbbbbbbbbbb';
const uri = `at://${artist}/${ITEM}/sun`;
const art = 'bafkreignyc7xfkbjmwvj7tah3oyq6oxkdr45ffxluptter6ghycnr56rri';
const item = {
	uri,
	cid: `bafyrei${'a'.repeat(52)}`,
	value: {
		$type: ITEM,
		name: ':sun:',
		alt: 'Golden sun',
		formats: {
			$type: `${ITEM}#formats_v1`,
			png_128: { $type: 'blob', mimeType: 'image/png', size: 1024, ref: { $link: art } }
		}
	}
};
// What Kit's picker hands over, and what pages stored before the fix: a legacy blob shape.
const selection = { uri, cid: item.cid, name: ':sun:', alt: 'Golden sun' };
const old = { ...selection, rendition: { cid: art, mimeType: 'image/png' } };
const pose = { x: 400, y: 300, size: 100, angle: 0 };

/** A FakeRepo whose writes are refused the way a PDS refuses them (`prepare.ts`). */
function pds() {
	const repo = new FakeRepo(owner);
	const host = repo.host();
	const put = host.repo.putRecord!.bind(host.repo);
	const refused: string[] = [];
	const guarded: PageHost = {
		...host,
		repo: {
			...host.repo,
			async putRecord(input) {
				for (const blob of collectBlobs(input.record, { allowLegacy: true }))
					if (blob.size === -1) {
						refused.push(blob.cid);
						throw new Error(`Legacy blobs are not allowed (${blob.cid})`);
					}
				return put(input);
			}
		}
	};
	return { repo, host: guarded, refused };
}
const page = (repo: FakeRepo, rkey: string) =>
	repo.records.get(`page.atmo.page/${rkey}`)!.value as { sections: PageNode[] };

it('saves a picked sticker as a valid record that reloads and still resolves its artwork', async () => {
	const { repo, host, refused } = pds();
	const blank = blankDocument(owner, '3lcqwrgw7yy22');
	const ed = new EditorState(openEditor(host, blank), async () => blank);
	ed.start('links');
	const id = addSticker(ed, pin(old)!, 220)!;
	await ed.core.refreshWritable();
	expect((await ed.core.save()).error).toBeFalsy();
	expect(refused).toEqual([]);
	const stored = page(repo, ed.open);
	expect(collectBlobs(stored, { allowLegacy: true })).toEqual([]);
	const node = stored.sections.find((n) => n.id === id)!;
	expect(node.style).toMatchObject({
		sticker: { ref: { ...selection, rendition: { cid: art, mime: 'image/png' } } }
	});
	// Reload: read the record back and resolve the original artwork.
	const ref = readSticker(node)!.ref!;
	expect(ref).toEqual(pin(old));
	const preview = (did: string, cid: string) => `https://cdn.test/${did}/${cid}`;
	expect(await resolvePin(ref, async () => item, preview)).toEqual({
		src: preview(artist, art),
		material: 'Matte'
	});
});

it('resaves a page with stickers in the old shape, keeping every sticker and field', async () => {
	const { repo, host, refused } = pds();
	const blank = blankDocument(owner, '3lcqwrgw7yy22');
	const rkey = blank.pages[0].rkey;
	const sticker = {
		id: 'decor',
		kind: 'leaf',
		preset: 'page-sticker',
		content: { $type: 'page.atmo.content#link', uri, title: 'Golden sun' },
		style: { sticker: { wide: { ...pose, custom: 'kept' }, ref: { ...old, extra: 1 } } }
	};
	const link = { $type: 'page.atmo.content#link', uri } as const;
	const sheet = {
		id: 'sheet',
		kind: 'container',
		preset: 'stickers',
		layout: { $type: 'page.atmo.layout#flow' },
		style: { block: { pins: [old] } },
		children: [{ id: 'pinned', kind: 'leaf', content: link }]
	};
	const piece = { key: 'p', sheet: 'cover', kind: 'photo', slot: 0, x: 500, y: 500 };
	const collage = {
		id: 'collage',
		kind: 'container',
		preset: 'collage',
		layout: { $type: 'page.atmo.layout#flow' },
		style: { block: { sheets: ['cover'], pieces: [{ ...piece, sticker: old }] } },
		children: [{ id: 'piece', kind: 'leaf', content: link }]
	};
	const value = { ...blank.pages[0].value, sections: [sticker, sheet, collage] };
	// Seeded directly: this is what a PDS without the check (or an older app) left behind.
	const cid = repo.seed('page.atmo.page', rkey, value as never);
	const siteCid = repo.seed('page.atmo.site', 'self', blank.site.value as never);
	const doc: PageDocument = {
		...blank,
		origin: 'stored',
		site: { ...blank.site, cid: siteCid },
		pages: [{ ...blank.pages[0], value: structuredClone(value) as never, cid }]
	};
	const ed = new EditorState(openEditor(host, doc), async () => doc);
	await ed.core.refreshWritable();
	expect(ed.core.get().dirty).toBe(false);
	// Every shape still reads before any save.
	expect(readSticker(ed.find('decor')!.node)?.ref).toEqual(pin(old));
	setSticker(ed, 'decor', { ...pose, x: 420 });
	expect((await ed.core.save()).error).toBeFalsy();
	expect(refused).toEqual([]);
	const stored = page(repo, rkey);
	expect(collectBlobs(stored, { allowLegacy: true })).toEqual([]);
	const [decor, savedSheet, savedCollage] = stored.sections;
	expect(decor.style).toEqual({
		sticker: {
			wide: { ...pose, x: 420, custom: 'kept' },
			ref: { ...selection, extra: 1, rendition: { cid: art, mime: 'image/png' } }
		}
	});
	expect(readSticker(decor)?.ref).toEqual(pin(old));
	expect(blockOptions(savedSheet).pins).toEqual([pin(old)]);
	expect(readScene(blockOptions(savedCollage)).pieces).toMatchObject([
		{ ...piece, sticker: pin(old) }
	]);
	expect(savedSheet.children).toEqual(sheet.children);
	expect(savedCollage.children).toEqual(collage.children);
});

it('only rewrites the old rendition shape', () => {
	const record = { sections: [{ id: 'x', style: { sticker: { ref: pin(old) } } }] };
	expect(upgradePins(record)).toBe(record);
	const legacy = { sections: [{ id: 'x', style: { sticker: { ref: old } } }] };
	const upgraded = upgradePins(legacy);
	expect(upgraded).toEqual(record);
	expect(legacy.sections[0].style.sticker.ref).toBe(old);
	// A real blob ref or an unrelated `{ cid, mimeType }` elsewhere is left alone.
	const other = { sections: [{ id: 'y', style: { image: { cid: art, mimeType: 'image/png' } } }] };
	expect(upgradePins(other)).toBe(other);
});
