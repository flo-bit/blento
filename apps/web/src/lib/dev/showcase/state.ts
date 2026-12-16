/**
 * The card showcase's state, all in the URL (`/dev/cards?card=…&size=…&view=…&theme=…`), so one
 * address always shows the same cards. Defaults are left out of the URL.
 */
import { FIXTURES } from '../../../../e2e/fixtures/corners/cards.ts';

export const CARDS = [...new Set(FIXTURES.map((card) => card.type))].sort();
export const SIZES = ['default', 'small', 'wide', 'tall', 'large'] as const;
const VIEWS = ['desktop', 'mobile'] as const;
const THEMES = ['light', 'dark', 'accent'] as const;

export interface State {
	card: string;
	size: (typeof SIZES)[number];
	view: (typeof VIEWS)[number];
	theme: (typeof THEMES)[number];
	/** Inside the viewport frame: the cards only. */
	frame: boolean;
}

const DEFAULTS: State = {
	card: 'all',
	size: 'default',
	view: 'desktop',
	theme: 'light',
	frame: false
};
const pick = <T extends string>(list: readonly T[], value: string | null, fallback: T) =>
	list.includes(value as T) ? (value as T) : fallback;

export function readState(params: URLSearchParams): State {
	const card = params.get('card');
	return {
		card: card && CARDS.includes(card) ? card : 'all',
		size: pick(SIZES, params.get('size'), 'default'),
		view: pick(VIEWS, params.get('view'), 'desktop'),
		theme: pick(THEMES, params.get('theme'), 'light'),
		frame: params.get('frame') === '1'
	};
}

export function queryOf(state: State): string {
	const params = new URLSearchParams();
	for (const key of ['card', 'size', 'view', 'theme'] as const)
		if (state[key] !== DEFAULTS[key]) params.set(key, state[key]);
	const query = params.toString();
	return query ? `?${query}` : '';
}

/** Desktop grid units of a size preset (`page-editor/canvas/rules.ts` PRESETS). */
export const SIZE_CELLS = { small: [2, 2], wide: [4, 2], tall: [2, 4], large: [4, 4] } as const;
