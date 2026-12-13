import { blobCid, imageTypeOf, PageSaveError } from '@atmo-dev/kit/page-editor/core';
import type { PageHost } from '@atmo-dev/kit/page';
import { siteImage, siteImages, type SiteImage } from '../page/site-images.ts';

// A site's icon is a real image reference, not a page node. Keep the matching bytes
// in this editor and its local drafts until the owner actually publishes the site.
export function iconCid(site: unknown, key: SiteImage = 'icon') {
	return siteImage(site, key)?.ref.$link;
}
export class SiteIcons {
	// Keep bytes rather than Blob objects in storage. Private WebKit contexts reject IndexedDB Blob writes.
	#files = new Map<string, { bytes: ArrayBuffer; type: string }>();
	#urls = new Map<string, string>();
	async add(blob: Blob) {
		return this.#remember(await blob.arrayBuffer());
	}
	#remember(buffer: ArrayBuffer) {
		const bytes = new Uint8Array(buffer);
		const mimeType = imageTypeOf(bytes);
		if (!mimeType || bytes.length > 1_000_000) throw new Error('Invalid site image');
		const cid = blobCid(bytes);
		this.#files.set(cid, { bytes: buffer, type: mimeType });
		return { $type: 'blob' as const, ref: { $link: cid }, mimeType, size: bytes.length };
	}
	#filesFor(site: unknown) {
		const files = new Map<string, { bytes: ArrayBuffer; type: string }>();
		for (const key of siteImages) {
			const cid = iconCid(site, key);
			const file = cid && this.#files.get(cid);
			if (cid && file) files.set(cid, file);
		}
		return files;
	}
	bytes(site: unknown) {
		return [...this.#filesFor(site).values()].map((file) => file.bytes);
	}
	restore(files: ArrayBuffer[] = []) {
		for (const file of files) this.#remember(file);
	}
	preview(site: unknown, key: SiteImage = 'icon') {
		const cid = iconCid(site, key);
		if (!cid) return;
		const file = this.#files.get(cid);
		if (!file) return;
		if (!this.#urls.has(cid))
			this.#urls.set(cid, URL.createObjectURL(new Blob([file.bytes], { type: file.type })));
		return this.#urls.get(cid);
	}
	dispose() {
		for (const url of this.#urls.values()) URL.revokeObjectURL(url);
		this.#urls.clear();
	}
	/** Wrap only the site write. Page images still go through Kit's normal tasks. */
	attach(repo: PageHost['repo']) {
		if (!repo.putRecord) return;
		const put = repo.putRecord.bind(repo);
		repo.putRecord = async (input) => {
			if (input.collection !== 'page.atmo.site') return put(input);
			for (const [cid, file] of this.#filesFor(input.record)) {
				if (!repo.uploadBlob) throw new PageSaveError('This account cannot upload a site picture.');
				const uploaded = await repo.uploadBlob({
					repo: input.repo,
					bytes: new Blob([file.bytes], { type: file.type }),
					mimeType: file.type
				});
				if (uploaded.ref.$link !== cid)
					throw new PageSaveError('The site picture could not be uploaded. Try again.');
			}
			return put(input);
		};
	}
}
