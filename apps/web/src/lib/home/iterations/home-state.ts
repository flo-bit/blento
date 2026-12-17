/**
 * What the homepage's address says: the layout, the style and colors picked on purpose, and which
 * page of the starter is open. The server reads it for the first paint, the page for navigation.
 */
import { siteTheme } from '#lib/atmo/theme.ts';
import { storedTheme } from './preview-theme.ts';
import { effective, readPicked, writePicked, type Picked } from './preview-choice.ts';
import { readLayout, type LayoutId } from './SwitcherLayouts.ts';

/** Starter pages are site paths (`/toucan`, `/posts/<slug>`): anything else opens the home page. */
const readPath = (value: string | null) =>
	value && /^\/[\w-]+(?:\/[\w-]+)?$/.test(value) ? value : '/';

export type HomeState = { layout: LayoutId; picked: Picked; path: string; chosen: boolean };

export function readHome(params: Pick<URLSearchParams, 'get' | 'has'>): HomeState {
	return {
		layout: readLayout(params.get('layout')),
		picked: readPicked(params),
		path: readPath(params.get('page')),
		// Someone who arrives with a layout in the address has already chosen one.
		chosen: params.has('layout')
	};
}

/** The homepage address of a state, keeping parameters it does not own. */
export function homeHref(
	url: Pick<URL, 'pathname' | 'search'>,
	{ layout, picked, path }: Omit<HomeState, 'chosen'>
) {
	const params = new URLSearchParams(url.search);
	params.set('layout', layout);
	writePicked(params, picked);
	if (path === '/') params.delete('page');
	else params.set('page', path);
	return `${url.pathname}?${params}`;
}

export const homeChoice = (state: Pick<HomeState, 'layout' | 'picked'>) =>
	effective(state.layout, state.picked);

/** The theme a starter stores, as the published page writes it. */
export function homeTheme(params: Pick<URLSearchParams, 'get' | 'has'>) {
	return siteTheme(storedTheme(homeChoice(readHome(params))));
}
