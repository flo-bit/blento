/**
 * The signed-in hint: a cookie the browser can read, so a page knows whether to ask
 * `/api/session` who is signed in. It holds no secret and grants nothing; the OAuth cookies stay
 * HttpOnly. A visitor without it makes no session request, and a page's HTML is the same for
 * everyone (planning/page-cache.md §7.1).
 */
export const HINT_COOKIE = 'signed_in';
/** The session cookie's lifetime (`@svelte-atproto/oauth`'s default): the hint never outlives it by much. */
export const HINT_MAX_AGE = 15_552_000;

/** The session cookie of `@svelte-atproto/oauth`. */
const SESSION_COOKIE = 'did';

function cookieValue(header: string, name: string): string | undefined {
	for (const part of header.split(';')) {
		const index = part.indexOf('=');
		if (index > 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
	}
}

/** Whether a `Cookie` header (or `document.cookie`) carries the hint. */
export function hasHint(cookie: string): boolean {
	return cookieValue(cookie, HINT_COOKIE) === '1';
}

/**
 * Whether the request ends signed in, signed out, or unknown (a session cookie whose restoration
 * failed for now: the hint stays as it is).
 * - `current`: the session cookie as the request ends (`event.cookies.get`, which sees what the
 *   sign-in library set or deleted during the request);
 * - `sent`: the one the browser sent.
 */
export function sessionState({
	did,
	current,
	sent
}: {
	did: string | null | undefined;
	current: string | undefined;
	sent: string | undefined;
}): boolean | undefined {
	if (!current) return false;
	if (did || current !== sent) return true;
	return undefined;
}

/** The hint change that brings it in line with `signedIn`, or undefined when it already is. */
export function hintChange(
	requestCookies: string,
	signedIn: boolean | undefined
): { value: '1' | ''; maxAge: number } | undefined {
	if (signedIn === undefined || signedIn === hasHint(requestCookies)) return undefined;
	return signedIn ? { value: '1', maxAge: HINT_MAX_AGE } : { value: '', maxAge: 0 };
}

/** Cookie options of the hint: readable by the page, so not HttpOnly. */
export const hintOptions = (secure: boolean) => ({
	path: '/',
	httpOnly: false,
	sameSite: 'lax' as const,
	secure
});

/** The session cookie the browser sent. */
export const sentSession = (requestCookies: string) => cookieValue(requestCookies, SESSION_COOKIE);
export { SESSION_COOKIE };

/** Browser side: drops the hint (after signing out). */
export function clearHint(): void {
	document.cookie = `${HINT_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}
