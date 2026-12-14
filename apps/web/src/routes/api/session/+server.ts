import { json } from '@sveltejs/kit';
import { getAuth } from '#lib/atproto/server/oauth.ts';

/**
 * Who is signed in, for the browser (`auth.svelte.ts`). Pages carry no per-visitor data, so the
 * edit button and the avatar come from here, and only for a browser with the `signed_in` hint.
 */
export function GET({ locals }) {
	return json({ did: locals.did ?? null }, { headers: { 'Cache-Control': 'private, no-store' } });
}

/** Check the session on the request that revokes it, not in an earlier browser preflight. */
export async function DELETE({ request, locals }) {
	const headers = { 'Cache-Control': 'private, no-store' };
	if (request.headers.get('origin') !== new URL(request.url).origin)
		return json({ ok: false }, { status: 403, headers });
	if (!locals.did || request.headers.get('x-expected-did') !== locals.did)
		return json({ ok: false }, { status: 409, headers });
	await getAuth().api.logout();
	return json({ ok: true }, { headers });
}
