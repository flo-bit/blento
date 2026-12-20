import { error, json } from '@sveltejs/kit';
import { strictReader } from '#lib/atmo/read.server.ts';
import { storedDocument } from '#lib/page-editor/load.server.ts';

// Read through the current session, not a rendered page, a cached preview or a
// migration. The browser keeps its local edits until this whole read succeeds.
export async function GET({ request, locals }) {
	const { did, client } = locals;
	if (!did || !client || request.headers.get('x-expected-did') !== did)
		error(409, 'Account changed');
	const doc = await storedDocument(did, strictReader(client, did), true);
	if (!doc) error(404, 'No published website');
	return json(doc, { headers: { 'Cache-Control': 'private, no-store' } });
}
