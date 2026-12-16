/**
 * Layout, theme and colors on the homepage are three separate choices: changing one leaves the other
 * two as they are. `locked` says the colors stand on their own, so the editor keeps them too; it is
 * only off while they are the theme's own, at the start or after "Use theme colors".
 * Light and dark are never a choice: both follow the device.
 */
import type { ThemeColor } from '@atmo-dev/kit/page-theme';
import {
	palettes,
	suggested,
	type Choice,
	type ColorRole,
	type Design,
	type Palette
} from '#lib/page-editor/design/catalog.ts';
import { homeDesigns } from './wobbly.ts';

export const paletteNames = Object.keys(palettes) as Palette[];

/** A palette someone changed by hand, kept for the visit while other colors are tried. */
export type Mix = Pick<Choice, 'palette'> & { overrides: NonNullable<Choice['overrides']> };

export function readStyle(params: Pick<URLSearchParams, 'get'>): Choice {
	const start = suggested(homeDesigns[0]);
	const design = homeDesigns.find(({ name }) => name === params.get('theme'));
	const palette = paletteNames.find((name) => name === params.get('colors'));
	const choice = design && design !== start.design ? pickTheme(start, design) : start;
	return palette ? pickPalette(choice, palette) : choice;
}
/** Both names, always: the address opens what is on the page. */
export function writeStyle(params: URLSearchParams, { design, palette }: Choice) {
	params.set('theme', design.name);
	params.set('colors', palette);
	params.delete('mode');
}

export const pickTheme = (choice: Choice, design: Design): Choice => ({
	...choice,
	design,
	locked: true
});
export const pickPalette = (choice: Choice, palette: Palette): Choice => ({
	...choice,
	palette,
	overrides: undefined,
	locked: true
});
export const pickMix = (choice: Choice, mix: Mix): Choice => ({ ...choice, ...mix, locked: true });
/** One color of the palette in use, or without a color the palette's own again. */
export function pickColor(choice: Choice, role: ColorRole, color?: ThemeColor): Choice {
	const overrides = { ...choice.overrides };
	if (color) overrides[role] = color;
	else delete overrides[role];
	return {
		...choice,
		overrides: Object.keys(overrides).length ? overrides : undefined,
		locked: true
	};
}
export const resetColors = (choice: Choice): Choice => ({
	...suggested(choice.design),
	custom: choice.custom
});
