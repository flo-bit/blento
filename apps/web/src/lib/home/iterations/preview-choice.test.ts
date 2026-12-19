import { describe, expect, it } from 'vitest';
import {
	applyChoice,
	designs,
	palettes,
	readChoice,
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
	colorsOf,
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

describe('themes', () => {
	it('starts on the first theme, and each theme brings its own colors', () => {
		let choice = read();
		expect(choice).toMatchObject({ design: homeDesigns[0], palette: 'Signal' });
		for (const design of homeDesigns.slice(1)) {
			choice = pickTheme(pickPalette(choice, 'Voltage'), design);
			expect(choice).toMatchObject({ design, palette: design.palette });
			expect(choice.overrides).toBeUndefined();
			expect(choice.locked).toBeFalsy();
		}
	});
	it('picking the theme in use keeps its colors', () => {
		const choice = pickPalette(read(), 'Cobalt');
		expect(pickTheme(choice, choice.design)).toBe(choice);
	});
	it('colors never bring a theme', () => {
		for (const palette of paletteNames)
			expect(pickPalette(read('theme=Museum'), palette).design.name).toBe('Museum');
	});
	it.each(homeDesigns)('$name offers its own palette first and two others', (design) => {
		const colors = colorsOf(design);
		expect(colors[0]).toBe(design.palette);
		expect(colors).toHaveLength(3);
		expect(new Set(colors).size).toBe(3);
		for (const palette of colors) expect(paletteNames).toContain(palette);
	});
	it('a theme changes type, finish, shapes and colors together', () => {
		const start = pickPalette(read(), 'Bonbon');
		const after = storedTheme(pickTheme(start, designs[2]));
		expect(after).toMatchObject(storedTheme(suggested(designs[2])));
		expect(after).toHaveProperty('designName', designs[2].name);
	});
	it('goes back to the colors of the theme in use, when asked', () => {
		const picked = { ...pickPalette(read('theme=Candy'), 'Cobalt'), custom: { accent } };
		const choice = resetColors(picked);
		expect(choice).toMatchObject({ palette: 'Bonbon', custom: { accent } });
		expect(choice.overrides).toBeUndefined();
	});
	it('keeps a saved finish and its original palette when the catalog changes', () => {
		const old = read('theme=Blueprint&colors=Cobalt');
		const saved = {
			...storedTheme(old),
			cardRadius: 'sm',
			designFinish: { weight: 550, border: 1, casing: 'uppercase', texture: 'grid', rule: 'none' }
		};
		const current = readChoice(saved, false);
		expect(current).toMatchObject({ design: old.design, palette: 'Cobalt', overrides: undefined });
		const changed = applyChoice(saved, current, pickPalette(current, 'Diazo'));
		expect(changed).toMatchObject({
			cardRadius: 'sm',
			designFinish: saved.designFinish,
			designPalette: { name: 'Diazo' }
		});
		expect(saved).toMatchObject({ designPalette: { name: 'Cobalt' } });
	});
	it('keeps a hand-made mix when its theme is picked again', () => {
		const mix = { palette: 'Cobalt', overrides: { accent } } as const;
		const start: Choice = { ...pickMix(read(), mix), custom: { accent } };
		expect(pickTheme(start, start.design)).toEqual(start);
		const other = pickTheme(start, designs[2]);
		expect(other).toMatchObject({ custom: { accent }, palette: designs[2].palette });
		expect(other.overrides).toBeUndefined();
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

describe('each template’s own theme until one is picked', () => {
	const ids = layouts.map(({ id }) => id);
	const candy = homeDesigns.find(({ name }) => name === 'Candy')!;
	it('opens every layout in its own style and colors', () => {
		for (const id of ids) expect(effective(id, {})).toMatchObject(layoutDefault(id));
	});
	it('a picked theme follows every template with its colors', () => {
		let picked: Picked = {};
		picked = record('grid', picked, pickTheme(effective('grid', picked), candy));
		expect(picked).toEqual({
			design: candy,
			colors: { palette: 'Bonbon', overrides: undefined, custom: undefined }
		});
		for (const id of ids)
			expect(effective(id, picked)).toMatchObject({ design: candy, palette: 'Bonbon' });
	});
	it('a theme picked after another template still brings its own colors', () => {
		let picked: Picked = {};
		picked = record('music', picked, pickTheme(effective('music', picked), candy));
		// Swiss is Blank's own theme: picking it on purpose brings Signal, not Marble.
		const swiss = homeDesigns[0];
		picked = record('blank', picked, pickTheme(effective('blank', picked), swiss));
		expect(effective('blank', picked)).toMatchObject({ design: swiss, palette: 'Signal' });
		expect(effective('music', picked)).toMatchObject({ design: swiss, palette: 'Signal' });
	});
	it('an alternative palette stays with its theme across templates', () => {
		let picked: Picked = {};
		picked = record('links', picked, pickTheme(effective('links', picked), candy));
		picked = record('links', picked, pickPalette(effective('links', picked), 'Ultraviolet'));
		for (const id of ids)
			expect(effective(id, picked)).toMatchObject({
				design: candy,
				palette: 'Ultraviolet',
				locked: true
			});
	});
	it('old links with colors alone keep each template’s theme', () => {
		const picked = readPicked(new URLSearchParams('colors=Ochre'));
		for (const id of ids) {
			const shown = effective(id, picked);
			expect(shown.palette).toBe('Ochre');
			expect(shown.design).toBe(layoutDefault(id).design);
		}
	});
	it('old links with a theme alone keep each template’s colors', () => {
		const picked = readPicked(new URLSearchParams('theme=Candy'));
		for (const id of ids)
			expect(effective(id, picked)).toMatchObject({
				design: candy,
				palette: layoutDefault(id).palette
			});
	});
	it('a mixed color is kept with its palette', () => {
		const start = effective('grid', {});
		const picked = record('grid', {}, pickColor(start, 'accent', accent));
		expect(effective('music', picked)).toMatchObject({
			palette: start.palette,
			overrides: { accent },
			design: start.design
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
	it('opens old page links on the single template and drops the stale page when picking', () => {
		const read = (query: string) => readHome(new URLSearchParams(query));
		expect(read('')).toEqual({ layout: 'grid', chosen: false, picked: {} });
		expect(read('layout=carousel&page=/toucan')).toEqual(read('layout=carousel'));
		expect(read('layout=blog&page=/posts/new-colors-same-page')).toEqual(read('layout=blog'));
		const href = homeHref(
			{ pathname: '/', search: '?utm=1&page=/toucan' },
			{ layout: 'carousel', picked: { design: candy } }
		);
		expect(href).toBe('/?utm=1&layout=carousel&theme=Candy');
	});
});
