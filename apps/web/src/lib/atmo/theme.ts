/**
 * The site's theme through `@atmo-dev/kit/page-theme`: stored `page.atmo.theme` values in, one stylesheet
 * of CSS variables out (`--accent-*`, `--base-*`, `--theme-*` on `:root`). The renderer's
 * stylesheet (`view/theme.css`) maps the components onto the `--theme-*` variables.
 */
import {
	isPresetId,
	presets,
	rampVars,
	STEPS,
	resolveTheme as resolveKitTheme,
	themeAttributes,
	themeToCss,
	type ThemeInput
} from '@atmo-dev/kit/page-theme';
import type { ThemeView } from '#lib/page/types.ts';
import { designStyle } from './design.ts';
import { typeAttributes } from '#lib/page/typography.ts';

// Keep the site's full-strength accent in dark mode, including on cards with their own
// palette. Minimal's pale foreground is intended for its near-black accent surface.
function resolveTheme(site: ThemeInput, page?: ThemeInput) {
	const theme = resolveKitTheme(site, page);
	const dark = { ...theme.tokens.dark, cardAccentBg: 'accent-500' as const };
	if (theme.preset === 'minimal-1') {
		Object.assign(dark, {
			cardAccentText: 'base-950',
			cardAccentHeading: 'base-950',
			cardAccentBody: 'base-950',
			cardAccentTextMuted: 'base-900',
			cardAccentLink: 'accent-950',
			cardAccentInsetBg: 'white/50'
		});
	}
	return { ...theme, tokens: { ...theme.tokens, dark } };
}

/**
 * Site theme with the page's fields replacing the site's, field by field. `preview` is a preset id
 * that replaces the look (fonts, radii, surface, density) but keeps the site's colours; local
 * development only.
 */
export function siteTheme(site: unknown, page?: unknown, preview?: string | null): ThemeView {
	const look = isPresetId(preview) ? { preset: preview, ...presets[preview].values } : undefined;
	const theme = resolveTheme(site as ThemeInput, { ...(page as ThemeInput), ...look });
	const design = designStyle(site, page, theme, ':root');
	const css = themeToCss(theme, { dark: 'class' }) + design.css;
	const { class: scheme, ...attributes } = themeAttributes(theme);
	return {
		css,
		scheme,
		attributes: { ...attributes, ...typeAttributes(site, page), ...design.attributes }
	};
}

/** The editor's page wrapper: the site's theme applies inside it, the edit chrome stays outside. */
export const EDITOR_SCOPE = "[data-atmo-site='editor']";

/**
 * The site's theme for the editor. The variables go on the page wrapper, not on `:root`, so the
 * bars and panels around the page keep a neutral base whatever the site's. Only the accent ramp
 * is also set on `:root`: the chrome's buttons and focus rings use the site's accent, as before.
 */
export function editorTheme(site: unknown, page?: unknown, chromeSite: unknown = site): ThemeView {
	const theme = resolveTheme(site as ThemeInput, page as ThemeInput);
	const accent = Object.entries(
		rampVars(
			(chromeSite === site ? theme : resolveTheme(chromeSite as ThemeInput, page as ThemeInput))
				.accent.ramp,
			'accent'
		)
	)
		.map(([name, value]) => `\t${name}: ${value};`)
		.join('\n');
	// Variables that are defined through the ramps on `:root` (Tailwind's `--color-base-*`, Kit's
	// in-between shades) resolve there; inside the page they must follow the site's base.
	const derived = [
		...STEPS.map((step) => `\t--color-base-${step}: var(--base-${step});`),
		'\t--base-925: color-mix(in srgb, var(--base-900) 50%, var(--base-950));',
		'\t--base-975: color-mix(in srgb, var(--base-950) 80%, black);'
	].join('\n');
	// Card swatches live in a portal outside the canvas. Give just the samples
	// the same color roles, including the page's explicit light or dark scheme.
	const selector = `:is(${EDITOR_SCOPE}, [data-card-palette])`;
	const design = designStyle(site, page, theme, selector);
	const css =
		themeToCss(theme, { selector, dark: 'class' }) +
		`${EDITOR_SCOPE} {\n${derived}\n}\n:root {\n${accent}\n}\n`;
	const { class: scheme, ...attributes } = themeAttributes(theme);
	return {
		css: css + design.css,
		scheme,
		attributes: { ...attributes, ...typeAttributes(site, page), ...design.attributes }
	};
}

/**
 * The site's theme with another preset's look, its variables on `selector`: a small preview of
 * each preset in the theme picker. The site's colours and scheme stay.
 */
export function previewTheme(site: unknown, preset: string, selector: string): ThemeView {
	const look = isPresetId(preset) ? { preset, ...presets[preset].values } : {};
	const theme = resolveTheme({ ...(site as ThemeInput), ...look });
	const css = themeToCss(theme, { selector, dark: 'class' });
	const { class: scheme, ...attributes } = themeAttributes(theme);
	return { css, scheme, attributes };
}

/**
 * Applies a stylesheet as a constructed sheet (not an inline `<style>`, which a CSP would have to
 * allow), and removes the server's `<style data-atmo-theme>` it replaces. Returns the cleanup.
 */
export function adoptCss(css: string): () => void {
	const sheet = new CSSStyleSheet();
	sheet.replaceSync(css);
	document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
	document.querySelector('style[data-atmo-theme]')?.remove();
	return () => {
		document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
	};
}

/** `sha256-…` of a `<style>` body, for a Content-Security-Policy. */
export async function sha256(text: string): Promise<`sha256-${string}`> {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	return `sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}`;
}

export { nodeColor } from '#lib/page/theme.ts';
