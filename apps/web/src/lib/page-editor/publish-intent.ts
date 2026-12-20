// A hint about which local draft to review, never a credential or permission to write.
// Only the nonce travels through OAuth's per-flow returnTo. The revision stays in this tab.
const key = 'atmo:publish';
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const lifetime = 10 * 60_000;

export function cancelPublish() {
	try {
		sessionStorage.removeItem(key);
	} catch {
		// No storage access also prevents a handoff.
	}
}

export function publishReturn(revision?: string) {
	try {
		sessionStorage.removeItem(key);
		if (revision && uuid.test(revision)) {
			const nonce = crypto.randomUUID();
			sessionStorage.setItem(key, JSON.stringify({ nonce, revision, created: Date.now() }));
			return `/login?publish=${nonce}`;
		}
	} catch {
		// Storage unavailable: keep normal sign-in and the explicit import choice.
	}
	return '/login';
}

// The OAuth client also returns here with ?error on denial, even with an older
// session cookie. Forward exactly one success parameter, bound to the signed-in DID.
export function publishFragment(search: URLSearchParams, did: string) {
	const nonce = search.get('publish');
	return search.size === 1 && nonce && uuid.test(nonce)
		? `#publish=${nonce}&owner=${encodeURIComponent(did)}`
		: '';
}

export function takePublish(hash: string, did: string): string | undefined {
	try {
		const raw = sessionStorage.getItem(key);
		sessionStorage.removeItem(key);
		if (!raw || !hash) return;
		const { nonce, revision, created } = JSON.parse(raw);
		const age = Date.now() - created;
		if (
			typeof revision === 'string' &&
			uuid.test(revision) &&
			typeof nonce === 'string' &&
			uuid.test(nonce) &&
			Number.isSafeInteger(created) &&
			age >= 0 &&
			age < lifetime &&
			hash === publishFragment(new URLSearchParams({ publish: nonce }), did)
		)
			return revision;
	} catch {
		// A missing, unreadable or unconsumable intent gives no consent.
	}
}
