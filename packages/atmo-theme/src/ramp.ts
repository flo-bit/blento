/**
 * Colour ramps. A stored colour is `{ r, g, b, name? }`. A known palette name gives the exact
 * Tailwind ramp (what Blento renders today); any other colour gets a ramp derived in OKLCH.
 */
import {
	fitGamut,
	formatOklch,
	oklchToRgb,
	parseOklch,
	rgbToOklch,
	type Oklch,
	type Rgb
} from './color.ts';
import { palettes } from './palettes.ts';

export const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
export type Step = (typeof STEPS)[number];
/** CSS colour per step, always in the `oklch(L% C H)` form. */
export type Ramp = Record<Step, string>;
export type Role = 'accent' | 'base';
export type PaletteName = keyof typeof palettes;

export interface ThemeColor extends Rgb {
	name?: string;
}

/** The names Blento offers for each role today (Kit's lists). Either role accepts any palette. */
export const accentNames = [
	'red',
	'orange',
	'amber',
	'yellow',
	'lime',
	'green',
	'emerald',
	'teal',
	'cyan',
	'sky',
	'blue',
	'indigo',
	'violet',
	'purple',
	'fuchsia',
	'pink',
	'rose'
] as const satisfies readonly PaletteName[];
export const baseNames = [
	'gray',
	'zinc',
	'neutral',
	'stone',
	'slate',
	'mist',
	'mauve',
	'olive',
	'taupe'
] as const satisfies readonly PaletteName[];

/** Kit's alternative names for two of the bases. */
const aliases: Record<string, PaletteName> = { sand: 'taupe', sage: 'olive' };

export function paletteName(name: unknown): PaletteName | undefined {
	if (typeof name !== 'string') return undefined;
	if (Object.hasOwn(palettes, name)) return name as PaletteName;
	return Object.hasOwn(aliases, name) ? aliases[name] : undefined;
}

/** The exact ramp of a known palette name, or undefined. */
export function namedRamp(name: unknown): Ramp | undefined {
	const known = paletteName(name);
	return known ? { ...palettes[known] } : undefined;
}

/*
 * Derivation for colours without a known name. Reference curves are the per-step averages of the
 * Tailwind 4.3 palettes (17 accents, 9 neutrals), so a derived ramp sits where the named ones do
 * and the same step pairs keep their contrast.
 */
type Ramp_<T> = Record<Step, T>;
const ACCENT_L: Ramp_<number> = {
	50: 0.977,
	100: 0.95,
	200: 0.905,
	300: 0.84,
	400: 0.754,
	500: 0.683,
	600: 0.598,
	700: 0.515,
	800: 0.446,
	900: 0.395,
	950: 0.278
};
/** Chroma relative to step 500. */
const ACCENT_C: Ramp_<number> = {
	50: 0.08,
	100: 0.19,
	200: 0.37,
	300: 0.63,
	400: 0.88,
	500: 1,
	600: 0.99,
	700: 0.88,
	800: 0.72,
	900: 0.58,
	950: 0.41
};
const BASE_L: Ramp_<number> = {
	50: 0.986,
	100: 0.966,
	200: 0.925,
	300: 0.871,
	400: 0.713,
	500: 0.555,
	600: 0.445,
	700: 0.374,
	800: 0.273,
	900: 0.213,
	950: 0.143
};
const BASE_C: Ramp_<number> = {
	50: 0.06,
	100: 0.11,
	200: 0.23,
	300: 0.38,
	400: 0.74,
	500: 1,
	600: 0.9,
	700: 0.88,
	800: 0.71,
	900: 0.66,
	950: 0.48
};

/**
 * The lightness range of the 17 named accents at each step. A derived accent stays inside it, so
 * a text colour that is readable on every named palette is readable on a derived one too. Step
 * 700 stops at 0.515 instead of the named maximum 0.555: it is the link colour on light pages, and
 * a pure green at 0.555 is too light for that.
 */
