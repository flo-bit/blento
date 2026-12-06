/**
 * Seed colours for the palette names Blento stores today (decision 47): the 500 shade of the
 * Tailwind CSS 4.3 palette, converted from OKLCH to sRGB. The name travels with the RGB value, so a
 * renderer that knows the palette uses its exact ramp and any other derives one from the seed.
 */
export interface Rgb {
	r: number;
	g: number;
	b: number;
}

export const palette: Record<string, Rgb> = {
	red: { r: 251, g: 44, b: 54 },
	orange: { r: 255, g: 105, b: 0 },
	amber: { r: 254, g: 154, b: 0 },
	yellow: { r: 240, g: 177, b: 0 },
	lime: { r: 124, g: 207, b: 0 },
	green: { r: 0, g: 201, b: 80 },
	emerald: { r: 0, g: 188, b: 125 },
	teal: { r: 0, g: 187, b: 167 },
	cyan: { r: 0, g: 184, b: 219 },
	sky: { r: 0, g: 166, b: 244 },
	blue: { r: 43, g: 127, b: 255 },
	indigo: { r: 97, g: 95, b: 255 },
	violet: { r: 142, g: 81, b: 255 },
	purple: { r: 173, g: 70, b: 255 },
	fuchsia: { r: 225, g: 42, b: 251 },
	pink: { r: 246, g: 51, b: 154 },
	rose: { r: 255, g: 32, b: 86 },
	slate: { r: 98, g: 116, b: 142 },
	gray: { r: 106, g: 114, b: 130 },
	zinc: { r: 113, g: 113, b: 123 },
	neutral: { r: 115, g: 115, b: 115 },
	stone: { r: 121, g: 113, b: 107 },
	mauve: { r: 121, g: 105, b: 123 },
	olive: { r: 124, g: 124, b: 103 },
	mist: { r: 103, g: 120, b: 124 },
	taupe: { r: 124, g: 109, b: 103 }
};

export interface ThemeColor extends Rgb {
	name?: string;
}

/** A stored colour for a palette name or a `#rrggbb` hex value; undefined when neither. */
export function toColor(value: unknown): ThemeColor | undefined {
	if (typeof value !== 'string') return undefined;
	const named = palette[value];
	if (named) return { ...named, name: value };
	const hex = /^#?([0-9a-f]{6})$/i.exec(value.trim())?.[1];
	if (!hex) return undefined;
	const n = parseInt(hex, 16);
	return { r: n >> 16, g: (n >> 8) & 255, b: n & 255 };
}
