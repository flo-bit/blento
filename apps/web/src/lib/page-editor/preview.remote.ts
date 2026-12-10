/**
 * How the published site draws one page of the editor's document, with fresh card data (a new
 * feed, a list that changed source). Read with the signed-in owner's sources and never stored or
 * recorded: the same `loadView` the site uses, on records the editor holds.
 */
import { error } from '@sveltejs/kit';
import { command, getRequestEvent } from '$app/server';
import type { Did } from '@atcute/lexicons';
import * as v from 'valibot';
import { getPlatform } from '#lib/server/platform.ts';
import { createCache } from '#lib/helpers/cache.ts';
import { PAGE_BUDGET, recordBytes } from '@atmo-dev/kit/page';
import { loadView } from '#lib/atmo/view.server.ts';
import { editorFor } from '#lib/atmo/flags.ts';
import { PUBLIC_ATMO_WRITE, PUBLIC_ATMO_WRITE_DIDS, PUBLIC_EDITOR } from '$app/env/public';

const flags = { PUBLIC_EDITOR, PUBLIC_ATMO_WRITE, PUBLIC_ATMO_WRITE_DIDS };

const record = v.record(v.string(), v.unknown());

export const previewPage = command(
	v.object({
		site: record,
		pages: v.pipe(
			v.array(
				v.object({ rkey: v.pipe(v.string(), v.regex(/^[a-zA-Z0-9._:~-]{1,512}$/)), value: record })
			),
			v.maxLength(50)
		),
		rkey: v.pipe(v.string(), v.regex(/^[a-zA-Z0-9._:~-]{1,512}$/)),
		migrated: v.boolean(),
		base: v.pipe(v.string(), v.maxLength(300))
	}),
	async ({ site, pages, rkey, migrated, base }) => {
		const { locals } = getRequestEvent();
		if (!locals.did) error(401, 'Not authenticated');
		// Only for accounts the v3 editor opens for.
		if (editorFor(flags, locals.did) !== 'v3') error(403, 'Not available');
		const did = locals.did as Did;
		for (const page of pages) {
			if (recordBytes(page.value) > PAGE_BUDGET.bytes) error(413, 'Page too large');
		}
		const platform = getPlatform();
		const result = await loadView({
			did,
			base,
			cache: createCache(platform),
			platform,
			path: '/',
			loaded: {
				site: { ...site, home: `at://${did}/page.atmo.page/${rkey}` },
				pages: pages.map((page) => ({
					uri: `at://${did}/page.atmo.page/${page.rkey}`,
					value: page.value
				})),
				migrated,
				todo: [],
				known: []
			}
		});
		return { atmo: result.view, data: result.data };
	}
);
