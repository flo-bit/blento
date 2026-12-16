/** A design choice as a page theme whose variables and finish stay inside one element. */
import { rampVars, resolveTheme, STEPS, type ThemeInput } from '@atmo-dev/kit/page-theme';
import { designStyle } from '#lib/atmo/design.ts';
import { previewTheme } from '#lib/atmo/theme.ts';
import type { ThemeView } from '#lib/page/types.ts';
import { typeAttributes } from '#lib/page/typography.ts';
import {
	applyChoice,
	readChoice,
	type Choice,
	type Mode
} from '#lib/page-editor/design/catalog.ts';
import { paletteCss } from './preview-palette.ts';
import { pillCss, wobbly } from './wobbly.ts';

export const PREVIEW_SITE = 'home-preview';
const SCOPE = `[data-atmo-site='${PREVIEW_SITE}']`;

/** From an empty theme, so the first design is written out in full like any later one. Light and
 * dark both stay in it; `source` only says which of the two the stored seeds come from. */
export const storedTheme = (choice: Choice, source: Mode = 'light') => ({
	...applyChoice({}, readChoice({}, false), { ...choice, scheme: source }),
	scheme: 'auto'
});

/** Follows `.dark` on the root, which the app sets from the device before the first paint. */
export function choiceTheme(choice: Choice): ThemeView {
	const site = storedTheme(choice);
	// No preset id: keep the fonts, radii and surface the design just set.
	const base = previewTheme(site, '', SCOPE);
	const design = designStyle(site, undefined, resolveTheme(site as ThemeInput), SCOPE);
	// Tailwind's ramp resolves on :root; here it has to follow the preview's own base.
	const tailwind = STEPS.map((step) => `--color-base-${step}: var(--base-${step});`).join('');
	// A stored theme has one pair of ramps. Dark takes them from the palette's dark colors.
	const dark = resolveTheme(storedTheme(choice, 'dark') as ThemeInput);
	const ramps = Object.entries({
		...rampVars(dark.accent.ramp, 'accent'),
		...rampVars(dark.base.ramp, 'base')
	})
		.map(([name, value]) => `${name}: ${value};`)
		.join('');
	return {
		css: `${base.css}\n${SCOPE} {${tailwind}}\n.dark ${SCOPE} {${ramps}}\n${design.css}\n${paletteCss(choice, SCOPE)}${
			choice.design === wobbly ? `\n${pillCss(choice, SCOPE)}` : ''
		}`,
		scheme: base.scheme,
		attributes: { ...base.attributes, ...typeAttributes(site), ...design.attributes }
	};
}
