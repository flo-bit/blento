import type { RequestHandler } from './$types';

// Subpages were removed. Old /<actor>/p/<page> links (including /edit and /copy) go to the
// owner's main page. The page records stay in the repo; they are just no longer read.
export const GET: RequestHandler = ({ params }) =>
	new Response(null, {
		status: 301,
		headers: {
			Location: params.actor ? `/${params.actor}` : '/',
			'Cache-Control': 'public, max-age=3600'
		}
	});
