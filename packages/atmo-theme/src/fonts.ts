/**
 * The fixed font set (decision 47: no arbitrary web-font URLs). The files are self-hosted: each
 * font is an npm package of woff2 files (`@fontsource-variable/*`, a dependency of this package),
 * declared by the stylesheets in `../fonts/`. Nothing is fetched from a font CDN.
 */
export type Generic = 'sans' | 'serif' | 'mono' | 'rounded';
export type FontId = 'geist' | 'geist-mono' | 'nunito' | 'source-serif-4';

export interface FontDefinition {
	id: FontId;
	/** The name stored in a theme's `family`. */
	family: string;
	/** The `font-family` the stylesheet declares. */
	cssFamily: string;
	generic: Generic;
	/** The stylesheet with this font's `@font-face` rules: `@blento/atmo-theme/fonts/<id>.css`. */
	stylesheet: string;
}

export const fonts: Record<FontId, FontDefinition> = {
	geist: {
		id: 'geist',
		family: 'Geist',
		cssFamily: 'Geist Variable',
		generic: 'sans',
		stylesheet: '@blento/atmo-theme/fonts/geist.css'
	},
	'geist-mono': {
		id: 'geist-mono',
		family: 'Geist Mono',
		cssFamily: 'Geist Mono Variable',
		generic: 'mono',
		stylesheet: '@blento/atmo-theme/fonts/geist-mono.css'
	},
	nunito: {
		id: 'nunito',
		family: 'Nunito',
		cssFamily: 'Nunito Variable',
		generic: 'rounded',
		stylesheet: '@blento/atmo-theme/fonts/nunito.css'
	},
	'source-serif-4': {
		id: 'source-serif-4',
		family: 'Source Serif 4',
		cssFamily: 'Source Serif 4 Variable',
		generic: 'serif',
		stylesheet: '@blento/atmo-theme/fonts/source-serif-4.css'
	}
};

/** System fonts per generic: what remains when the font file is missing or still loading. */
export const genericStacks: Record<Generic, string> = {
	sans: "ui-sans-serif, system-ui, sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji'",
	serif: "ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif",
	mono: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
	rounded:
		"ui-rounded, 'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Quicksand, 'Arial Rounded MT Bold', system-ui, sans-serif"
};

/** The font used for a generic when a theme names no family, or one outside the set. */
export const defaultFonts: Record<Generic, FontId> = {
	sans: 'geist',
	serif: 'source-serif-4',
	mono: 'geist-mono',
	rounded: 'nunito'
};

export interface ResolvedFont {
	id: FontId;
	family: string;
	generic: Generic;
	/** The complete `font-family` value: the font, then the system fonts of its generic. */
	stack: string;
}

const isGeneric = (value: unknown): value is Generic =>
	typeof value === 'string' && Object.hasOwn(genericStacks, value);

const normalize = (name: string) =>
	name
		.toLowerCase()
		.replace(/\bvariable\b/, '')
		.replace(/[^a-z0-9]/g, '');

/** A font of the set by stored family name (case, spaces and a `Variable` suffix do not matter). */
export function findFont(family: unknown): FontDefinition | undefined {
	if (typeof family !== 'string' || !family) return undefined;
	const wanted = normalize(family);
	return Object.values(fonts).find((font) => normalize(font.family) === wanted);
}

/**
 * A stored `{ family, generic }` as a font of the set. A known family wins. Otherwise the default
 * font of the generic is used (unknown generic: `sans`), so an unknown family degrades to its
 * generic.
 */
export function resolveFont(
	font: { family?: unknown; generic?: unknown } | undefined
): ResolvedFont {
	const definition =
		findFont(font?.family) ?? fonts[defaultFonts[isGeneric(font?.generic) ? font.generic : 'sans']];
	return {
		id: definition.id,
		family: definition.family,
		generic: definition.generic,
		stack: `'${definition.cssFamily}', ${genericStacks[definition.generic]}`
	};
}
