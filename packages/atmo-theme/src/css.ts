/** `themeToCss`: a resolved theme → CSS custom properties, light and dark. */
import { palettes } from './palettes.ts';
import type { ColorTokens } from './presets.ts';
import {
	STEPS,
	cleanColor,
	namedRamp,
	rampFor,
	type Ramp,
	type Role,
	type ThemeColor
} from './ramp.ts';
import { parseColorRef, type ResolvedTheme } from './theme.ts';

/** Attribute for an element that sets its own ramp (a card with its own colour). */
export const SCOPE_ATTRIBUTE = 'data-theme-scope';

export interface CssOptions {
	/** Where the variables are set. Default `:root`. */
	selector?: string;
	/**
	 * How a theme with scheme `auto` turns dark.
	 * - `class`: when the root has `.dark` or `data-theme="dark"` (the renderer sets it).
	 * - `media`: with the browser preference.
	 * - `both` (default): the browser preference, unless the root has `.light`/`.dark` or
	 *   `data-theme`. The same rule as Kit's `dark:` variant.
	 */
	dark?: 'class' | 'media' | 'both';
	/** Line separator. Default a newline. */
	newline?: string;
}

const kebab = (name: string) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/** The CSS value of a colour reference, through the ramp variables. */
export function refToCss(ref: string): string {
	const { source, step, alpha } = parseColorRef(ref);
	if (source === 'transparent') return 'transparent';
	if (source === 'white' || source === 'black') {
		const v = source === 'white' ? 255 : 0;
		return alpha === 1 ? source : `rgb(${v} ${v} ${v} / ${alpha})`;
	}
	const variable =
		source === 'accent' || source === 'base' ? `var(--${source}-${step})` : palettes[source][step!];
	// The same expression Tailwind compiles `bg-base-200/50` to.
	return alpha === 1 ? variable : `color-mix(in oklab, ${variable} ${alpha * 100}%, transparent)`;
}

/** `--accent-50` … `--accent-950` (or `--base-*`) for a ramp. The names Kit's theme uses. */
export function rampVars(ramp: Ramp, role: Role): Record<string, string> {
	return Object.fromEntries(STEPS.map((step) => [`--${role}-${step}`, ramp[step]]));
}

function colorVars(tokens: ColorTokens): Record<string, string> {
	const vars: Record<string, string> = {};
	for (const [name, ref] of Object.entries(tokens)) {
		vars[`--theme-${kebab(name)}`] =
			name === 'cardShadow'
				? ref.replace(/\{([^}]+)\}/g, (_: string, inner: string) => refToCss(inner))
				: refToCss(ref);
	}
	return vars;
}

export interface ThemeVars {
	/** The two ramps and the values that do not depend on the scheme. */
	shared: Record<string, string>;
	light: Record<string, string>;
	dark: Record<string, string>;
}

/** The variables as plain objects, for a renderer that writes its own rules or inline styles. */
export function themeToVars(theme: ResolvedTheme): ThemeVars {
	const shared: Record<string, string> = {
		...rampVars(theme.accent.ramp, 'accent'),
		...rampVars(theme.base.ramp, 'base')
	};
	for (const [name, value] of Object.entries(theme.tokens.shared)) {
		shared[`--theme-${kebab(name)}`] = value;
	}
	return { shared, light: colorVars(theme.tokens.light), dark: colorVars(theme.tokens.dark) };
}

const DARK = ":where(.dark, [data-theme='dark'])";
const LIGHT = ":where(.light, [data-theme='light'])";
const NOT_FORCED = ":not(:where(.light, .dark, [data-theme='light'], [data-theme='dark']))";
/** As NOT_FORCED, and no ancestor forces a scheme either. */
const NOT_FORCED_INSIDE =
	":not(:where(.light, .light *, .dark, .dark *, [data-theme='light'], [data-theme='light'] *, [data-theme='dark'], [data-theme='dark'] *))";

