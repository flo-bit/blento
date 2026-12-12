import { setColor } from '@atmo-dev/kit/page-editor/core';
import { fonts, resolveTheme, type FontId, type PaletteName } from '@atmo-dev/kit/page-theme';
import { typeChoice, type TypeSetting } from '#lib/page/typography.ts';

type Draft = Parameters<typeof setColor>[0];
function themeOf(draft: Draft): Record<string, unknown> {
	const value = draft.site.value.theme;
	return value && typeof value === 'object' && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: {};
}
type Pair = { name: string; heading: FontId; body: FontId };
export const pairs = {
	journal: { name: 'Journal', heading: 'source-serif-4', body: 'geist' },
	studio: { name: 'Studio', heading: 'geist', body: 'source-serif-4' },
	arcade: { name: 'Arcade', heading: 'nunito', body: 'geist-mono' },
	index: { name: 'Index', heading: 'geist-mono', body: 'geist' }
} as const satisfies Record<string, Pair>;

export function applyPair(draft: Draft, pair: Pair) {
	const face = (id: FontId) => ({ family: fonts[id].family, generic: fonts[id].generic });
	draft.site.value.theme = {
		...themeOf(draft),
		headingFont: face(pair.heading),
		bodyFont: face(pair.body)
	};
}

export function setType(draft: Draft, key: TypeSetting, value: string) {
	const theme = { ...themeOf(draft) };
	if (value === 'auto') delete theme[key];
	else if (typeChoice(key, value)) theme[key] = value;
	else return;
	draft.site.value.theme = theme;
}

// Deliberate combinations, not independent dice rolls. Never change mode, shape, spacing or content.
const mixes = [
	['Journal', 'rose', 'stone', pairs.journal],
	['Honeycomb', 'amber', 'taupe', pairs.journal],
	['Afterglow', 'orange', 'neutral', pairs.studio],
	['Daybreak', 'sky', 'slate', pairs.studio],
	['Lemon pop', 'yellow', 'zinc', pairs.arcade],
	['Bubblegum', 'pink', 'mauve', pairs.arcade],
	['Blueprint', 'cyan', 'gray', pairs.index],
	['Highlighter', 'lime', 'neutral', pairs.index]
] as const satisfies readonly [string, PaletteName, PaletteName, Pair][];

export function mixName(current: ReturnType<typeof resolveTheme>) {
	return mixes.find(
		([, accent, base, pair]) =>
			accent === current.accent.name &&
			base === current.base.name &&
			pair.heading === current.headingFont.id &&
			pair.body === current.bodyFont.id
	)?.[0];
}

export function surprise(draft: Draft) {
	const current = resolveTheme(themeOf(draft));
	const choices = mixes.filter(
		([, accent, , pair]) =>
			accent !== current.accent.name && pair.heading !== current.headingFont.id
	);
	const [, accent, base, pair] = choices[Math.floor(Math.random() * choices.length)];
	setColor(draft, 'accent', accent);
	setColor(draft, 'base', base);
	applyPair(draft, pair);
}
