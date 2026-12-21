import { getPlatform } from '#lib/server/platform.ts';
import { error } from '@sveltejs/kit';
import { command, getRequestEvent } from '$app/server';
import * as v from 'valibot';
import { atmoCollections, writableCollections } from './settings';
import { contrail, ensureInit } from '#lib/contrail/index.ts';
import { requireEditorWrite } from '#lib/atmo/write/account.server.ts';
import { atmoWriteRefusal } from '#lib/atmo/write/guard.ts';
import { forgetSiteAbsence } from '#lib/atmo/site-absence.server.ts';
import { enqueueSave } from '#lib/atmo/store/triggers.ts';

const isAtmo = (collection: string) => (atmoCollections as readonly string[]).includes(collection);

// Validate collection format and check against allowed list
const collectionSchema = v.pipe(
	v.string(),
	v.regex(/^[a-zA-Z][a-zA-Z0-9-]*(\.[a-zA-Z][a-zA-Z0-9-]*){2,}$/),
	v.check(
		(c) => writableCollections.includes(c as (typeof writableCollections)[number]),
		'Collection not in allowed list'
	)
);

// AT Protocol rkey: TID, 'self', or other valid record keys
const rkeySchema = v.optional(v.pipe(v.string(), v.regex(/^[a-zA-Z0-9._:~-]{1,512}$/)));

export const putRecord = command(
	v.object({
		expectedDid: v.optional(v.string()),
		collection: collectionSchema,
		rkey: rkeySchema,
		record: v.record(v.string(), v.unknown()),
		// Compare and swap: the CID the record must have now, or null when there must be none.
		swapRecord: v.optional(v.nullable(v.pipe(v.string(), v.regex(/^[a-z2-7]{20,128}$/))))
	}),
	async (input) => {
		const { locals } = getRequestEvent();
		if (!locals.client || !locals.did) error(401, 'Not authenticated');

		const record =
			input.record.$type === input.collection
				? input.record
				: { ...input.record, $type: input.collection };

		if (isAtmo(input.collection) || input.expectedDid !== undefined) {
			requireEditorWrite(locals.did, input.expectedDid);
		}
		if (isAtmo(input.collection)) {
			const refusal = atmoWriteRefusal({
				allowed: true,
				did: locals.did,
				collection: input.collection,
				rkey: input.rkey || 'self',
				record
			});
			if (refusal) error(refusal.status, refusal.message);
		}

		const response = await locals.client.post('com.atproto.repo.putRecord', {
			input: {
				collection: input.collection as `${string}.${string}.${string}`,
				repo: locals.did,
				rkey: input.rkey || 'self',
				record,
				...(input.swapRecord !== undefined ? { swapRecord: input.swapRecord } : {})
			}
		});

		if (!response.ok) {
			// The record is not what the caller last saw (or exists where none was expected).
			if ((response.data as { error?: string } | undefined)?.error === 'InvalidSwap') {
				error(409, 'InvalidSwap');
			}
			console.error('putRecord failed', {
				collection: input.collection,
				rkey: input.rkey || 'self',
				status: response.status,
				data: response.data
			});
			const message = (response.data as { message?: string } | undefined)?.message;
			error(response.status >= 400 ? response.status : 500, message || 'Failed to put record');
		}

		// Immediately index in contrail
		const platform = getPlatform();
		const db = platform?.env?.DB;
		if (db) {
			await ensureInit(db);
			await contrail.notify(response.data.uri, db).catch(() => {});
		}
		// The page store renders the site again in a few seconds (lib/atmo/store/triggers.ts).
		enqueueSave(platform, locals.did);
		// A new page.atmo.site/self shows on the next render, not after the "no site" cache expires.
		if (input.collection === 'page.atmo.site') await forgetSiteAbsence(platform, locals.did);

		return response.data;
	}
);

