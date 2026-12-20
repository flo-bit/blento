import { publishFragment, publishReturn } from '#lib/page-editor/publish-intent.ts';
import { did, editor } from './paths.mjs';
export { did, handle, editor, site, local } from './paths.mjs';

// Only the fixture bundle sees these replacements for indexedDB and localStorage. A fresh
// namespace also fences off autosaves from tabs left open across a reset.
const key = 'atmo-publish-sandbox';
const storage = window.localStorage;
const generation = storage.getItem(key) ?? crypto.randomUUID();
storage.setItem(key, generation);
const prefix = `${key}:${generation}:`;
const preferences = {
	getItem: (name: string) => storage.getItem(prefix + name),
	setItem: (name: string, value: string) => storage.setItem(prefix + name, value),
	removeItem: (name: string) => storage.removeItem(prefix + name)
};
Object.assign(globalThis, {
	sandboxDatabases: {
		open: (name: string, version?: number) => window.indexedDB.open(prefix + name, version)
	},
	sandboxPreferences: preferences
});
export const signedIn = () => preferences.getItem('signed-in') === 'yes';
export function signIn(revision?: string) {
	// Use the app's returnTo and successful server redirect logic, not an import flag.
	const url = new URL(publishReturn(revision), location.origin);
	preferences.setItem('signed-in', 'yes');
	location.assign(editor + publishFragment(url.searchParams, did));
}
// A confirmed reset has already removed the draft. Do not ask again on beforeunload.
function restart(url: string) {
	window.addEventListener('beforeunload', (event) => event.stopImmediatePropagation(), {
		capture: true,
		once: true
	});
	location.replace(url);
}
export function reset() {
	if (!confirm('Reset this sandbox? Its drafts, images and published site will be removed.'))
		return;
	storage.setItem(key, crypto.randomUUID());
	for (const name of ['signed-in', 'address', 'page-editor:several-sections'])
		preferences.removeItem(name);
	for (const name of ['repo', 'atmo-page-trial', 'page-editor-v3'])
		window.indexedDB.deleteDatabase(prefix + name);
	restart('/?layout=gallery');
}
addEventListener('storage', (event) => {
	if (event.key === key) restart(location.href);
	else if (event.key === prefix + 'signed-in') location.reload();
});
addEventListener('pageshow', (event) => {
	if (event.persisted) location.reload();
});

// Only the account operations needed by the UI. Never forward a request to an API.
export function account(url: URL, init: RequestInit) {
	if (!signedIn() || new Headers(init.headers).get('x-expected-did') !== did) return;
	if (url.pathname === '/api/session' && init.method === 'DELETE') {
		preferences.removeItem('signed-in');
		return Response.json({ ok: true });
	}
	if (url.pathname === '/api/share-address' && init.method === 'GET') return Response.json(null);
	if (url.pathname !== '/api/subdomain' || !['GET', 'POST', 'DELETE'].includes(init.method ?? ''))
		return;
	if (init.method === 'POST') {
		if (sessionStorage.getItem('sandbox:refuse-claim')) {
			sessionStorage.removeItem('sandbox:refuse-claim');
			return Response.json({ error: 'Could not claim this name.' }, { status: 409 });
		}
		preferences.setItem('address', JSON.parse(String(init.body)).name);
	}
	if (init.method === 'DELETE') preferences.removeItem('address');
	return Response.json({ name: preferences.getItem('address') ?? undefined, available: true });
}
