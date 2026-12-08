/** The write step's connections in the browser: the image proxy, the canvas, server commands. */
import { DidNotFoundError } from '@atcute/identity-resolver';
import type { Handle } from '@atcute/lexicons';
import { compressImage } from '#lib/atproto/image-helper.ts';
import { resolveHandle } from '#lib/atproto/methods.ts';
import { CHANGED_ELSEWHERE, type RepoIO } from './save.ts';
import { WriteError, copyRefusalFor, type Bytes, type WriteIO } from './tasks.ts';

const statusOf = (err: unknown) => (err as { status?: number } | undefined)?.status;
const messageOf = (err: unknown) =>
	(err as { body?: { message?: string } } | undefined)?.body?.message ??
	(err instanceof Error ? err.message : '');

export function browserIO(): WriteIO & RepoIO {
	return {
		async resolveHandle(handle) {
			try {
				return (await resolveHandle({ handle: handle as Handle })) ?? null;
			} catch (err) {
				// "No such handle" is an answer; anything else is a failure to ask.
				if (err instanceof DidNotFoundError) return null;
				throw new WriteError('task', `Could not look up ${handle}. Try again.`);
			}
		},

		async fetchImage(url) {
			let response: Response;
			try {
				response = await fetch(`/api/image-proxy?url=${encodeURIComponent(url)}`);
			} catch {
				throw new WriteError('task', 'Could not reach the server. Try again.');
			}
			if (response.status === 401) throw new WriteError('task', 'Please sign in again.');
			if (!response.ok) return null;
			const mimeType = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
			if (!mimeType?.startsWith('image/')) return null;
			return { bytes: new Uint8Array(await response.arrayBuffer()), mimeType };
		},

		async prepareImage(image) {
			// A canvas would keep only the first frame of an animation.
			if (image.mimeType === 'image/gif') return image;
			try {
				const { blob, aspectRatio } = await compressImage(
					new Blob([image.bytes as Uint8Array<ArrayBuffer>], { type: image.mimeType })
				);
				return {
					bytes: new Uint8Array(await blob.arrayBuffer()),
					mimeType: blob.type || image.mimeType,
					aspectRatio
				};
			} catch {
				return image;
			}
		},

		async uploadBlob(image: Bytes) {
			const { uploadBlob } = await import('#lib/atproto/repo.remote.ts');
			return uploadBlob({ bytes: Array.from(image.bytes), mimeType: image.mimeType });
		},

		async copyOwnBlob(cid, as) {
			const { copyOwnBlob } = await import('./write.remote.ts');
			try {
				return await copyOwnBlob({ cid, as });
			} catch (err) {
				const refused = copyRefusalFor(err, as);
				if (!refused) throw err;
				return { refused };
			}
		},

		async recordCid(collection, rkey) {
			const { recordCid } = await import('./write.remote.ts');
			return recordCid({ collection: collection as 'page.atmo.page', rkey });
		},

		async putRecord(input) {
			const { putRecord } = await import('#lib/atproto/repo.remote.ts');
			try {
				const result = await putRecord(input);
				return { uri: result.uri, cid: result.cid };
			} catch (err) {
				const status = statusOf(err);
				if (status === 409) {
					throw new WriteError('conflict', CHANGED_ELSEWHERE);
				}
				if (status === 400) {
					throw new WriteError('invalid', 'This page cannot be saved as it is.', [messageOf(err)]);
				}
				throw new WriteError('write', messageOf(err) || 'Could not save. Try again.');
			}
		},

		async deleteRecord(input) {
			const { deleteRecord } = await import('#lib/atproto/repo.remote.ts');
			try {
				await deleteRecord(input);
			} catch (err) {
				if (statusOf(err) === 409) throw new WriteError('conflict', CHANGED_ELSEWHERE);
				throw new WriteError('write', messageOf(err) || 'Could not delete the page. Try again.');
			}
		},

		now: () => new Date().toISOString()
	};
}
