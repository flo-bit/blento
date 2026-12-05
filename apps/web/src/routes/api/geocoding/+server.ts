import { PUBLIC_DOMAIN } from '$app/env/public';
import { json } from '@sveltejs/kit';

export async function GET({ url, locals }) {
	if (!locals.did) {
		return json({ error: 'Not authenticated' }, { status: 401 });
	}

	const q = url.searchParams.get('q');
	if (!q) {
		return json({ error: 'No search provided' }, { status: 400 });
	}

	const nomUrl =
		'https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&q=' +
		encodeURIComponent(q);

	try {
		const data = await fetch(nomUrl, {
			headers: {
				'User-Agent': 'blento.app/0.1 (contact: flobit.dev@gmail.com)',
				Referer: PUBLIC_DOMAIN || 'https://blento.app'
			}
		});
		console.error(data.status, data.statusText);
		const location = await data.json();

		return json(location[0]);
	} catch (error) {
		console.error('Error fetching location:', nomUrl, error);
		return json({ error: 'Failed to fetch location' }, { status: 500 });
	}
}
