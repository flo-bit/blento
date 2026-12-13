import { error } from '@sveltejs/kit';
import { command, getRequestEvent } from '$app/server';
import { PUBLIC_ATMO_WRITE, PUBLIC_ATMO_WRITE_DIDS, PUBLIC_EDITOR } from '$app/env/public';
import { editorFor } from '#lib/atmo/flags.ts';
import { ownGalleries } from '#lib/atmo/grain.server.ts';
import { sourceContext } from '#lib/atmo/sources.server.ts';
import { getPlatform } from '#lib/server/platform.ts';
import * as v from 'valibot';

export const myGalleries = command(v.string(), async (expectedDid) => {
	const {
		locals: { did }
	} = getRequestEvent();
	if (!did) error(401, 'Not authenticated');
	if (
		did !== expectedDid ||
		editorFor({ PUBLIC_EDITOR, PUBLIC_ATMO_WRITE, PUBLIC_ATMO_WRITE_DIDS }, did) !== 'v3'
	)
		error(403, 'Not available');
	return ownGalleries(sourceContext({ did, platform: getPlatform() }));
});
