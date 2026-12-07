/**
 * "This repository has no `page.atmo.site/self`", remembered for a few minutes: in KV
 * (`USER_DATA_CACHE`, key `nosite:<did>`) and per isolate. No indexed site has the record yet, and
 * without this every render of every legacy site asks its PDS (0.3–1 s) to learn that.
 *
 * `forgetSiteAbsence` drops it when the account writes (`contrail.notify` after each write, in
 * `repo.remote.ts`), so a site that moves to page.atmo shows at once in the location that wrote
 * it. KV is eventually consistent: elsewhere the old answer can last up to ABSENT_TTL plus KV's
 * own propagation (about a minute).
 */
const ABSENT_TTL = 300;
const PREFIX = 'nosite:';
const memory = new Map<string, number>();

const kvOf = (platform: App.Platform | undefined) => platform?.env?.USER_DATA_CACHE;

export async function siteAbsent(platform: App.Platform | undefined, did: string) {
	const until = memory.get(did);
	if (until !== undefined) {
		if (until > Date.now()) return true;
		memory.delete(did);
	}
	const kv = kvOf(platform);
	if (!kv) return false;
	try {
		const value = await kv.get(PREFIX + did);
		if (!value) return false;
		// The KV entry's own deadline: an entry KV keeps a little longer does not count.
		const expires = Number(value);
		if (!(expires > Date.now())) return false;
		remember(did, expires);
		return true;
	} catch {
		return false;
	}
}

function remember(did: string, until: number) {
	memory.delete(did);
	if (memory.size >= 2000) memory.delete(memory.keys().next().value!);
	memory.set(did, until);
}

/** The PDS said the record does not exist. */
export function siteMissing(platform: App.Platform | undefined, did: string) {
	const until = Date.now() + ABSENT_TTL * 1000;
	remember(did, until);
	const kv = kvOf(platform);
	if (!kv) return;
	const write = kv.put(PREFIX + did, String(until), { expirationTtl: ABSENT_TTL }).catch(() => {});
	const waitUntil = platform?.ctx?.waitUntil;
	if (waitUntil) waitUntil.call(platform.ctx, write);
}

/** After a write by `did`: read the record again on the next render. */
export async function forgetSiteAbsence(platform: App.Platform | undefined, did: string) {
	memory.delete(did);
	await kvOf(platform)
		?.delete(PREFIX + did)
		.catch(() => {});
}