export const ACCENT_LIGHTNESS: Record<Step, readonly [number, number]> = {
	50: [0.962, 0.987],
	100: [0.93, 0.973],
	200: [0.87, 0.945],
	300: [0.785, 0.905],
	400: [0.673, 0.852],
	500: [0.585, 0.795],
	600: [0.511, 0.681],
	700: [0.457, 0.515],
	800: [0.398, 0.476],
	900: [0.359, 0.421],
	950: [0.257, 0.302]
};
/** A base is a tint: the seed gives hue and chroma (at most this much), never lightness. */
export const BASE_MAX_CHROMA = 0.05;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * A ramp from a seed colour, in OKLCH.
 *
 * `accent`: the seed is step 500 and its hue is kept on every step.
 * 1. Lightness of step 500 is the seed's, moved into the range of the named palettes at 500
 *    (0.585 to 0.795) when outside. Inside the range, step 500 is the seed exactly.
 * 2. Lighter steps move towards white and darker ones towards black in the proportions of the
 *    reference lightness curve; each is then kept inside {@link ACCENT_LIGHTNESS} for its step.
 * 3. Chroma is the seed's times the reference chroma curve.
 * 4. A step outside sRGB is brought in by lowering chroma only (lightness and hue kept).
 *
 * `base`: lightness is the reference neutral curve for every seed. The seed gives the hue and a
 * chroma of at most {@link BASE_MAX_CHROMA}, scaled per step. Black, white and grey seeds give a
 * pure grey ramp, close to `neutral`.
 */
export function deriveRamp(seed: Rgb, role: Role): Ramp {
	const { l, c, h } = rgbToOklch(seed);
	const steps = {} as Record<Step, Oklch>;
	if (role === 'base') {
		const chroma = Math.min(c, BASE_MAX_CHROMA);
		for (const step of STEPS) {
			steps[step] = fitGamut({ l: BASE_L[step], c: chroma * BASE_C[step], h });
		}
	} else {
		const mid = clamp(l, ...ACCENT_LIGHTNESS[500]);
		for (const step of STEPS) {
			const lightness =
				step <= 500
					? mid + ((1 - mid) * (ACCENT_L[step] - ACCENT_L[500])) / (1 - ACCENT_L[500])
					: (mid * ACCENT_L[step]) / ACCENT_L[500];
			steps[step] = fitGamut({
				l: clamp(lightness, ...ACCENT_LIGHTNESS[step]),
				c: c * ACCENT_C[step],
				h
			});
		}
	}
	return Object.fromEntries(STEPS.map((step) => [step, formatOklch(steps[step])])) as Ramp;
}

/**
 * A stored colour, checked: channels rounded and kept within 0 to 255. Undefined when the value is
 * not an object or a channel is not a finite number.
 */
export function cleanColor(value: unknown): ThemeColor | undefined {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
	const input = value as Record<string, unknown>;
	const channels = [input.r, input.g, input.b].map((v) =>
		typeof v === 'number' && Number.isFinite(v) ? clamp(Math.round(v), 0, 255) : null
	);
	const [r, g, b] = channels;
	if (r === null || g === null || b === null) return undefined;
	return { r, g, b, ...(typeof input.name === 'string' ? { name: input.name } : {}) };
}

/** The ramp for a stored colour: by name when the name is a known palette, else derived. */
export function rampFor(color: ThemeColor, role: Role): { ramp: Ramp; name?: PaletteName } {
	const name = paletteName(color.name);
	if (name) return { ramp: { ...palettes[name] }, name };
	return { ramp: deriveRamp(color, role) };
}

/** The 500 step of a palette as 8-bit sRGB: the seed the migration stores next to the name. */
export function seedOf(name: PaletteName): Rgb {
	const { r, g, b } = oklchTo8bit(palettes[name][500]);
	return { r, g, b };
}

export function oklchTo8bit(css: string): Rgb {
	const { r, g, b } = oklchToRgb(parseOklch(css));
	return { r: Math.round(r), g: Math.round(g), b: Math.round(b) };
}
