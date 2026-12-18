import { command, getRequestEvent } from '$app/server';
import { error } from '@sveltejs/kit';
import * as v from 'valibot';
import { strictReader } from '#lib/atmo/read.server.ts';
import { importBlento } from './load.server.ts';

// A command to avoid query caching. No upload or repo write until Publish.
export const reuseBlento = command(v.string(), async (expectedDid) => {
	const {
		locals: { did, client }
	} = getRequestEvent();
	if (!did || did !== expectedDid || !client) error(403, 'Account changed');
	return importBlento(did, strictReader(client, did));
});
