import { SvelteURL } from 'svelte/reactivity';
import { local } from './paths.mjs';

// Templates pushes a shallow entry. Keep the guest editor mounted with its draft and undo stack.
let state = $state.raw(history.state ?? {});
window.addEventListener('popstate', () => (state = history.state ?? {}));
export const page = {
	data: {},
	get state() {
		return state;
	},
	get url() {
		return new SvelteURL(location.href);
	}
};
export function replaceState(url: string, next: unknown) {
	if (!local(url)) return;
	history.replaceState(next, '', url);
	state = history.state ?? {};
}
export function goto(
	url: string,
	options?: { shallow?: boolean; state?: unknown; replace?: boolean }
) {
	// The simulation editor may push its own template picker state, but it
	// cannot navigate to an editor URL supplied by a snapshot.
	if (!(options?.shallow && url === '') && !local(url)) return;
	if (!options?.shallow) return location.assign(url);
	if (options.replace) return replaceState(url, options.state);
	history.pushState(options.state, '', url);
	state = history.state ?? {};
}
