import { SingleFlight } from '../helpers/single-flight';
import { subdomainOf, subdomainOwner } from './store';

// Isolate-local: a claim, release or revoke reaches every isolate within this time (plus the
// 60 s public page cache).
const HIT_MS = 60_000;
const MISS_MS = 30_000;
const owners = new Map<string, { did: string | undefined; expires: number }>();
const flight = new SingleFlight();

/** The DID that claimed `name`, or undefined. Throws on database errors (not cached). */
export async function resolveSubdomain(
	platform: Readonly<App.Platform> | undefined,
	name: string
): Promise<string | undefined> {
	const db = platform?.env?.SUBDOMAINS_DB;
	if (!db) return;
	const cached = owners.get(name);
	if (cached && cached.expires > Date.now()) return cached.did;
	return flight.run(`subdomain:${name}`, async () => {
		const did = await subdomainOwner(db, name);
		if (owners.size >= 1024) owners.delete(owners.keys().next().value!);
		owners.set(name, { did, expires: Date.now() + (did ? HIT_MS : MISS_MS) });
		return did;
	});
}

/** After a change in this isolate, do not serve the old owner from memory. */
export function forgetSubdomain(did: string, ...changed: (string | undefined)[]) {
	names.delete(did);
	for (const name of changed) if (name) owners.delete(name);
}

const names = new Map<string, { name: string | undefined; expires: number }>();

/** The name `did` has claimed, for canonical links. Never throws: links are not worth a 500. */
export async function subdomainNameOf(
	platform: Readonly<App.Platform> | undefined,
	did: string
): Promise<string | undefined> {
	const db = platform?.env?.SUBDOMAINS_DB;
	if (!db) return;
	const cached = names.get(did);
	if (cached && cached.expires > Date.now()) return cached.name;
	try {
		const name = await flight.run(`did:${did}`, () => subdomainOf(db, did));
		if (names.size >= 1024) names.delete(names.keys().next().value!);
		names.set(did, { name, expires: Date.now() + HIT_MS });
		return name;
	} catch (error) {
		console.error('failed to look up subdomain', error);
	}
}
