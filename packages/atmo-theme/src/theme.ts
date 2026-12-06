/** `resolveTheme`: stored theme values (site, then page per field) → every value a renderer needs. */
import { composite, type Rgb } from './color.ts';
import { resolveFont, type ResolvedFont } from './fonts.ts';
import {
	BUTTON_RADIUS,
	CARD_RADIUS,
	DEFAULT_PRESET,
	DENSITIES,
	DENSITY,
	LABEL_RADIUS,
	RADII,
	SCHEMES,
	SURFACES,
	genericLook,
	genericSurfaces,
	isPresetId,
	presets,
	type ColorTokens,
	type Density,
	type Look,
	type PresetId,
	type PresetValues,
	type Radius,
	type Scheme,
	type SharedTokens,
	type Surface
} from './presets.ts';
import { palettes } from './palettes.ts';
import {
	STEPS,
	oklchTo8bit,
	paletteName,
	rampFor,
	seedOf,
	type PaletteName,
	type Ramp,
	type Role,
	type Step,
	type ThemeColor
} from './ramp.ts';

/**
 * The stored theme: `page.atmo.theme#inline`. Structurally the same as `Theme` from
 * `@blento/atmo-page`; declared here so the package has no dependency on the lexicon package.
 * Every field is optional and every string is open: unknown values fall back.
 */
export interface ThemeInput {
	preset?: string;
	scheme?: string;
	accent?: ThemeColor;
	base?: ThemeColor;
	bodyFont?: { family?: string; generic?: string };
	headingFont?: { family?: string; generic?: string };
	cardRadius?: string;
	buttonRadius?: string;
	surface?: string;
	density?: string;
}

export interface ResolvedColor extends Rgb {
	/** Set when the stored name is a known palette: the ramp is that palette's, exactly. */
	name?: PaletteName;
	ramp: Ramp;
}

export interface ResolvedTheme {
	/** The preset whose look is used; undefined when the stored id is unknown or missing. */
	preset?: PresetId;
	scheme: Scheme;
	accent: ResolvedColor;
	base: ResolvedColor;
	bodyFont: ResolvedFont;
	headingFont: ResolvedFont;
	cardRadius: Radius;
	buttonRadius: Radius;
	surface: Surface;
	density: Density;
	/**
	 * The look. `shared` holds CSS values. `light` and `dark` hold references into the two ramps
	 * (`base-200/50`, `accent-400`, `white`); `tokenColor()` gives the colour itself.
	 */
	tokens: { shared: SharedTokens; light: ColorTokens; dark: ColorTokens };
}

/** Lexicon defaults, used when there is no known preset to take a missing value from. */
const LEXICON_DEFAULTS: PresetValues = {
	bodyFont: { family: '', generic: 'sans' },
	headingFont: { family: '', generic: 'sans' },
	cardRadius: 'lg',
	buttonRadius: 'lg',
	surface: 'flat',
	density: 'normal'
};
const DEFAULT_ACCENT: PaletteName = 'pink';
const DEFAULT_BASE: PaletteName = 'stone';

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

/** Site fields, replaced per field by the page's. A field the page does not set (or sets to null) is kept. */
export function mergeTheme(site?: ThemeInput | null, page?: ThemeInput | null): ThemeInput {
	const merged: Record<string, unknown> = {};
	for (const source of [site, page]) {
		if (!isObject(source)) continue;
		for (const [key, value] of Object.entries(source)) {
			if (value !== undefined && value !== null) merged[key] = value;
		}
	}
	return merged as ThemeInput;
}

function pick<T extends string>(value: unknown, known: readonly T[], fallback: T): T {
	return known.includes(value as T) ? (value as T) : fallback;
}

function resolveColor(value: unknown, role: Role, fallback: PaletteName): ResolvedColor {
	const channel = (v: unknown) =>
		typeof v === 'number' && Number.isFinite(v) ? Math.min(255, Math.max(0, Math.round(v))) : null;
	const input = isObject(value) ? value : {};
	const [r, g, b] = [channel(input.r), channel(input.g), channel(input.b)];
	const color: ThemeColor =
		r === null || g === null || b === null
			? { ...seedOf(fallback), name: typeof input.name === 'string' ? input.name : fallback }
			: { r, g, b, name: typeof input.name === 'string' ? input.name : undefined };
	const { ramp, name } = rampFor(color, role);
	return { r: color.r, g: color.g, b: color.b, ...(name ? { name } : {}), ramp };
}

function applyLook(target: ResolvedTheme['tokens'], look: Look | undefined): void {
	if (!look) return;
	Object.assign(target.light, look.light);
	Object.assign(target.dark, look.dark);
	Object.assign(target.shared, look.shared);
}

/**
 * Resolves a stored theme. Order: renderer default → site theme → page theme, per field.
 *
 * - A stored value wins over the preset's value for the same field; the preset fills in fields
 *   that are missing or hold an unknown value. Without a known preset the lexicon defaults do.
 * - The preset also supplies the look the vocabulary cannot express. An unknown preset id renders
 *   the stored values with the generic look (the one `classic-1` uses).
 * - No theme at all gives `classic-1` with `pink` and `stone`: Blento's defaults.
 */
