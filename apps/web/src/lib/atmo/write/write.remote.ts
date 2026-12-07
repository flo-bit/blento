/**
 * Server commands of the `page.atmo` write step that are not plain record writes (those go
 * through `putRecord` in `#lib/atproto/repo.remote.ts`, which validates and gates them).
 */
import { error } from '@sveltejs/kit';
import { command, getRequestEvent } from '$app/server';
import { PUBLIC_ATMO_WRITE, PUBLIC_ATMO_WRITE_DIDS, PUBLIC_EDITOR } from '$app/env/public';
import * as v from 'valibot';
import { canWriteAtmo } from '../flags.ts';
import { COPY_LIMIT, prepareCopy } from './blob.ts';
import type { BlobRef, CopyRefusal } from './tasks.ts';

const flags = { PUBLIC_EDITOR, PUBLIC_ATMO_WRITE, PUBLIC_ATMO_WRITE_DIDS };

function session() {
	const { locals } = getRequestEvent();
	if (!locals.client || !locals.did) error(401, 'Not authenticated');
	if (!canWriteAtmo(flags, locals.did)) error(403, 'Saving page.atmo records is not turned on');
	return { client: locals.client, did: locals.did };
}

/** The CID of one of the signed-in account's own `page.atmo` records, or null. */
export const recordCid = command(
	v.object({
		collection: v.picklist(['page.atmo.site', 'page.atmo.page']),
		rkey: v.pipe(v.string(), v.regex(/^[a-zA-Z0-9._:~-]{1,512}$/))
	}),
	async ({ collection, rkey }): Promise<string | null> => {
		const { client, did } = session();
		const response = await client.get('com.atproto.repo.getRecord', {
			params: { repo: did, collection, rkey }
		});
		if (response.ok) return response.data.cid ?? null;
		// Only "there is none" is null: a save decides on it whether a record may be written over.
		const data = response.data as { error?: string; message?: string } | undefined;
		const missing =
			data?.error === 'RecordNotFound' ||
			(response.status === 400 && /^could not locate record/i.test(data?.message ?? ''));
		if (missing) return null;
		error(502, 'Could not read the repository');
	}
);

async function readLimited(stream: ReadableStream<Uint8Array>, limit: number) {
	const reader = stream.getReader();
	const chunks: Uint8Array[] = [];
	let size = 0;
	for (;;) {
		const { done, value } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > limit) {
			await reader.cancel();
			return null;
		}
		chunks.push(value);
	}
	const out = new Uint8Array(size);
	let offset = 0;
	for (const chunk of chunks) {
		out.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return out;
}

/**
 * Uploads a blob of the signed-in account's own repository again: under an image type and a new
 * CID (`reuploadBlob`), or as the video it is (`copyVideo`). The blob is always read from the
 * session's own PDS with the session's own DID, so nothing of another account is ever copied,
 * and the bytes never pass through the browser.
 */
export const copyOwnBlob = command(
	v.object({
		cid: v.pipe(v.string(), v.regex(/^[a-z2-7]{20,128}$/)),
		as: v.picklist(['image', 'video'])
	}),
	async ({ cid, as }): Promise<BlobRef | { refused: CopyRefusal }> => {
		const { client, did } = session();
		const blob = await client.get('com.atproto.sync.getBlob', {
			params: { did, cid },
			as: 'stream'
		});
		if (!blob.ok) {
			console.warn('copyOwnBlob: getBlob failed', as, blob.status, blob.data);
			if (blob.status >= 400 && blob.status < 500) return { refused: 'missing' };
			error(502, 'Could not read the file from your account');
		}
		if (Number(blob.headers.get('content-length')) > COPY_LIMIT[as]) {
			await (blob.data as ReadableStream).cancel();
			return { refused: 'tooLarge' };
		}
		const bytes = await readLimited(blob.data as ReadableStream<Uint8Array>, COPY_LIMIT[as]);
		if (!bytes) return { refused: 'tooLarge' };
		const prepared = prepareCopy(bytes, as);
		if ('refused' in prepared) {
			console.warn('copyOwnBlob: refused', as, prepared.refused, bytes.length);
			return prepared;
		}

		const upload = await client.post('com.atproto.repo.uploadBlob', {
			input: new Blob([prepared.bytes as Uint8Array<ArrayBuffer>], { type: prepared.mimeType })
		});
		if (!upload.ok) {
			console.warn('copyOwnBlob: uploadBlob failed', as, upload.status, upload.data);
			const code = (upload.data as { error?: string } | undefined)?.error;
			if (upload.status === 413 || code === 'BlobTooLarge') return { refused: 'tooLarge' };
			if (upload.status >= 400 && upload.status < 500 && upload.status !== 401) {
				return { refused: 'rejected' };
			}
			error(502, 'Could not store the file in your account');
		}
		return upload.data.blob as unknown as BlobRef;
	}
);
