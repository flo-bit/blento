/**
 * Layout, theme and colors on the homepage are three separate choices: changing one leaves the other
 * two as they are. `locked` says the colors stand on their own, so the editor keeps them too; it is
 * only off while they are the theme's own, at the start or after "Use theme colors".
 * Light and dark are never a choice: both follow the device.
 */
import type { ThemeColor } from '@atmo-dev/kit/page-theme';
import {
	hex,
	palettes,
	rgb,
	suggested,
	type Choice,
	type ColorRole,
	type Design,
	type Palette
} from '#lib/page-editor/design/catalog.ts';
import { homeDesigns } from './wobbly.ts';
import type { LayoutId } from './SwitcherLayouts.ts';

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

/**
 * What the visitor picked on purpose. Until a style or colors are picked, each layout opens in its
 * own; a picked style stays across layouts, and so do picked colors, each on its own.
 */
export type Picked = { design?: Design; colors?: Pick<Choice, 'palette' | 'overrides' | 'custom'> };

/** Each layout's own starting style and colors. */
export const layoutStyles: Record<LayoutId, { theme: string; palette: Palette }> = {
	blank: { theme: 'Swiss', palette: 'Marble' },
	grid: { theme: 'Swiss', palette: 'Signal' },
	music: { theme: 'Midnight', palette: 'Ultraviolet' },
	links: { theme: 'Wobbly', palette: 'Rainbow' },
	magazine: { theme: 'Brutalist', palette: 'Voltage' },
	gallery: { theme: 'Museum', palette: 'Marble' },
	carousel: { theme: 'Scrapbook', palette: 'Apricot' },
	essay: { theme: 'Paperback', palette: 'Ochre' },
	canvas: { theme: 'Candy', palette: 'Bonbon' },
	mosaic: { theme: 'Postcard', palette: 'Riviera' },
	strip: { theme: 'Blueprint', palette: 'Cobalt' },
	blog: { theme: 'Terminal', palette: 'Phosphor' },
	feed: { theme: 'Swiss', palette: 'Cobalt' }
};

export function layoutDefault(layout: LayoutId): Choice {
	const { theme, palette } = layoutStyles[layout];
	const design = homeDesigns.find(({ name }) => name === theme)!;
	return { ...suggested(design), palette };
}

/** The style and colors on the page: the layout's own, with what was picked on top. */
export function effective(layout: LayoutId, picked: Picked): Choice {
	const base = layoutDefault(layout);
	const design = picked.design ?? base.design;
	const colors = picked.colors ?? { palette: base.palette };
	return {
		...suggested(design),
		palette: colors.palette,
		overrides: colors.overrides,
		custom: colors.custom,
		// The palette is part of the choice whenever it is not the design's own.
		locked: !!picked.colors || colors.palette !== design.palette
	};
}

/** A change made in the dock, recorded as a pick of the dimension it changed. */
export function record(layout: LayoutId, picked: Picked, next: Choice): Picked {
	const now = effective(layout, picked);
	const result = { ...picked };
	if (next.design !== now.design) result.design = next.design;
	if (
		next.palette !== now.palette ||
		JSON.stringify(next.overrides) !== JSON.stringify(now.overrides)
	)
		result.colors = { palette: next.palette, overrides: next.overrides, custom: next.custom };
	else if (result.colors && next.custom !== now.custom)
		result.colors = { ...result.colors, custom: next.custom };
	return result;
}

/** Only what was picked goes in the address, so a shared link keeps the rest following the layout. */
export function readPicked(params: Pick<URLSearchParams, 'get'>): Picked {
	const design = homeDesigns.find(({ name }) => name === params.get('theme'));
	const palette = paletteNames.find((name) => name === params.get('colors'));
	const overrides = readMix(params.get('mix'));
	return {
		...(design && { design }),
		...(palette && { colors: { palette, ...(overrides && { overrides }) } })
	};
}
export function writePicked(params: URLSearchParams, picked: Picked) {
	if (picked.design) params.set('theme', picked.design.name);
	else params.delete('theme');
	if (picked.colors) params.set('colors', picked.colors.palette);
	else params.delete('colors');
	const mix = picked.colors?.overrides && writeMix(picked.colors.overrides);
	if (mix) params.set('mix', mix);
	else params.delete('mix');
	params.delete('mode');
}

/** Colors changed by hand: `accent-1a2b3c.base-ffffff`, integers only once read. */
const roles: ColorRole[] = ['accent', 'secondary', 'base'];
function writeMix(overrides: NonNullable<Choice['overrides']>) {
	return roles
		.flatMap((role) => {
			const color = overrides[role];
			return color ? [`${role}-${hex(color)}`] : [];
		})
		.join('.');
}
function readMix(value: string | null): Choice['overrides'] {
	const overrides: NonNullable<Choice['overrides']> = {};
	for (const part of (value ?? '').split('.')) {
		const match = /^(accent|secondary|base)-([0-9a-f]{6})$/.exec(part);
		if (match) overrides[match[1] as ColorRole] = rgb(match[2]);
	}
	return Object.keys(overrides).length ? overrides : undefined;
}
