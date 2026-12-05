import { getPlatform } from '#lib/server/platform.ts';
import { json } from '@sveltejs/kit';
import { createOAuthClient } from '#lib/atproto/server/oauth.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => {
	const platform = getPlatform();
	const oauth = createOAuthClient(platform?.env);
	return json(oauth.jwks ?? { keys: [] });
};
