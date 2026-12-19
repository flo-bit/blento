/**
 * The selected template and theme, shared between first paint and the interactive picker.
 */
import { siteTheme } from '#lib/atmo/theme.ts';
import { storedTheme } from './preview-theme.ts';
import { effective, readPicked, writePicked, type Picked } from './preview-choice.ts';
import { readLayout, type LayoutId } from './SwitcherLayouts.ts';

export type HomeState = { layout: LayoutId; picked: Picked; chosen: boolean };

export function readHome(params: Pick<URLSearchParams, 'get' | 'has'>): HomeState {
	return {
		layout: readLayout(params.get('layout')),
		picked: readPicked(params),
		// Someone who arrives with a layout in the address has already chosen one.
		chosen: params.has('layout')
	};
}

/** The homepage address of a state, keeping parameters it does not own. */
export function homeHref(
	url: Pick<URL, 'pathname' | 'search'>,
	{ layout, picked }: Omit<HomeState, 'chosen'>
) {
	const params = new URLSearchParams(url.search);
	params.set('layout', layout);
	writePicked(params, picked);
	params.delete('page'); // Old links may refer to a page inside a starter.
	return `${url.pathname}?${params}`;
}

export const homeChoice = (state: Pick<HomeState, 'layout' | 'picked'>) =>
	effective(state.layout, state.picked);

/** The theme a starter stores, as the published page writes it. */
export function homeTheme(params: Pick<URLSearchParams, 'get' | 'has'>) {
	return siteTheme(storedTheme(homeChoice(readHome(params))));
}
