/**
 * Settings > Sharing: the share card of the editor's current page, as it is now (unsaved edits
 * included), in Auto and every layout that fits. For the signed-in owner only; drawn on request
 * and never stored. Images are the owner's uploaded blobs; ones still waiting to upload show as
 * empty tiles until the next save.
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
import { autoLayout, fits, LAYOUTS, type Layout } from './card.ts';
import { renderShareCard } from './render.ts';
import { shareCard, shareProfile } from './share.ts';

const flags = { PUBLIC_ATMO_WRITE_DIDS };
const record = v.record(v.string(), v.unknown());
/** One preview at a time per account and isolate. */
const busy = new Set<string>();

const base64 = (bytes: Uint8Array) => {
	let out = '';
	for (let i = 0; i < bytes.length; i += 0x8000)
		out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(out);
};

export const previewShareCards = command(
	v.object({ site: record, page: record }),
	async ({ site, page }) => {
		const { locals } = getRequestEvent();
		if (!locals.did) error(401, 'Not authenticated');
		if (!allowed(flags, locals.did)) error(403, 'Not available');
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
			const base = shareCard(source, 'auto');
			const auto = autoLayout(base.content);
			const layouts = LAYOUTS.filter((layout) => fits(layout, base.content));
			const assets = await appAssets(did, platform);
			const images: { layout: Layout; src: string }[] = [];
			for (const layout of layouts) {
				const bytes = await renderShareCard(shareCard(source, layout), assets);
				images.push({ layout, src: `data:image/jpeg;base64,${base64(bytes)}` });
			}
			return { auto: base.layout === auto ? auto : base.layout, images };
		} finally {
			busy.delete(did);
		}
	}
);
