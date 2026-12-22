import { load, prefix, recent } from './storage.ts';

const [, , actor, generation] = location.pathname.split('/');
export const identity = (await recent()).find(
	(a) => a.generation === generation && a.did === actor
);
export const data = await load(generation);
if (!identity || !data || identity.did !== data.did || window.parent === window)
	throw Error('Open Simulation first.');
export const { did, handle } = data;
export const site = `/frame/${did}/${generation}/view`;
export const editor = `/frame/${did}/${generation}/edit`;
export const signedIn = () => true;
export function local(href: string) {
	if (!URL.canParse(href, location.href)) return false;
	const url = new URL(href, location.href);
	return (
		url.origin === location.origin &&
		!url.username &&
		!url.password &&
		(url.pathname === site || url.pathname.startsWith(site + '/'))
	);
}
const key = prefix(identity);
const storage = window.localStorage;
Object.assign(globalThis, {
	sandboxDatabases: {
		open: (name: string, version?: number) => window.indexedDB.open(key + name, version)
	},
	sandboxPreferences: {
		getItem: (name: string) => storage.getItem(key + name),
		setItem: (name: string, value: string) => storage.setItem(key + name, value),
		removeItem: (name: string) => storage.removeItem(key + name)
	}
});
