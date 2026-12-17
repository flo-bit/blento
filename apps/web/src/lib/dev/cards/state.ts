/**
 * The playground's state, all in the URL, so every view is a link. Defaults are left out.
 */
import { accentNames, baseNames, presetIds, type PresetId } from '@atmo-dev/kit/page-theme';
import { entryOf } from '#lib/gallery/catalog.ts';

export const VIEWS = ['desktop', 'mobile'] as const;
export const SCHEMES = ['light', 'dark'] as const;
export const COLORS = ['default', 'base', 'accent', 'transparent'] as const;
export const SOURCES = ['saved', 'live'] as const;

export interface State {
	/** An entry id; empty: the gallery. */
	card: string;
	example: string;
	q: string;
	view: (typeof VIEWS)[number];
	scheme: (typeof SCHEMES)[number];
	preset: PresetId;
	accent: string;
	base: string;
	color: (typeof COLORS)[number];
	source: (typeof SOURCES)[number];
	/** A pasted URL, handle or AT URI to preview instead of the example. */
	input: string;
}

export const DEFAULTS: State = {
	card: '',
	example: '',
	q: '',
	view: 'desktop',
	scheme: 'light',
	preset: 'classic-1',
	accent: 'pink',
	base: 'stone',
	color: 'default',
	source: 'saved',
	input: ''
};

const pick = <T extends string>(list: readonly T[], value: string | null, fallback: T) =>
	list.includes(value as T) ? (value as T) : fallback;

export function readState(params: Pick<URLSearchParams, 'get'>): State {
	const card = params.get('card') ?? '';
	return {
		card: entryOf(card) ? card : '',
		example: params.get('example') ?? '',
		q: params.get('q') ?? '',
		view: pick(VIEWS, params.get('view'), DEFAULTS.view),
		scheme: pick(SCHEMES, params.get('scheme'), DEFAULTS.scheme),
		preset: pick(presetIds, params.get('preset'), DEFAULTS.preset),
		accent: pick(accentNames, params.get('accent'), DEFAULTS.accent),
		base: pick(baseNames, params.get('base'), DEFAULTS.base),
		color: pick(COLORS, params.get('color'), DEFAULTS.color),
		source: pick(SOURCES, params.get('source'), DEFAULTS.source),
		input: (params.get('input') ?? '').slice(0, 500)
	};
}

export function queryOf(state: State): string {
	const params = new URLSearchParams();
	for (const key of Object.keys(DEFAULTS) as (keyof State)[])
		if (state[key] !== DEFAULTS[key]) params.set(key, state[key]);
	const query = params.toString();
	return query ? `?${query}` : '';
}
