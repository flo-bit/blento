import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { designs, suggested } from '#lib/page-editor/design/catalog.ts';
import { iconCid, SiteIcons } from '#lib/page-editor/site-icons.ts';
import { copyLayout } from './edit-draft.ts';
import { avatar, siteOf, type Fields } from './preview-content.ts';
import { simpleSections } from './preview-simple.ts';

const origin = 'https://atmo.page';
const load = async (url: string) =>
	new Blob([await readFile(`static${url.slice(origin.length)}`)], { type: 'image/webp' });
const draft = (layout: 'grid' | 'links' | 'gallery') =>
	copyLayout(layout, suggested(designs[0]), origin, load);

describe('what the simple layouts say', () => {
	it.each(['grid', 'links'] as const)('%s: offers each address once', (layout) => {
		const page = JSON.stringify(simpleSections(layout, origin)) + siteOf(layout).description;
		const links = page.match(/https:\/\/[^")]*/g)!;
		expect(new Set(links).size).toBe(links.length);
		expect(page).not.toMatch(/sign.?up|Get a Bluesky/i);
	});

	it('gallery: is one line and photos, without a link', () => {
		expect(siteOf('gallery').description).toBe('Six studies in fading light.');
		expect(simpleSections('gallery')[0].children).toHaveLength(6);
		expect(JSON.stringify(simpleSections('gallery', origin))).not.toMatch(/https?:/);
	});

	it.each(['grid', 'links', 'gallery'] as const)('%s: the copy keeps the text', async (layout) => {
		const { doc } = await draft(layout);
		expect(doc.site.value.description).toBe(siteOf(layout).description);
	});

	it('Blento: the main link comes before the map on a phone, and first for a keyboard', () => {
		const cards = simpleSections('grid', origin)[0].children as unknown as (Fields & {
			id: string;
			placement: { default: { y: number } };
		})[];
		const top = (id: string) => cards.find((card) => card.id === id)!.placement.default.y;
		expect(cards[0].id).toBe('preview-ride');
		expect(JSON.stringify(cards[0])).toContain('openstreetmap.org/directions');
		expect(top('preview-city')).toBe(0);
		expect(top('preview-ride')).toBeLessThan(top('preview-map'));
	});

	it('Blento: the copy has the profile picture as an uploaded file, the others none', async () => {
		const { doc, siteFiles } = await draft('grid');
		const icons = new SiteIcons();
		const image = await icons.add(await load(origin + avatar));
		expect(iconCid(doc.site.value)).toBe(image.ref.$link);
		expect(siteFiles).toHaveLength(1);
		for (const layout of ['links', 'gallery'] as const) {
			const other = await draft(layout);
			expect(other.doc.site.value.icon).toBeUndefined();
			expect(other.siteFiles).toEqual([]);
		}
	});
});
