import { getPlatform } from '#lib/server/platform.ts';
import { json } from '@sveltejs/kit';
import { contrail, ensureInit } from '#lib/contrail/index.ts';
import { listRecords } from '#lib/atproto/methods.ts';
import { atmoCollections, collections } from '#lib/atproto/settings.ts';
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

	// Every record of the tracked collections on the PDS, and every page.atmo record the index
	// holds for this account: notify reads each one back, so a record deleted elsewhere leaves too.
	const uris = new Set<string>();
	await Promise.all(
		[...collections, ...atmoCollections].map(async (collection) => {
			try {
				const records = await listRecords({ did, collection, limit: 0 });
				for (const record of records) uris.add(record.uri);
			} catch {
				// Collection may not exist for this user — skip
			}
		})
	);
	for (const name of ['atmoSite', 'atmoPage']) {
		const rows = await db
			.prepare(`SELECT uri FROM records_${name} WHERE did = ?`)
			.bind(did)
			.all<{ uri: string }>();
		for (const row of rows.results) uris.add(row.uri);
	}

	let indexed = 0;
	let deleted = 0;
	// notify takes at most 25 URIs per call.
	const list = [...uris];
	for (let i = 0; i < list.length; i += 25) {
		const result = await contrail.notify(list.slice(i, i + 25), db);
		indexed += result.indexed;
		deleted += result.deleted;
	}
	return json({ ok: true, indexed, deleted });
}
