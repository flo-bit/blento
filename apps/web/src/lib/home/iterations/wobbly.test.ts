import { render } from 'svelte/server';
import { describe, expect, it, vi } from 'vitest';
import { designs, palettes, readChoice, suggested } from '#lib/page-editor/design/catalog.ts';
import Preview from './Preview.svelte';
import { copyLayout } from './edit-draft.ts';
import { paletteNames, pickPalette } from './preview-choice.ts';
import { choiceTheme, storedTheme } from './preview-theme.ts';
import { layouts, type LayoutId } from './SwitcherLayouts.ts';
import { homeDesigns, wobbly } from './wobbly.ts';

vi.mock('$app/state', () => ({ page: { url: new URL('https://atmo.page/'), data: {} } }));

const choice = suggested(wobbly);
const draw = (layout: LayoutId, design = wobbly) =>
	render(Preview, { props: { layout, choice: suggested(design) } }).body;

describe('Wobbly', () => {
	it('is second among the homepage’s themes and not in the editor’s catalog', () => {
		expect(homeDesigns.map(({ name }) => name)).toEqual([
			designs[0].name,
			'Wobbly',
			...designs.slice(1).map(({ name }) => name)
		]);
		expect(designs).not.toContain(wobbly);
	});
	it.each(layouts)('$id: is named on the page its styles look for', ({ id }) => {
		const body = draw(id);
		expect(body).toContain('data-home-theme="Wobbly"');
		expect(body).not.toContain('Card unavailable');
	});
	it('has the same links, in the same order, as any other theme', () => {
		const hrefs = (body: string) =>
			[...body.matchAll(/<a [^>]*class="row-card[^>]*>/g)].map(
				([tag]) => /href="([^"]*)/.exec(tag)?.[1]
			);
		const links = hrefs(draw('links'));
		expect(links).toHaveLength(4);
		expect(links).toEqual(hrefs(draw('links', designs[0])));
	});
	it('has the cover’s dots in Rainbow, and the palette’s own once a color is changed', () => {
		const css = choiceTheme(choice).css;
		for (const color of ['ffd34d', 'ffffff', '1b1b1f', 'ff4f9a', '2f55ee'])
			expect(palettes.Rainbow.light).toContain(color);
		expect(css).toContain('--dot-3: #8fe3c4');
		expect(css).toContain('--dot-4: #ff6f3c');
		const mixed = { ...choice, overrides: { accent: { r: 1, g: 2, b: 3 } } };
		expect(choiceTheme(mixed).css).toContain('--dot-3: #010203');
		expect(choiceTheme(suggested(designs[0])).css).not.toContain('--dot-3');
	});
	it.each(paletteNames)('wears %s in light and dark', (palette) => {
		const { css } = choiceTheme(pickPalette(choice, palette));
		expect(css).toContain('--home-on-secondary: #');
		for (const mode of ['light', 'dark'] as const) {
			const [r, g, b] = palettes[palette][mode][3].match(/../g)!.map((n) => parseInt(n, 16));
			expect(css).toContain(`--design-accent: rgb(${r} ${g} ${b})`);
		}
	});
	it('opens in the editor with its name, type and colors', async () => {
		const photo = async () => new Blob(['x'], { type: 'image/webp' });
		const { doc } = await copyLayout('links', choice, 'https://atmo.page', photo);
		expect(doc.site.value.theme).toMatchObject({ designName: 'Wobbly', cardRadius: 'xl' });
		// The catalog does not know it: the editor shows it as the page's current design.
		expect(readChoice(storedTheme(choice), false)).toMatchObject({
			palette: wobbly.palette,
			design: { name: 'Current', heading: 'nunito' }
		});
	});
});