/**
 * A stylesheet that sets the theme's variables on `selector`.
 *
 * - `--accent-50…950`, `--base-50…950`: the two ramps (Kit's variable names, so Kit and
 *   Tailwind utilities such as `bg-base-200` keep working).
 * - `--theme-*`: one variable per role (`--theme-page-bg`, `--theme-card-radius`, …). Colour roles
 *   have a light and a dark value; the right one is active.
 * - `color-scheme`: `light` or `dark`, whichever is active.
 *
 * Colour roles are also set on any element with `data-theme-scope`, so that an element which
 * overrides the accent ramp (`nodeColorVars`) gets the roles recomputed from its own ramp.
 *
 * Scheme `light` or `dark` emits that one set. `auto` emits both; `options.dark` says what
 * switches. With a `selector` other than `:root`, a `.dark`/`.light` class (or `data-theme`) on an
 * ancestor such as `<html>` counts too, and one on the element itself wins. The output contains only values from fixed tables and numbers, never stored strings.
 */
export function themeToCss(theme: ResolvedTheme, options: CssOptions = {}): string {
	const { selector = ':root', dark = 'both', newline = '\n' } = options;
	const vars = themeToVars(theme);
	const scope = `[${SCOPE_ATTRIBUTE}]`;
	const block = (selectors: string[], declarations: Record<string, string>, indent = '') =>
		[
			`${indent}${selectors.join(`,${newline}${indent}`)} {`,
			...Object.entries(declarations).map(([name, value]) => `${indent}\t${name}: ${value};`),
			`${indent}}`
		].join(newline);
	const both = (...prefixes: string[]) =>
		prefixes.flatMap((prefix) => [prefix, `${prefix} ${scope}`]);
	// With a selector other than the root, the class may sit on an ancestor: mode-watcher and Kit
	// set `.dark` on <html> while the variables are on a wrapper. The wrapper's own `.light` wins.
	const nested = selector !== ':root';
	const darkClass = nested
		? [`${selector}${DARK}`, `${DARK} ${selector}:not(${LIGHT})`]
		: [`${selector}${DARK}`];

	const fixed = theme.scheme === 'auto' ? undefined : theme.scheme;
	const rules = [
		block([selector], { ...vars.shared, 'color-scheme': fixed ?? 'light' }),
		block(both(selector), fixed === 'dark' ? vars.dark : vars.light)
	];
	if (!fixed) {
		const darkRules = (prefixes: string[], indent = '') => [
			block(prefixes, { 'color-scheme': 'dark' }, indent),
			block(both(...prefixes), vars.dark, indent)
		];
		if (dark !== 'media') rules.push(...darkRules(darkClass));
		if (dark !== 'class') {
			const prefix =
				dark === 'both' ? `${selector}${nested ? NOT_FORCED_INSIDE : NOT_FORCED}` : selector;
			rules.push(
				['@media (prefers-color-scheme: dark) {', ...darkRules([prefix], '\t'), '}'].join(newline)
			);
		}
	}
	return rules.join(newline) + newline;
}

/**
 * Variables for an element with its own colour (a node's `style.color`): its accent ramp. Set
 * them as the element's inline style and add the `data-theme-scope` attribute.
 *
 * Takes the stored value as it is. A known palette name gives that palette; otherwise the ramp is
 * derived from the channels. Anything else (null, a string, a channel that is not a finite
 * number) gives `{}`: the element keeps the site's accent.
 */
export function nodeColorVars(color: ThemeColor | null | undefined): Record<string, string> {
	const named =
		typeof color === 'object' && color !== null
			? namedRamp((color as { name?: unknown }).name)
			: undefined;
	if (named) return rampVars(named, 'accent');
	const clean = cleanColor(color);
	return clean ? rampVars(rampFor(clean, 'accent').ramp, 'accent') : {};
}

/**
 * What to put on the root element next to the stylesheet: the `dark`/`light` class for a theme
 * with a fixed scheme (so `dark:` utilities and Kit follow it), and the preset, surface and
 * density as data attributes for selectors a renderer may want.
 */
export function themeAttributes(theme: ResolvedTheme): {
	class?: 'light' | 'dark';
	'data-preset'?: string;
	'data-surface': string;
	'data-density': string;
} {
	return {
		...(theme.scheme === 'auto' ? {} : { class: theme.scheme }),
		...(theme.preset ? { 'data-preset': theme.preset } : {}),
		'data-surface': theme.surface,
		'data-density': theme.density
	};
}
