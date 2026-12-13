import { blobCid, imageTypeOf, PageSaveError } from '@atmo-dev/kit/page-editor/core';
import type { PageHost } from '@atmo-dev/kit/page';

// A site's icon is a real image reference, not a page node. Keep the matching bytes
// in this editor and its local drafts until the owner actually publishes the site.
export function iconCid(site: unknown): string | undefined {
	const value = (site as { icon?: { image?: { ref?: { $link?: unknown } } } } | undefined)?.icon
		?.image?.ref?.$link;
	return typeof value === 'string' ? value : undefined;
}
export class SiteIcons {
	#files = new Map<string, Blob>();
	#urls = new Map<string, string>();
	async add(blob: Blob) {
		const bytes = new Uint8Array(await blob.arrayBuffer());
		const mimeType = imageTypeOf(bytes);
		if (!mimeType || blob.size > 1_000_000) throw new Error('Invalid site image');
		const cid = blobCid(bytes);
		this.#files.set(cid, blob.type === mimeType ? blob : blob.slice(0, blob.size, mimeType));
		return { $type: 'blob' as const, ref: { $link: cid }, mimeType, size: blob.size };
	}
	file(site: unknown) {
		return this.#files.get(iconCid(site) ?? '');
	}
	preview(site: unknown) {
		const cid = iconCid(site);
		if (!cid) return;
		const file = this.#files.get(cid);
		if (!file) return;
		if (!this.#urls.has(cid)) this.#urls.set(cid, URL.createObjectURL(file));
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
			const file = input.collection === 'page.atmo.site' && this.file(input.record);
			if (file) {
				if (!repo.uploadBlob) throw new PageSaveError('This account cannot upload a site picture.');
				const uploaded = await repo.uploadBlob({
					repo: input.repo,
					bytes: file,
					mimeType: file.type
				});
				if (uploaded.ref.$link !== iconCid(input.record))
					throw new PageSaveError('The site picture could not be uploaded. Try again.');
			}
			return put(input);
		};
	}
}
