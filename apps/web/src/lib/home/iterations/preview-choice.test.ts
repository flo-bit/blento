import { describe, expect, it } from 'vitest';
import {
	applyChoice,
	designs,
	palettes,
	rgb,
	suggested,
	swatch,
	type Choice
} from '#lib/page-editor/design/catalog.ts';
import {
	paletteNames,
	pickMix,
	pickPalette,
	pickTheme,
	readStyle,
	resetColors,
	writeStyle,
	effective,
	layoutDefault,
	pickColor,
	readPicked,
	record,
	writePicked,
	type Picked
} from './preview-choice.ts';
import { storedTheme } from './preview-theme.ts';
import { siteTheme } from '#lib/atmo/theme.ts';
import { homeHref, readHome } from './home-state.ts';
import { layouts } from './SwitcherLayouts.ts';
import { homeDesigns } from './wobbly.ts';

const read = (query = '') => readStyle(new URLSearchParams(query));
const write = (choice: Choice, query = '') => {
	const params = new URLSearchParams(query);
	writeStyle(params, choice);
	return params.toString();
};
const accent = { r: 12, g: 34, b: 56 };

describe('theme and colors', () => {
	it('starts neutral, and a theme never brings colors', () => {
		let choice = read();
		expect(choice).toMatchObject({ design: homeDesigns[0], palette: 'Signal' });
		for (const design of homeDesigns) {
			choice = pickTheme(choice, design);
			expect(choice).toMatchObject({ design, palette: 'Signal', locked: true });
		}
		for (const design of homeDesigns.slice(1))
			expect(read(`theme=${design.name}`)).toMatchObject({ design, palette: 'Signal' });
	});
	it('colors never bring a theme', () => {
		for (const palette of paletteNames)
			expect(pickPalette(read('theme=Museum'), palette).design.name).toBe('Museum');
	});

	it.each(paletteNames)('%s stays through every theme once picked', (palette) => {
		// Includes the palette the first theme suggests anyway.
		let choice = pickPalette(read(), palette);
		for (const design of designs) {
			choice = pickTheme(choice, design);
			expect(choice).toMatchObject({ design, palette, locked: true });
		}
	});

	it('changed colors stay through every theme, and back', () => {
		const mix = { palette: 'Cobalt', overrides: { accent } } as const;
		const start: Choice = { ...pickMix(read(), mix), custom: { accent } };
		const end = [...designs, start.design].reduce(pickTheme, start);
		expect(end).toEqual(start);
	});

	it('a theme changes type, finish and shapes, and not the picked colors', () => {
		const color = ['base', 'accent', 'designPalette', 'scheme'];
		const start = pickPalette(read(), 'Bonbon');
		const before = storedTheme(start);
		const after = storedTheme(pickTheme(start, designs[2]));
		for (const [key, value] of Object.entries(before)) {
			if (color.includes(key)) expect(after).toHaveProperty(key, value);
		}
		expect(after).not.toHaveProperty('designName', designs[0].name);
		expect(after).not.toHaveProperty('cardRadius', designs[0].cardRadius);
	});

	it('goes back to the colors of the theme in use, when asked', () => {
		const picked = { ...pickPalette(read('theme=Candy'), 'Cobalt'), custom: { accent } };
		const choice = resetColors(picked);
		expect(choice).toMatchObject({ palette: 'Bonbon', custom: { accent } });
		expect(choice.overrides).toBeUndefined();
		expect(pickTheme(choice, designs[1]).palette).toBe('Bonbon');
	});
});

describe('the address', () => {
	it('names the theme and the colors on the page, and opens them again', () => {
		expect(write(read())).toBe('theme=Swiss&colors=Signal');
		for (const design of homeDesigns) {
			const choice = pickPalette(pickTheme(read(), design), 'Rainbow');
			expect(write(choice)).toBe(`theme=${design.name}&colors=Rainbow`);
			expect(read(write(choice))).toEqual(choice);
		}
	});
	it('has no light or dark, and drops an old one', () => {
		expect(read('mode=dark')).toEqual(read());
		expect(write(read(), 'layout=links&mode=dark')).toBe('layout=links&theme=Swiss&colors=Signal');
	});
	it('ignores names it does not know', () => {
		expect(read('theme=x&colors=toString')).toEqual(read());
	});
});

