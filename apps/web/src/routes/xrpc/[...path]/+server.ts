import { getPlatform } from '#lib/server/platform.ts';
import { createHandler } from '@atmo-dev/contrail/server';
import { contrail, ensureInit } from '#lib/contrail/index.ts';
import type { RequestHandler } from './$types';

const handle = createHandler(contrail);

async function handler(request: Request) {
	const db = getPlatform().env.DB;
	await ensureInit(db);
	return handle(request, db) as Promise<Response>;
}

export const GET: RequestHandler = async ({ request }) => handler(request);
export const POST: RequestHandler = async ({ request }) => handler(request);
