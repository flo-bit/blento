/** Optional inline presentation fields. Rendering never needs the editor catalog. */
import {
	accentNames,
	contrast,
	mergeTheme,
	oklchTo8bit,
	paletteName,
	type ResolvedTheme,
	type ThemeColor,
	type ThemeInput
} from '@atmo-dev/kit/page-theme';

export function color(value: unknown): ThemeColor | undefined {
	const { r, g, b, name } = (value ?? {}) as ThemeColor;
	if (![r, g, b].every((n) => Number.isInteger(n) && n >= 0 && n <= 255)) return;
	return { r, g, b, ...(paletteName(name) && { name }) };
}
export function sameColor(a?: ThemeColor, b?: ThemeColor) {
	return !!a && !!b && a.r === b.r && a.g === b.g && a.b === b.b && a.name === b.name;
}
function rgb({ r, g, b }: ThemeColor) {
	return `rgb(${r} ${g} ${b})`;
}
const white = { r: 255, g: 255, b: 255 },
	black = { r: 0, g: 0, b: 0 };
const surfaces = ['grid', 'dots', 'lines', 'grain', 'glow'];
// Keep the editor catalog out of the renderer. A preset can back several designs.
const cardThemes = [
	'Swiss',
	'Paperback',
	'Candy',
	'Terminal',
	'Blueprint',
	'Scrapbook',
	'Brutalist',
	'Museum',
	'Midnight',
	'Postcard',
	'Wobbly',
	'Minimal'
];
function object(value: unknown) {
	return (value && typeof value === 'object' && !Array.isArray(value) ? value : {}) as Record<
		string,
		unknown
	>;
}
function pick(value: unknown, options: string[]) {
	return options.find((v) => v === value);
}

/** Resolve the same paired palette for the page and its static share card. */
export function designColors(
	palette: Record<string, unknown>,
	theme: ResolvedTheme,
	mode: 'light' | 'dark'
) {
	const original = object(palette.source === 'dark' ? palette.dark : palette.light);
	// The ordinary Kit fields remain authoritative when an advanced control or a page
	// replaces a seed. Only paired defaults follow the scheme automatically.
	const baseOverride = palette.customBase === true || !sameColor(color(original.paper), theme.base);
	const accentOverride =
		palette.customAccent === true || !sameColor(color(original.accent), theme.accent);
	const roles = object(palette[mode]);
	let paper = color(roles.paper),
		card = color(roles.card),
		ink = color(roles.ink);
	const accent = accentOverride ? theme.accent : color(roles.accent);
	const secondary = color(palette.secondary) ?? color(roles.secondary) ?? accent;
	if (!paper || !card || !ink || !accent || !secondary) return;
	if (baseOverride || contrast(ink, paper) < 4.5 || contrast(ink, card) < 4.5) {
		const ramp = theme.base.ramp;
		const dark = mode === 'dark';
		paper = oklchTo8bit(ramp[dark ? 900 : 100]);
		card = oklchTo8bit(ramp[dark ? 950 : 50]);
		ink = oklchTo8bit(ramp[dark ? 50 : 950]);
	}
	return { paper, card, ink, accent, secondary };
}

export function designStyle(site: unknown, page: unknown, theme: ResolvedTheme, selector: string) {
	const merged = mergeTheme(site as ThemeInput, page as ThemeInput) as Record<string, unknown>;
	const finish = object(merged.designFinish),
		palette = object(merged.designPalette);
	const attributes: Record<string, string> = {};
	const name = pick(merged.designName, cardThemes);
	if (name) attributes['data-card-theme'] = name;
	let css = '';
	const weight = finish.weight;
	if (typeof weight === 'number' && Number.isInteger(weight) && weight >= 100 && weight <= 900) {
		attributes['data-design'] = '';
		const hints = {
			texture: pick(finish.texture, surfaces),
			rule: pick(finish.rule, ['solid', 'double', 'dashed']),
			outline: pick(finish.outline, ['ink', 'secondary', 'muted', 'subtle']),
			// The Cards control changes the surface, not the saved design finish.
			// Keep the shadow available if they switch back, but not on Flat or Border.
			shadow:
				name && theme.surface !== 'elevated'
					? undefined
					: pick(finish.shadow, ['block', 'lift', 'halo'])
		};
		for (const [key, value] of Object.entries(hints)) if (value) attributes[`data-${key}`] = value;
		const border =
			[1, 2, 3].find((n) => n === finish.border) ?? (name && theme.surface === 'bordered' ? 1 : 0);
		css += `${selector} { --theme-heading-weight: ${weight}; --theme-title-weight: ${weight}; --design-case: ${pick(finish.casing, ['lowercase', 'uppercase']) ?? 'none'}; --design-slant: ${finish.italic === true ? 'italic' : 'normal'}; --theme-card-border-width: ${border}px; }\n`;
	}
	for (const mode of ['light', 'dark'] as const) {
		if (theme.scheme !== 'auto' && theme.scheme !== mode) continue;
		const colors = designColors(palette, theme, mode);
		if (!colors) break;
		const { paper, card, ink, accent, secondary } = colors;
		const dark = mode === 'dark';
		const on = contrast(black, accent) > contrast(white, accent) ? 'black' : 'white';
		const target =
			theme.scheme !== 'auto' || !dark
				? selector
				: `${selector}.dark, .dark ${selector}:not(.light)`;
		attributes['data-design-colors'] = '';
		if (name === 'Wobbly') {
			const onSecondary =
				contrast(black, secondary) > contrast(white, secondary) ? 'black' : 'white';
			css += `${target} { --design-on-secondary: ${onSecondary}; }\n`;
		}
		css += `${target} { --design-paper: ${rgb(paper)}; --design-panel: ${rgb(card)}; --design-ink: ${rgb(ink)}; --design-accent: ${rgb(accent)}; --design-secondary: ${rgb(secondary)}; --design-on: ${on}; --theme-page-bg: ${rgb(paper)}; --theme-text: ${rgb(ink)}; }\n`;
	}
	if ('data-design-colors' in attributes) {
		if (name === 'Wobbly') {
			// A different radius chosen in the editor replaces the irregular grid edges.
			if (merged.cardRadius === 'xl' || !merged.cardRadius) attributes['data-shaped-cards'] = '';
		}
		// Kit re-resolves all colors on each card. Named and custom card ramps keep those
		// local roles, even when the site uses a literal accent outside the Kit ramp.
		const local = ['custom', ...accentNames].map((name) => `.${name}`).join(',');
		css += `${selector}, ${selector} [data-theme-scope]:not(${local}) {
 --theme-card-accent-bg: var(--design-accent);
 --theme-card-accent-text: var(--design-on);
 --theme-card-accent-text-muted: var(--design-on);
 --theme-card-accent-body: var(--design-on);
 --theme-card-accent-heading: var(--design-on);
 --theme-card-accent-link: var(--design-on);
 --theme-card-accent-inset-bg: color-mix(in srgb,var(--design-on) 8%,transparent);
 --theme-button-bg: var(--design-accent);
 --theme-button-text: var(--design-on);
}\n`;
	}
	return { css, attributes };
}
