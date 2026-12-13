/**
 * Blento as the kit's `PageHost` for the v3 editor (spec §2): reads from the owner's PDS, writes
 * through Blento's server commands (`repo.remote.ts`: the session, the allowlist and the
 * `page.atmo` write guard with `forbiddenRecords`), images through the image proxy and
 * `copyOwnBlob`, drafts in IndexedDB.
 *
 * Writes name their `repo`; Blento's server writes to the session's repository only, so a `repo`
 * that is not the session's is refused here before anything is sent.
 */
import { DidNotFoundError } from '@atcute/identity-resolver';
import type { Did, Handle } from '@atcute/lexicons';
import { isPlaceholderTile } from '@blento/legacy-migrate';
import { copyRefusalFor, PageSaveError, type PageDocument } from '@atmo-dev/kit/page-editor/core';
import type { PageHost } from '@atmo-dev/kit/page';
import { compressImage } from '#lib/atproto/image-helper.ts';
import { getCDNImageBlobUrl, getClient, resolveHandle } from '#lib/atproto/methods.ts';
import { registry } from './registry.ts';
import type { SiteIcons } from './site-icons.ts';
import { idbDrafts } from './drafts.ts';

const statusOf = (err: unknown) => (err as { status?: number } | undefined)?.status;
const messageOf = (err: unknown) =>
	(err as { body?: { message?: string } } | undefined)?.body?.message ??
	(err instanceof Error ? err.message : '');

/** A write refused by Blento's server, as the core expects it: 409 for a failed swap. */
function writeError(err: unknown, fallback: string): Error {
	const status = statusOf(err);
	if (status === 409) return Object.assign(new Error('InvalidSwap'), { status: 409 });
	if (status === 400 || status === 403)
		return new PageSaveError(messageOf(err) || 'This page cannot be saved as it is.');
	if (status === 401) return new PageSaveError('Please sign in again.');
	return new Error(messageOf(err) || fallback);
}

type Rec = { uri: string; cid: string; value: Record<string, unknown> };
type Answer = { ok: boolean; status: number; data: Record<string, unknown> };

/**
 * Reads from a PDS that never turn a failure into "no record" or a shorter list: what the editor
 * loads is written back (as `atmo/read.server.ts`, for the browser).
 */
function pdsReader(client: unknown, did: string) {
	const get = (nsid: string, params: Record<string, unknown>) =>
		(client as { get(nsid: string, o: { params: unknown }): Promise<Answer> }).get(nsid, {
			params
		});
	return {
		async get(collection: string, rkey: string): Promise<Rec | null> {
			const response = await get('com.atproto.repo.getRecord', { repo: did, collection, rkey });
			if (response.ok) return response.data as unknown as Rec;
			const missing =
				(response.status === 400 || response.status === 404) &&
				(response.data?.error === 'RecordNotFound' ||
					/^could not locate record/i.test(String(response.data?.message ?? '')));
			if (missing) return null;
			throw new Error(`getRecord: ${response.status}`);
		},
		async list(collection: string, limit?: number): Promise<Rec[]> {
			const out: Rec[] = [];
			let cursor: string | undefined;
			do {
				const response = await get('com.atproto.repo.listRecords', {
					repo: did,
					collection,
					limit: Math.min(limit ?? 100, 100),
					cursor
				});
				if (!response.ok) throw new Error(`listRecords: ${response.status}`);
				out.push(...(response.data.records as Rec[]));
				cursor = response.data.cursor as string | undefined;
			} while (cursor && (!limit || out.length < limit));
			return limit ? out.slice(0, limit) : out;
		}
	};
}

export interface BlentoHostOptions {
	icons?: SiteIcons;
	onDraftConflict?: () => void;
	blankSite?: boolean;
	/** The signed-in account (the server's session). */
	viewer: { did: string; handle?: string } | null;
	/** `PUBLIC_ATMO_WRITE` for this account, as the server decided it. */
	write: boolean;
	/** The site's PDS, for blobs the image CDN does not serve (SVG). */
	pds?: string;
	/** A legacy site's document, from the server (`migrate()`). */
	legacy?: () => Promise<PageDocument>;
}

