import { getPlatform } from '#lib/server/platform.ts';
import { json } from '@sveltejs/kit';
import { contrail, ensureInit } from '#lib/contrail/index.ts';
import { listRecords } from '#lib/atproto/methods.ts';
import { collections } from '#lib/atproto/settings.ts';
import { getActor } from '#lib/helpers/actor.ts';
import type { Did } from '@atcute/lexicons';
import { dev } from '$app/env';

export async function GET({ params, locals, request }) {
	const platform = getPlatform();
	if (!locals.did) {
		return json({ error: 'Not authenticated' }, { status: 401 });
	}
	// A state-changing GET: the session cookie (SameSite=Lax) rides requests from other sites and
	// from <name>.atmo.page pages. Allow only a typed URL or a same-origin request.
	if (['same-site', 'cross-site'].includes(request.headers.get('sec-fetch-site') ?? '')) {
		return json({ error: 'Open this URL directly' }, { status: 403 });
	}

	const actor = await getActor({ request, paramActor: params.actor, platform });
	if (!actor) {
		return json({ error: 'Actor not found' }, { status: 404 });
	}

	if (actor !== locals.did && !dev) {
		return json({ error: 'You can only reindex your own account' }, { status: 403 });
	}

	const db = platform?.env?.DB;
	if (!db) {
		return json({ error: 'Database not available' }, { status: 503 });
	}

	const did = actor as Did;
	await ensureInit(db);

	// Fetch all records from the user's PDS across all tracked collections
	const uris: string[] = [];

	await Promise.all(
		collections.map(async (collection) => {
			try {
				const records = await listRecords({ did, collection, limit: 0 });
				for (const record of records) {
					uris.push(record.uri);
				}
			} catch {
				// Collection may not exist for this user — skip
			}
		})
	);

	if (uris.length === 0) {
		return json({ ok: true, indexed: 0, deleted: 0 });
	}

	const result = await contrail.notify(uris, db);

	return json({ ok: true, indexed: result.indexed, deleted: result.deleted });
}
