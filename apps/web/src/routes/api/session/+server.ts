import { json } from '@sveltejs/kit';

/**
 * Who is signed in, for the browser (`auth.svelte.ts`). Pages carry no per-visitor data, so the
 * edit button and the avatar come from here, and only for a browser with the `signed_in` hint.
 */
export function GET({ locals }) {
	return json({ did: locals.did ?? null }, { headers: { 'Cache-Control': 'private, no-store' } });
}
