import { describe, expect, it } from 'vitest';
import { designs, readChoice, suggested } from '#lib/page-editor/design/catalog.ts';
import { copyLayout } from './edit-draft.ts';
import { storedTheme } from './preview-theme.ts';
import { homeDesigns, wobbly } from './wobbly.ts';

const choice = suggested(wobbly);

describe('Wobbly', () => {
	it('is second among the homepage’s themes and in the editor’s catalog once', () => {
		expect(homeDesigns.map(({ name }) => name)).toEqual([
			designs[0].name,
			'Wobbly',
			...designs
				.slice(1)
				.filter((design) => design !== wobbly)
				.map(({ name }) => name)
		]);
		expect(designs).toContain(wobbly);
	});
	it('opens in the editor with its name, type and colors', async () => {
		const photo = async () => new Blob(['x'], { type: 'image/webp' });
		const { doc } = await copyLayout('links', choice, 'https://atmo.page', photo);
		expect(doc.site.value.theme).toMatchObject({ designName: 'Wobbly', cardRadius: 'xl' });
		expect(readChoice(storedTheme(choice), false)).toMatchObject({
			palette: wobbly.palette,
			design: { name: 'Wobbly', heading: 'nunito' }
		});
	});
});
