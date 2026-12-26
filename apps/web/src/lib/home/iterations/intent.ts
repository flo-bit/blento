import type { Choice } from '#lib/page-editor/design/catalog.ts';
import type { LayoutId } from './SwitcherLayouts.ts';

// A signed-in click travels only through the current SPA navigation. No account data
// goes to the shared guest store, the address, history, or another tab.
let pending: { did: string; layout: LayoutId; choice: Choice } | undefined;
export function requestStarter(did: string, layout: LayoutId, choice: Choice) {
	const intent = { did, layout, choice };
	pending = intent;
	return () => {
		if (pending === intent) pending = undefined;
	};
}
export function takeStarter(did: string) {
	const intent = pending;
	pending = undefined;
	return intent?.did === did ? intent : undefined;
}
