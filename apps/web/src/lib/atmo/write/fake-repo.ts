/**
 * An in-memory repository for the write-step tests: records with `swapRecord`, and blobs the way
 * the reference PDS keeps them (the CID is the hash of the bytes; a CID it already has keeps the
 * type it was first stored with). Test code only.
 */
import { blobCid } from '@blento/legacy-migrate';
import { prepareCopy } from './blob.ts';
import type { RepoIO } from './save.ts';
import { WriteError, copyRefusalFor, type BlobRef, type Bytes, type WriteIO } from './tasks.ts';

type Data = Record<string, unknown>;

export class FakeRepo implements WriteIO, RepoIO {
	records = new Map<string, { cid: string; value: Data }>();
	blobs = new Map<string, Bytes>();
	/** Every call, in order: `resolveHandle alice.test`, `putRecord page.atmo.site/self`, … */
	log: string[] = [];
	handles: Record<string, string> = {};
	/** External images the proxy would return. */
	web: Record<string, Bytes> = {};
	/** Return true to make a call fail the way an unreachable server does. */
	fail: (call: string) => boolean = () => false;
	private clock = 0;

	constructor(public did: string) {}

	private call(name: string): void {
		this.log.push(name);
		if (this.fail(name)) throw new WriteError('write', `${name} failed`);
	}

	seed(collection: string, rkey: string, value: Data): string {
		const cid = blobCid(new TextEncoder().encode(JSON.stringify(value)));
		this.records.set(`${collection}/${rkey}`, { cid, value: structuredClone(value) });
		return cid;
	}

	seedBlob(bytes: Uint8Array, mimeType: string): BlobRef {
		const cid = blobCid(bytes);
		if (!this.blobs.has(cid)) this.blobs.set(cid, { bytes, mimeType });
		return { $type: 'blob', ref: { $link: cid }, mimeType, size: bytes.length };
	}

	get(collection: string, rkey: string): Data | undefined {
		return this.records.get(`${collection}/${rkey}`)?.value;
	}

	async resolveHandle(handle: string) {
		this.call(`resolveHandle ${handle}`);
		return this.handles[handle] ?? null;
	}

	async fetchImage(url: string) {
		this.call(`fetchImage ${url}`);
		return this.web[url] ?? null;
	}

	async prepareImage(image: Bytes) {
		return { ...image, aspectRatio: { width: 4, height: 3 } };
	}

	async uploadBlob(image: Bytes) {
		this.call(`uploadBlob ${image.mimeType}`);
		return this.seedBlob(image.bytes, image.mimeType);
	}

	async copyOwnBlob(cid: string, as: 'image' | 'video') {
		try {
			this.call(`copyOwnBlob ${as}`);
		} catch (err) {
			// As the browser's connection does: a server that failed on a video keeps the link.
			const refused = copyRefusalFor(Object.assign(err as Error, { status: 500 }), as);
			if (!refused) throw err;
			return { refused };
		}
		const blob = this.blobs.get(cid);
		if (!blob) return { refused: 'missing' as const };
		const prepared = prepareCopy(blob.bytes, as);
		if ('refused' in prepared) return prepared;
		return this.seedBlob(prepared.bytes, prepared.mimeType);
	}

	async recordCid(collection: string, rkey: string) {
		this.call(`recordCid ${collection}/${rkey}`);
		return this.records.get(`${collection}/${rkey}`)?.cid ?? null;
	}

	async putRecord(input: {
		collection: string;
		rkey: string;
		record: Data;
		swapRecord: string | null;
	}) {
		const key = `${input.collection}/${input.rkey}`;
		this.call(`putRecord ${key}`);
		const current = this.records.get(key)?.cid ?? null;
		if (current !== input.swapRecord) throw new WriteError('conflict', 'InvalidSwap');
		// A PDS refuses a record that names a blob it does not have.
		JSON.stringify(input.record, (_key, value) => {
			if (value?.$type === 'blob' && !this.blobs.has(value.ref.$link)) {
				throw new WriteError('write', `BlobNotFound ${value.ref.$link}`);
			}
			return value;
		});
		const cid = this.seed(input.collection, input.rkey, input.record);
		return { uri: `at://${this.did}/${key}`, cid };
	}

	async deleteRecord(input: { collection: string; rkey: string; swapRecord: string }) {
		const key = `${input.collection}/${input.rkey}`;
		this.call(`deleteRecord ${key}`);
		const current = this.records.get(key)?.cid ?? null;
		if (current === null) return;
		if (current !== input.swapRecord) throw new WriteError('conflict', 'InvalidSwap');
		this.records.delete(key);
	}

	now() {
		return new Date(Date.UTC(2026, 11, 7, 0, 0, this.clock++)).toISOString();
	}
}
