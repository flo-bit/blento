/**
 * The site's theme through `@blento/atmo-theme`: stored `page.atmo.theme` values in, one stylesheet
 * of CSS variables out (`--accent-*`, `--base-*`, `--theme-*` on `:root`). The renderer's
 * stylesheet (`view/theme.css`) maps the components onto the `--theme-*` variables.
 */
import {
	accentNames,
	isPresetId,
	nodeColorVars,
	paletteName,
	presets,
	resolveTheme,
	themeAttributes,
	themeToCss,
	type ThemeInput
} from '@blento/atmo-theme';
import type { ThemeView } from './types.ts';

const ACCENTS = new Set<string>(accentNames);

/**
 * Site theme with the page's fields replacing the site's, field by field. `preview` is a preset id
 * that replaces the look (fonts, radii, surface, density) but keeps the site's colours; local
 * development only.
 */
export function siteTheme(site: unknown, page?: unknown, preview?: string | null): ThemeView {
	const look = isPresetId(preview) ? { preset: preview, ...presets[preview].values } : undefined;
	const theme = resolveTheme(site as ThemeInput, { ...(page as ThemeInput), ...look });
	const css = themeToCss(theme, { dark: 'class' });
	const { class: scheme, ...attributes } = themeAttributes(theme);
	return { css, scheme, attributes };
}

/** `sha256-…` of a `<style>` body, for a Content-Security-Policy. */
export async function sha256(text: string): Promise<`sha256-${string}`> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	return `sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}`;
}

/**
 * A node's own colour. An accent palette name stays a class name (Kit's theme has one per accent);
 * any other colour becomes inline ramp variables.
 */
export function nodeColor(color: unknown): { name?: string; style?: string } {
	const name = paletteName((color as { name?: unknown } | null | undefined)?.name);
	if (name && ACCENTS.has(name)) return { name };
	const vars = Object.entries(nodeColorVars(color as never));
	return vars.length ? { style: vars.map(([key, value]) => `${key}:${value};`).join('') } : {};
}
