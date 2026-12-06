/** Contrast of a resolved theme: every pair of text and the surface it is drawn on. */
import { contrast } from './color.ts';
import type { ColorTokens } from './presets.ts';
import { over, tokenColor, type ResolvedTheme } from './theme.ts';

type Token = Exclude<keyof ColorTokens, 'cardShadow'>;

export interface ContrastPair {
	scheme: 'light' | 'dark';
	text: Token;
	/** The surfaces from the top one down to the page; translucent ones are blended. */
	on: Token[];
	/** WCAG 2 contrast ratio, 1 to 21. */
	ratio: number;
}

/** WCAG 2 AA for normal text. */
export const AA = 4.5;

const CARD_TEXT = ['Text', 'Heading', 'Body', 'TextMuted', 'Link'] as const;

/** Text role → the stack of surfaces under it. */
const PAIRS: [Token, Token[]][] = [
	['text', ['pageBg']],
	['textMuted', ['pageBg']],
	['link', ['pageBg']],
	// A card with the default surface, and a transparent one (the same text on the page).
	...CARD_TEXT.flatMap((role): [Token, Token[]][] => [
		[`card${role}`, ['cardBg', 'pageBg']],
		[`card${role}`, ['pageBg']],
		[`cardAccent${role}`, ['cardAccentBg', 'pageBg']]
	]),
	['cardText', ['cardInsetBg', 'cardBg', 'pageBg']],
	['cardAccentText', ['cardAccentInsetBg', 'cardAccentBg', 'pageBg']],
	['labelText', ['labelBg', 'cardBg', 'pageBg']],
	['cardAccentLabelText', ['cardAccentLabelBg', 'cardAccentBg', 'pageBg']],
	['buttonText', ['buttonBg', 'pageBg']]
];

/**
 * The contrast of every text role on its surface, in both schemes (or the one a fixed scheme
 * uses). An editor can use this to warn about a colour choice; the tests use it for every preset.
 */
export function contrastPairs(theme: ResolvedTheme): ContrastPair[] {
	const schemes = theme.scheme === 'auto' ? (['light', 'dark'] as const) : [theme.scheme];
	const pairs: ContrastPair[] = [];
	for (const scheme of schemes) {
		for (const [text, on] of PAIRS) {
			let backdrop = { r: 255, g: 255, b: 255 };
			for (const surface of [...on].reverse()) {
				backdrop = over(tokenColor(theme, scheme, surface), backdrop);
			}
			const ratio = contrast(over(tokenColor(theme, scheme, text), backdrop), backdrop);
			pairs.push({ scheme, text, on, ratio: Math.round(ratio * 100) / 100 });
		}
	}
	return pairs;
}