export function blentoHost(options: BlentoHostOptions): PageHost {
	const session = options.viewer?.did;
	const own = (repo: string) => {
		if (!session || repo !== session) {
			throw new PageSaveError('This save names another account; nothing was written.');
		}
	};
	const reader = (did: string) =>
		getClient({ did: did as Did }).then((client) => pdsReader(client, did));

	return {
		viewer: options.viewer,
		canWrite: () => options.write,
		repo: {
			async getRecord(did, collection, rkey) {
				return (await reader(did)).get(collection, rkey);
			},
			async listRecords(did, collection, opts) {
				return (await reader(did)).list(collection, opts?.limit);
			},
			async putRecord(input) {
				own(input.repo);
				const { putRecord } = await import('#lib/atproto/repo.remote.ts');
				try {
					const result = await putRecord({
						expectedDid: input.repo,
						collection: input.collection,
						rkey: input.rkey,
						record: input.record,
						swapRecord: input.swapRecord
					});
					return { uri: result.uri, cid: result.cid };
				} catch (err) {
					throw writeError(err, 'Could not save. Try again.');
				}
			},
			async deleteRecord(input) {
				own(input.repo);
				const { deleteRecord } = await import('#lib/atproto/repo.remote.ts');
				try {
					await deleteRecord({
						expectedDid: input.repo,
						collection: input.collection,
						rkey: input.rkey,
						...(input.swapRecord ? { swapRecord: input.swapRecord } : {})
					});
				} catch (err) {
					throw writeError(err, 'Could not delete the page. Try again.');
				}
			},
			async uploadBlob(input) {
				own(input.repo);
				const { uploadEditorBlob } = await import('#lib/atproto/repo.remote.ts');
				const bytes = new Uint8Array(await input.bytes.arrayBuffer());
				try {
					return await uploadEditorBlob({
						expectedDid: input.repo,
						bytes: Array.from(bytes),
						mimeType: input.mimeType
					});
				} catch (err) {
					throw writeError(err, 'Could not upload.');
				}
			}
		},
		images: {
			blobUrl(did, blob) {
				// SVG never from this origin: the image CDN does not serve it, the PDS (another
				// origin) does, shown only through <img>.
				if (blob.mimeType === 'image/svg+xml' && options.pds) {
					return `${options.pds}/xrpc/com.atproto.sync.getBlob?did=${encodeURIComponent(did)}&cid=${encodeURIComponent(blob.ref.$link)}`;
				}
				return getCDNImageBlobUrl({ did, blob: blob as never }) ?? '';
			},
			async fetchExternal(url) {
				let response: Response;
				try {
					response = await fetch(`/api/image-proxy?url=${encodeURIComponent(url)}`);
				} catch {
					throw new PageSaveError('Could not reach the server. Try again.');
				}
				if (response.status === 401) throw new PageSaveError('Please sign in again.');
				if (!response.ok) return null;
				const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
				if (!type?.startsWith('image/')) return null;
				return new Blob([await response.arrayBuffer()], { type });
			},
			async copyOwnBlob({ cid, as }) {
				if (!session) throw new PageSaveError('Please sign in again.');
				const { copyOwnBlob } = await import('#lib/atmo/write/write.remote.ts');
				try {
					return await copyOwnBlob({ expectedDid: session, cid, as });
				} catch (err) {
					const refused = copyRefusalFor(err, as);
					if (!refused) throw writeError(err, 'Could not copy the file. Try again.');
					return { refused };
				}
			},
			async prepare(image) {
				try {
					const { blob, aspectRatio } = await compressImage(image);
					return { bytes: blob, aspectRatio };
				} catch {
					return { bytes: image };
				}
			}
		},
		sources: () => {
			throw new Error('The v3 editor reads card data on the server.');
		},
		cards: registry,
		links: {
			siteBase: ({ handle }) => `/p/${handle}`,
			profile: (did, handle) => `https://bsky.app/profile/${handle ?? did}`,
			reloadSiteLinks: true
		},
		features: { customDomain: false },
		...(options.legacy ? { legacy: { migrate: options.legacy } } : {}),
		forbiddenRecords: (uri) => isPlaceholderTile(uri),
		drafts: idbDrafts(options.icons, options.onDraftConflict, options.blankSite),
		afterSave: (result) => {
			// Only the owner can request bounded regeneration of the preview image.
			if (result.written.length && session) {
				fetch(`/${session}/og-new.png`, { method: 'POST' }).catch(() => {});
			}
		}
	};
}

/** Handles in AT URIs, for `resolveHandle` tasks (passed to `saveDocument`). */
export async function resolveHandleTask(handle: string): Promise<string | null> {
	try {
		return (await resolveHandle({ handle: handle as Handle })) ?? null;
	} catch (err) {
		if (err instanceof DidNotFoundError) return null;
		throw new PageSaveError(`Could not look up ${handle}. Try again.`);
	}
}
