import type { Item } from './types.ts';
import { convert, deserialize, listColorSpaces, OKHSV, RGBToHex, sRGB } from '@texel/color';

/** Any CSS color string (`oklch(...)`, `rgb(...)`, `#rrggbb`) as a hex sRGB color. */
function convertCSSToHex(css: string): string {
	const { id, coords } = deserialize(css);
	const space = listColorSpaces().find((candidate) => candidate.id === id);
	if (!space) throw new Error('Invalid color space');
	return RGBToHex(convert(coords, space, sRGB));
}

function hexToOkhsv(hex: string): { h: number; s: number; v: number } {
	const value = hex.replace(/^#|^0x/, '');
	if (value.length !== 6) return { h: 0, s: 0, v: 0 };
	const channel = (start: number) => parseInt(value.slice(start, start + 2), 16) / 255;
	const [h, s, v] = convert([channel(0), channel(2), channel(4)], sRGB, OKHSV);
	return { h, s, v };
}

export function getCSSVar(variable: string) {
	return getComputedStyle(document.body).getPropertyValue(variable).trim();
}

export function getHexCSSVar(variable: string) {
	return convertCSSToHex(getCSSVar(variable));
}

/**
 * Converts a CSS color string to a hue value in the 0-1 range
 */
export function colorToHue(color: string): number {
	const hex = convertCSSToHex(color);
	const okhsv = hexToOkhsv(hex);
	return okhsv.h;
}

export function getHexOfCardColor(item: Pick<Item, 'color'>) {
	const color =
		!item.color || item.color === 'transparent' || item.color === 'base' ? 'accent' : item.color;

	return convertCSSToHex(getCSSVar(`--color-${color}-500`));
}