export function resolveTheme(site?: ThemeInput | null, page?: ThemeInput | null): ResolvedTheme {
	const stored = mergeTheme(site, page);
	const presetId = isPresetId(stored.preset)
		? stored.preset
		: stored.preset === undefined
			? DEFAULT_PRESET
			: undefined;
	const preset = presetId ? presets[presetId] : undefined;
	const defaults = preset?.values ?? LEXICON_DEFAULTS;

	const font = (value: ThemeInput['bodyFont'], fallback: PresetValues['bodyFont']) =>
		resolveFont(isObject(value) && (value.family || value.generic) ? value : fallback);
	const bodyFont = font(stored.bodyFont, defaults.bodyFont);
	const headingFont = font(stored.headingFont, defaults.headingFont);
	const cardRadius = pick(stored.cardRadius, RADII, defaults.cardRadius);
	const buttonRadius = pick(stored.buttonRadius, RADII, defaults.buttonRadius);
	const surface = pick(stored.surface, SURFACES, defaults.surface);
	const density = pick(stored.density, DENSITIES, defaults.density);

	const tokens: ResolvedTheme['tokens'] = {
		shared: {
			fontBody: bodyFont.stack,
			fontHeading: headingFont.stack,
			fontMono: resolveFont({ generic: 'mono' }).stack,
			cardRadius: CARD_RADIUS[cardRadius],
			buttonRadius: BUTTON_RADIUS[buttonRadius],
			labelRadius: LABEL_RADIUS[cardRadius],
			cardMargin: `${DENSITY[density].margin}px`,
			cardMarginWide: `${DENSITY[density].marginWide}px`,
			cardPadding: DENSITY[density].padding
		} as SharedTokens,
		light: {} as ColorTokens,
		dark: {} as ColorTokens
	};
	applyLook(tokens, genericLook);
	applyLook(tokens, genericSurfaces[surface]);
	applyLook(tokens, preset?.look);
	applyLook(tokens, preset?.surfaces?.[surface]);

	return {
		...(presetId ? { preset: presetId } : {}),
		scheme: pick(stored.scheme, SCHEMES, 'auto'),
		accent: resolveColor(stored.accent, 'accent', DEFAULT_ACCENT),
		base: resolveColor(stored.base, 'base', DEFAULT_BASE),
		bodyFont,
		headingFont,
		cardRadius,
		buttonRadius,
		surface,
		density,
		tokens
	};
}

/**
 * The complete stored theme for a preset: what an editor writes when the user picks one. Colours
 * are palette names or `{ r, g, b }`.
 */
export function presetTheme(
	id: PresetId,
	colors: {
		accent?: PaletteName | ThemeColor;
		base?: PaletteName | ThemeColor;
		scheme?: Scheme;
	} = {}
): Required<ThemeInput> {
	const color = (value: PaletteName | ThemeColor): ThemeColor =>
		typeof value === 'string' ? { ...seedOf(value), name: value } : value;
	const { values } = presets[id];
	return {
		preset: id,
		scheme: colors.scheme ?? 'auto',
		accent: color(colors.accent ?? DEFAULT_ACCENT),
		base: color(colors.base ?? DEFAULT_BASE),
		bodyFont: { ...values.bodyFont },
		headingFont: { ...values.headingFont },
		cardRadius: values.cardRadius,
		buttonRadius: values.buttonRadius,
		surface: values.surface,
		density: values.density
	};
}

export interface ColorRef {
	/** `accent` and `base` follow the site; a palette name is that palette, always. */
	source: 'accent' | 'base' | 'white' | 'black' | 'transparent' | PaletteName;
	step?: Step;
	/** 0–1. */
	alpha: number;
}

/**
 * Parses a colour reference of a preset: `base-200`, `accent-400/50`, `neutral-700`, `white/80`,
 * `transparent`.
 */
export function parseColorRef(ref: string): ColorRef {
	const match = /^(?:([a-z]+)-(\d+)|(white|black|transparent))(?:\/(\d+(?:\.\d+)?))?$/.exec(ref);
	const step = match?.[2] ? (Number(match[2]) as Step) : undefined;
	const ramp = match?.[1];
	if (
		!match ||
		(step !== undefined && !STEPS.includes(step)) ||
		(ramp !== undefined && ramp !== 'accent' && ramp !== 'base' && paletteName(ramp) !== ramp)
	) {
		throw new Error(`Not a colour reference: ${ref}`);
	}
	const source = (ramp ?? match[3]) as ColorRef['source'];
	const alpha = source === 'transparent' ? 0 : match[4] ? Number(match[4]) / 100 : 1;
	return { source, ...(step === undefined ? {} : { step }), alpha };
}

/** A colour reference as 8-bit sRGB plus alpha. */
export function refColor(theme: ResolvedTheme, ref: string): Rgb & { a: number } {
	const { source, step, alpha } = parseColorRef(ref);
	if (source === 'white' || source === 'black' || source === 'transparent') {
		const v = source === 'white' ? 255 : 0;
		return { r: v, g: v, b: v, a: alpha };
	}
	const ramp = source === 'accent' || source === 'base' ? theme[source].ramp : palettes[source];
	return { ...oklchTo8bit(ramp[step!]), a: alpha };
}

/** The colour of one role in one scheme, as 8-bit sRGB plus alpha. Not for `cardShadow`. */
export function tokenColor(
	theme: ResolvedTheme,
	scheme: 'light' | 'dark',
	token: Exclude<keyof ColorTokens, 'cardShadow'>
): Rgb & { a: number } {
	return refColor(theme, theme.tokens[scheme][token]);
}

/** A role's colour as it appears over an opaque backdrop. */
export function over(color: Rgb & { a: number }, backdrop: Rgb): Rgb {
	return composite(color, color.a, backdrop);
}
