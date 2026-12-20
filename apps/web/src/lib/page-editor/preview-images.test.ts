import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import { blobCid } from '@atmo-dev/kit/page-editor/core';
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
	const files = [...Object.values(media).map(({ src }) => src), avatar];
	expect(starters).toEqual(Object.fromEntries(files.map((src) => [blobCid(file(src)), src])));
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
	expect(card.content.photos).toHaveLength(5);
	await reviewPage(initial, initial.pages[0]);
	expect(read).toHaveBeenCalledTimes(6);
});