export const deleteRecord = command(
	v.object({
		expectedDid: v.optional(v.string()),
		collection: collectionSchema,
		rkey: rkeySchema,
		// Compare and swap: the CID the record must have now (a deleted page.atmo page).
		swapRecord: v.optional(v.pipe(v.string(), v.regex(/^[a-z2-7]{20,128}$/)))
	}),
	async (input) => {
		const { locals } = getRequestEvent();
		const platform = getPlatform();
		if (!locals.client || !locals.did) error(401, 'Not authenticated');
		// Deleting page.atmo.site/self sends a site back to its legacy records (docs/phase-2.md,
		// "Rollback"); like every page.atmo write it needs the write path to be on.
		if (isAtmo(input.collection) || input.expectedDid !== undefined) {
			requireEditorWrite(locals.did, input.expectedDid);
		}

		const rkey = input.rkey || 'self';
		const response = await locals.client.post('com.atproto.repo.deleteRecord', {
			input: {
				collection: input.collection as `${string}.${string}.${string}`,
				repo: locals.did,
				rkey,
				...(input.swapRecord ? { swapRecord: input.swapRecord } : {})
			}
		});
		// A page.atmo delete is part of a save: the editor has to know it did not happen.
		if (!response.ok && isAtmo(input.collection)) {
			if ((response.data as { error?: string } | undefined)?.error === 'InvalidSwap') {
				error(409, 'InvalidSwap');
			}
			error(response.status >= 400 ? response.status : 500, 'Failed to delete record');
		}

		// Tell contrail the record is gone — notify() re-fetches and removes on 404
		const db = platform?.env?.DB;
		if (db && response.ok) {
			await ensureInit(db);
			const uri = `at://${locals.did}/${input.collection}/${rkey}`;
			await contrail.notify(uri, db).catch(() => {});
		}
		if (response.ok) enqueueSave(platform, locals.did);

		return { ok: response.ok };
	}
);

const blobFields = { bytes: v.array(v.number()), mimeType: v.string() };

// Keep legacy uploads separate: the editor command must never accept an unnamed repository.
export const uploadBlob = command(v.object(blobFields), async (input) => upload(input));
export const uploadEditorBlob = command(
	v.object({ ...blobFields, expectedDid: v.string() }),
	async (input) => upload(input, input.expectedDid)
);

async function upload(input: { bytes: number[]; mimeType: string }, expectedDid?: string) {
	const { locals } = getRequestEvent();
	if (!locals.client || !locals.did) error(401, 'Not authenticated');

	if (expectedDid !== undefined) requireEditorWrite(locals.did, expectedDid);
	const blob = new Blob([new Uint8Array(input.bytes)], { type: input.mimeType });

	const response = await locals.client.post('com.atproto.repo.uploadBlob', {
		params: { repo: locals.did },
		input: blob
	});

	if (!response.ok) error(500, 'Upload failed');

	return response.data.blob as {
		$type: 'blob';
		ref: { $link: string };
		mimeType: string;
		size: number;
	};
}

export const createRecord = command(
	v.object({
		expectedDid: v.string(),
		collection: collectionSchema,
		record: v.record(v.string(), v.unknown())
	}),
	async (input) => {
		const { locals } = getRequestEvent();
		if (!locals.client || !locals.did) error(401, 'Not authenticated');
		// The account may have changed in another tab since the guestbook dialog opened.
		if (locals.did !== input.expectedDid) error(403, 'Your signed-in account changed.');
		// page.atmo records have keys the editor chooses; they are only ever put.
		if (isAtmo(input.collection)) error(400, 'page.atmo records are written with putRecord');

		const response = await locals.client.post('com.atproto.repo.createRecord', {
			input: {
				collection: input.collection as `${string}.${string}.${string}`,
				repo: locals.did,
				record: input.record
			}
		});

		if (!response.ok) error(500, 'Failed to create record');

		// Immediately index in contrail
		const platform = getPlatform();
		const db = platform?.env?.DB;
		if (db) {
			await ensureInit(db);
			await contrail.notify(response.data.uri, db).catch(() => {});
		}
		enqueueSave(platform, locals.did);

		return response.data;
	}
);
