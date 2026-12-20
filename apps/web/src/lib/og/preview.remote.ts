/**
 * Settings > Sharing: the share card of the editor's current page, as it is now (unsaved edits
 * included), in Auto and every layout that fits. For the signed-in owner only; drawn on request
 * and never stored. Pictures are the owner's uploads or exact copies of public starter assets.
 * First publish needs only the selected home card, not the picker.
 */
import { error } from '@sveltejs/kit';
import { command, getRequestEvent } from '$app/server';
import type { Did } from '@atcute/lexicons';
import * as v from 'valibot';
import { PAGE_BUDGET, recordBytes } from '@atmo-dev/kit/page';
import { PUBLIC_ATMO_WRITE_DIDS } from '$app/env/public';
import { allowed } from '#lib/atmo/flags.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { loadIdentity } from '#lib/atmo/view.server.ts';
import { appAssets } from './assets.server.ts';
import { renderPreviews } from './preview.ts';
import { shareProfile } from './share.ts';

const flags = { PUBLIC_ATMO_WRITE_DIDS };
const record = v.record(v.string(), v.unknown());
/** One preview at a time per account and isolate. */
const busy = new Set<string>();

export const previewShareCards = command(
	v.object({ did: v.string(), site: record, page: record, single: v.boolean() }),
	async ({ did: expected, site, page, single }) => {
		const { locals } = getRequestEvent();
		if (!locals.did) error(401, 'Not authenticated');
		if (locals.did !== expected || !allowed(flags, locals.did)) error(403, 'Not available');
		if (recordBytes(page) > PAGE_BUDGET.bytes || recordBytes(site) > 200_000)
			error(413, 'Page too large');
		const did = locals.did as Did;
		if (busy.has(did)) error(429, 'Busy');
		busy.add(did);
		try {
			const platform = getPlatform();
			const identity = await loadIdentity(did, platform?.env?.DB);
			const profile = identity.profile;
			const handle =
				profile.handle && profile.handle !== 'handle.invalid' ? String(profile.handle) : undefined;
			const source = {
				site,
				page,
				profile: shareProfile(identity.records, did, profile),
				handle
			};
			return await renderPreviews(source, await appAssets(did, platform, single), single);
		} finally {
			busy.delete(did);
		}
	}
);
