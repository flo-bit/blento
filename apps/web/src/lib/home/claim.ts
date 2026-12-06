import { MAX_LENGTH } from '#lib/subdomains/rules.ts';

export type Availability = 'free' | 'taken' | 'unknown';

/**
 * MOCK. The availability API (`GET /api/subdomain?name=`, blento #367) is not in this branch,
 * and there it only answers signed-in people. Until a public check exists, a name that passes
 * the rules counts as free unless it is one of these examples. Set to false to remove the mock:
 * the homepage then says nothing about availability it does not know.
 */
export const MOCK_AVAILABILITY = true;
const MOCK_TAKEN = new Set(['jonas', 'flo-bit', 'florian', 'hello']);

/** Where the typed name waits while the person signs in. */
export const PENDING_CLAIM_KEY = 'atmo.page:claim';

/** What people type or paste, as a candidate name: `https://Flo Bit.atmo.page` → `flo-bit`. */
export function cleanName(input: string, root: string): string {
	let name = input.trim().toLowerCase();
	name = name.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
	if (name.endsWith(`.${root}`)) name = name.slice(0, -root.length - 1);
	return name.replace(/[\s_]+/g, '-').slice(0, MAX_LENGTH);
}

/** Asks the server whether a valid name is free. `unknown` when nobody can say. */
export async function checkAvailability(
	name: string,
	signal?: AbortSignal,
	fetcher: typeof fetch = fetch
): Promise<Availability> {
	let missing = false;
	try {
		const response = await fetcher(`/api/subdomain?name=${encodeURIComponent(name)}`, { signal });
		missing = response.status === 404;
		if (response.ok) {
			const body = (await response.json()) as { available?: unknown };
			if (typeof body.available === 'boolean') return body.available ? 'free' : 'taken';
		}
	} catch (error) {
		if (signal?.aborted) throw error;
	}
	if (missing && MOCK_AVAILABILITY) return MOCK_TAKEN.has(name) ? 'taken' : 'free';
	return 'unknown';
}
