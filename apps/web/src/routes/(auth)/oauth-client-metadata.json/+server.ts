import { getPlatform } from '#lib/server/platform.ts';
import { json } from '@sveltejs/kit';
import { createOAuthClient } from '#lib/atproto/server/oauth.ts';

export async function GET({ request }) {
	const platform = getPlatform();
	const customDomain = request.headers.get('X-Custom-Domain')?.toLowerCase();
	const oauth = createOAuthClient(platform?.env, customDomain || undefined);

	return json(oauth.metadata);
}
