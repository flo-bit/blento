import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { blobCid, FakeRepo } from '@atmo-dev/kit/page-editor/core';
import { EditorState } from './editor.svelte.ts';
import { openEditor } from './document.ts';
import { renderPreviews } from '../og/preview.ts';
import { localAssets } from '../og/local-assets.ts';
import { isPhotoSlot } from '../og/preview-photo.ts';
import { osaka, snapshotField } from '../page/cards/atlas/snapshot.ts';
import { layoutDocument } from '../home/iterations/edit-draft.ts';
import { layoutDefault } from '../home/iterations/preview-choice.ts';
import { media } from '../home/iterations/preview-media.ts';
import { avatar } from '../home/iterations/preview-content.ts';
import { shareCard } from '../og/share.ts';
import starters from '../og/starter-images.json';
import { reviewPage } from './preview-images.ts';

const origin = 'https://atmo.page';
const file = (src: string) => readFileSync(`static${src}`);
afterEach(() => vi.unstubAllGlobals());

it('pins only the bundled starter assets by their real CIDs', () => {
	const files = [...Object.values(media).map(({ src }) => src), avatar, osaka.src];
	expect(blobCid(file(osaka.src))).toBe(osaka.cid);
	expect(file(osaka.src).length).toBeLessThan(400_000);
	expect(starters).toEqual(Object.fromEntries(files.map((src) => [blobCid(file(src)), src])));
});

it('reviews only the exact pending starter map on its page and field, never an edited capture', async () => {
	vi.stubGlobal('location', { origin });
	const doc = layoutDocument('grid', layoutDefault('grid'), origin);
	const task = doc.tasks.find((t) => t.kind === 'uploadImage' && t.field === snapshotField)!;
	if (task.kind !== 'uploadImage') throw Error('Missing map upload');
	expect(task.url).toBe(origin + osaka.src);
	task.url = `blob:${origin}/pending-map`;
	const read = vi.fn(
		async () => new Response(file(osaka.src), { headers: { 'Content-Type': 'image/webp' } })
	);
	vi.stubGlobal('fetch', read);
	const review = async (single = true) =>
		JSON.stringify(await reviewPage(doc, doc.pages[0], single));
	const before = structuredClone(doc);
	expect(await review()).toContain(osaka.cid);
	expect(doc).toEqual(before);
	expect(await review(false)).not.toContain(osaka.cid);
	const page = task.page;
	task.page = 'different-page';
	expect(await review()).not.toContain(osaka.cid);
	task.page = page;
	task.field = 'content.image';
	expect(await review()).not.toContain(osaka.cid);
	expect(read).toHaveBeenCalledOnce();
	task.field = snapshotField;
	const privateBytes = new Uint8Array([5, 6, 9]);
	for (const bytes of [privateBytes, file('/home/preview/city.webp')]) {
		read.mockResolvedValueOnce(new Response(bytes, { headers: { 'Content-Type': 'image/webp' } }));
		const payload = await review();
		expect(payload).not.toContain(blobCid(bytes));
		expect(payload).not.toContain(osaka.cid);
		expect(payload).not.toContain(task.url);
	}
});

it('previews the actual gallery before upload without sending any private replacement or changing the draft', async () => {
	vi.stubGlobal('location', { origin });
	const initial = layoutDocument('gallery', layoutDefault('gallery'), origin);
	const doc = JSON.parse(
		JSON.stringify(initial).replaceAll(`${origin}/home/preview/`, `blob:${origin}/`)
	);
	const privateBytes = new Uint8Array([91, 62, 33]);
	const read = vi.fn(async (url: string) => {
		expect(url.startsWith(`blob:${origin}/`)).toBe(true);
		const name = url.split('/').pop();
		const bytes = name === 'portrait.webp' ? privateBytes : file(`/home/preview/${name}`);
		return new Response(bytes, { headers: { 'Content-Type': 'image/webp' } });
	});
	vi.stubGlobal('fetch', read);
	const before = structuredClone(doc);
	const page = await reviewPage(doc, doc.pages[0]);
	expect(doc).toEqual(before);
	expect(read).toHaveBeenCalledTimes(6);
	expect(JSON.stringify(page)).not.toContain('blob:');
	expect(JSON.stringify(page)).not.toContain(blobCid(privateBytes));
	const card = shareCard({ site: doc.site.value, page });
	expect(card.layout).toBe('gallery');
	expect(card.content.photos).toHaveLength(6);
	expect(card.content.photos.map(({ cid }) => isPhotoSlot(cid))).toEqual([
		false,
		true,
		false,
		false,
		false,
		false
	]);
	const settings = await reviewPage(doc, doc.pages[0], false);
	expect(JSON.stringify(settings)).not.toContain('blob:');
	const stale = await reviewPage({ ...doc, tasks: [] }, doc.pages[0]);
	expect(JSON.stringify(stale)).not.toContain('blob:');
	expect(shareCard({ site: doc.site.value, page: stale }).content.photos).toHaveLength(0);
	await reviewPage(initial, initial.pages[0]);
	expect(read).toHaveBeenCalledTimes(6);
});

it('keeps a gallery when the editor replaces every starter photo with a private file', async ({
	onTestFinished
}) => {
	vi.stubGlobal('location', { origin });
	const initial = layoutDocument('gallery', layoutDefault('gallery'), origin);
	const doc = JSON.parse(
		JSON.stringify(initial).replaceAll(`${origin}/home/preview/`, `blob:${origin}/`)
	);
	const repo = new FakeRepo(doc.did);
	const ed = new EditorState(openEditor(repo.host(), doc), async () => doc);
	const gallery = () => ed.content.find((section) => section.preset === 'gallery')!;
	const files = ['corgi', 'abbey-road', 'arrival', 'leo', 'lisbon', 'rumours'].map((name) =>
		file(`/home/${name}.webp`)
	);
	onTestFinished(() => {
		for (const task of ed.doc.tasks) if (task.kind === 'uploadImage') URL.revokeObjectURL(task.url);
	});
	for (const [i, bytes] of files.entries()) {
		const photo = new File([bytes], `my-private-picture-${i}.webp`, { type: 'image/webp' });
		ed.addImageFile(photo, gallery().children![i]);
	}
	expect(ed.doc.tasks).toHaveLength(6);
	const original = structuredClone(ed.doc);
	const page = await reviewPage(ed.doc, ed.home!);
	expect(ed.doc).toEqual(original);
	expect(repo.log).toEqual([]);
	const payload = JSON.stringify(page);
	expect(payload).not.toMatch(/blob:|my-private-picture|image\/webp/);
	for (const bytes of files) expect(payload).not.toContain(blobCid(bytes));
	const site = ed.doc.site.value;
	const photos = shareCard({ site, page }).content.photos;
	expect(photos).toHaveLength(6);
	expect(photos.every(({ cid }) => isPhotoSlot(cid))).toBe(true);
	const read = vi.fn(() => undefined);
	const assets = localAssets(read);
	const result = await renderPreviews({ site, page }, assets, true);
	expect(result.images).toMatchObject([{ layout: 'gallery', pendingPhotos: true }]);
	const editorial = await renderPreviews(
		{ site: { ...site, theme: { shareCard: 'editorial' } }, page },
		assets,
		true
	);
	expect(editorial.images[0].pendingPhotos).toBeUndefined();
	expect(read).not.toHaveBeenCalled();
});