describe('light and dark', () => {
	const line = (hex: string) => {
		const { r, g, b } = rgb(hex);
		return `--design-paper: rgb(${r} ${g} ${b})`;
	};
	it.each(homeDesigns)('$name has both, and leaves the choice to the device', (design) => {
		const { css, scheme } = siteTheme(storedTheme(suggested(design)));
		expect(scheme).toBeUndefined();
		expect(css).toContain(line(palettes[design.palette].light[0]));
		expect(css).toContain(line(palettes[design.palette].dark[0]));
	});
	it('stores the same theme whatever the device says', () => {
		const choice = pickMix(read(), { palette: 'Marble', overrides: { accent, base: accent } });
		expect(storedTheme({ ...choice, scheme: 'dark' }, 'light')).toEqual(
			storedTheme({ ...choice, scheme: 'light' }, 'light')
		);
	});
	it('shows swatches for the device’s scheme', () => {
		const choice = pickPalette(read(), 'Cobalt');
		for (const scheme of ['light', 'dark'] as const)
			expect(swatch({ ...choice, scheme })).toEqual(palettes.Cobalt[scheme]);
	});
	it('uses the colors the editor would store for each scheme', () => {
		const choice = pickPalette(read(), 'Cobalt');
		for (const scheme of ['light', 'dark'] as const) {
			const stored = applyChoice({}, read(), { ...choice, scheme });
			expect(storedTheme(choice, scheme)).toMatchObject({ ...stored, scheme: 'auto' });
		}
	});
});

describe('each layout’s own style until one is picked', () => {
	const ids = layouts.map(({ id }) => id);
	const candy = homeDesigns.find(({ name }) => name === 'Candy')!;
	it('opens every layout in its own style and colors', () => {
		for (const id of ids) expect(effective(id, {})).toMatchObject(layoutDefault(id));
	});
	it('a picked style follows every layout, and the colors keep following each layout', () => {
		let picked: Picked = {};
		picked = record('grid', picked, pickTheme(effective('grid', picked), candy));
		expect(picked).toEqual({ design: candy });
		for (const id of ids) {
			const shown = effective(id, picked);
			expect(shown.design).toBe(candy);
			expect(shown.palette).toBe(layoutDefault(id).palette);
		}
	});
	it('picked colors follow every layout, and the style keeps following each layout', () => {
		let picked: Picked = {};
		picked = record('links', picked, pickPalette(effective('links', picked), 'Ochre'));
		expect(picked).toEqual({
			colors: { palette: 'Ochre', overrides: undefined, custom: undefined }
		});
		for (const id of ids) {
			const shown = effective(id, picked);
			expect(shown.palette).toBe('Ochre');
			expect(shown.design).toBe(layoutDefault(id).design);
		}
	});
	it('a mixed color is kept with its palette', () => {
		const start = effective('grid', {});
		const picked = record('grid', {}, pickColor(start, 'accent', accent));
		expect(effective('music', picked)).toMatchObject({
			palette: start.palette,
			overrides: { accent },
			design: layoutDefault('music').design
		});
	});
	it('puts only what was picked in the address, and reads it back', () => {
		const params = new URLSearchParams('layout=music&mode=dark');
		writePicked(params, {});
		expect(params.toString()).toBe('layout=music');
		writePicked(params, { design: candy });
		expect(params.toString()).toBe('layout=music&theme=Candy');
		expect(readPicked(params)).toEqual({ design: candy });
		writePicked(params, { colors: { palette: 'Ochre' } });
		expect(params.toString()).toBe('layout=music&colors=Ochre');
		expect(readPicked(new URLSearchParams('theme=nope&colors=toString'))).toEqual({});
	});
	it('keeps a mixed palette in the address through every layout and back', () => {
		const start = effective('grid', {});
		const picked = record('grid', {}, pickColor(start, 'accent', accent));
		const params = new URLSearchParams('layout=grid');
		writePicked(params, picked);
		expect(params.get('mix')).toBe('accent-0c2238');
		const read = readPicked(params);
		expect(read.colors).toEqual({ palette: start.palette, overrides: { accent } });
		for (const id of ids) expect(effective(id, read).overrides).toEqual({ accent });
		// A plain object the guest store can clone.
		expect(() => structuredClone(effective('links', read))).not.toThrow();
		expect(readPicked(new URLSearchParams('colors=Ochre&mix=accent-zzzzzz.base-123'))).toEqual({
			colors: { palette: 'Ochre' }
		});
	});
	it('reads the address of a page in a starter, and refuses any other', () => {
		const read = (query: string) => readHome(new URLSearchParams(query));
		expect(read('')).toMatchObject({ layout: 'grid', path: '/', chosen: false, picked: {} });
		expect(read('layout=carousel&page=/toucan')).toMatchObject({ path: '/toucan', chosen: true });
		expect(read('layout=blog&page=/posts/new-colors-same-page').path).toBe(
			'/posts/new-colors-same-page'
		);
		for (const bad of ['//evil.example', 'https://x', '/a/b/c', '/../x', 'javascript:x'])
			expect(read(`page=${encodeURIComponent(bad)}`).path).toBe('/');
		const href = homeHref(
			{ pathname: '/', search: '?utm=1' },
			{ layout: 'carousel', picked: { design: candy }, path: '/toucan' }
		);
		expect(href).toBe('/?utm=1&layout=carousel&theme=Candy&page=%2Ftoucan');
	});
});
