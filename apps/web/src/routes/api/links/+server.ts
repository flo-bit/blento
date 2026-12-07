import { json } from '@sveltejs/kit';
import { fetchLinkPreview, LinkPreviewError } from '#lib/helpers/link-preview.ts';

const noStore = { 'Cache-Control': 'private, no-store' };

export async function GET({ url, locals }) {
	if (!locals.did) {
		return json({ error: 'Not authenticated' }, { status: 401, headers: noStore });
	}

	const link = url.searchParams.get('link');
	if (!link) {
		return json({ error: 'No link provided' }, { status: 400, headers: noStore });
	}

	try {
		return json(await fetchLinkPreview(link), { headers: noStore });
	} catch (error) {
		if (error instanceof LinkPreviewError) {
			return json({ error: error.message }, { status: error.status, headers: noStore });
		}
		console.error('Error fetching link preview:', error);
		return json({ error: 'Failed to fetch link preview' }, { status: 502, headers: noStore });
	}
}
