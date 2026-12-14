import { command, getRequestEvent } from '$app/server';
import { error } from '@sveltejs/kit';
import * as v from 'valibot';
import { enqueueSave } from '#lib/atmo/store/triggers.ts';
import { requireEditorWrite } from '#lib/atmo/write/account.server.ts';
import { getPlatform } from '#lib/server/platform.ts';
import { changed, deletionPlan } from './delete-site.server.ts';

function owner(expectedDid: string) {
	const { locals } = getRequestEvent();
	if (!locals.client || !locals.did) error(401, 'Not authenticated');
	requireEditorWrite(locals.did, expectedDid);
	return { client: locals.client, did: locals.did };
}

export const prepareSiteDeletion = command(v.strictObject({ did: v.string() }), async (input) => {
	const { client, did } = owner(input.did);
	return (await deletionPlan(client, did)).summary;
});

function unconfirmed(): never {
	error(502, 'Could not confirm deletion. Check your website before trying again.');
}

export const deleteSite = command(
	v.strictObject({ did: v.string(), revision: v.pipe(v.string(), v.regex(/^[a-f0-9]{64}$/)) }),
	async (input) => {
		const { client, did } = owner(input.did);
		const { commit, writes, summary } = await deletionPlan(client, did);
		if (!writes.length || summary.revision !== input.revision) changed();

		// One conditional commit, including the legacy fallback. Never split or retry on error.
		const response = await client
			.post('com.atproto.repo.applyWrites', {
				input: { repo: did, swapCommit: commit, writes }
			})
			.catch(unconfirmed);
		if (!response.ok) {
			if (response.data?.error === 'InvalidSwap') changed();
			unconfirmed();
		}
		const results = response.data?.results;
		if (
			!response.data ||
			typeof response.data !== 'object' ||
			Array.isArray(response.data) ||
			(results !== undefined &&
				(!Array.isArray(results) ||
					results.length !== writes.length ||
					results.some((result) => result?.$type !== 'com.atproto.repo.applyWrites#deleteResult')))
		)
			unconfirmed();

		// Normal ingestion reconciles the index. Also request a render, without making
		// success contingent on the queue or promising immediate cache invalidation.
		enqueueSave(getPlatform(), did);
		return { deleted: writes.length };
	}
);
