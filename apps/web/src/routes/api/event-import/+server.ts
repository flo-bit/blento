import { json } from '@sveltejs/kit';
import { importEvent } from '#lib/page-editor/event-import.server.ts';

const headers = { 'Cache-Control': 'private, no-store' };
export async function GET({ request, url }) {
	const site = request.headers.get('sec-fetch-site');
	if (request.headers.get('x-atmo-discovery') !== 'events' || (site && site !== 'same-origin'))
		return json({}, { status: 403, headers });
	try {
		const event = await importEvent(url.searchParams.get('url') ?? '', request.signal);
		if (event === 'private') return json({}, { status: 403, headers });
		return json(event ?? {}, { status: event ? 200 : 422, headers });
	} catch {
		return json({}, { status: 502, headers });
	}
}
