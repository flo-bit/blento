import { json } from '@sveltejs/kit';
import { fetchClient } from '#lib/atmo/for-my-client.server.ts';

// The app behind a for-my activity, for cards read in the browser (its metadata has no CORS).
// Answers only the checked fields, never the document.
export async function GET({ url, fetch }) {
	const id = url.searchParams.get('id') ?? '';
	const client = id ? await fetchClient(id, fetch) : undefined;
	return json(client ?? null, {
		headers: { 'Cache-Control': client ? 'public, max-age=3600' : 'public, max-age=300' }
	});
}
