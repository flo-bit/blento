import {
	blobCid,
	locate,
	type PageDocument,
	type StoredPage
} from '@atmo-dev/kit/page-editor/core';
import starters from '../og/starter-images.json';

/** A starter's pending photos are local self-links, not uploaded blobs yet.
 * Only in the throwaway review copy, recognize exact copies of our public files.
 * Never send the local URL, bytes or a fingerprint of a private replacement. */
export async function reviewPage(doc: PageDocument, home: StoredPage) {
	const page = structuredClone(home);
	const copy = { ...doc, pages: [page] };
	const pending: Promise<void>[] = [];
	for (const task of doc.tasks) {
		if (task.kind !== 'uploadImage' || task.page !== home.rkey || !task.url.startsWith('blob:'))
			continue;
		const node = locate(copy, task.page, task.node)?.node;
		if (node?.content?.$type !== 'page.atmo.content#link' || node.content.uri !== task.url)
			continue;
		delete node.content;
		if (
			!task.node.startsWith('preview-') ||
			pending.length >= 8 ||
			!task.url.startsWith(`blob:${location.origin}/`)
		)
			continue;
		pending.push(
			(async () => {
				const file = await (await fetch(task.url)).blob();
				if (file.type !== 'image/webp' || file.size > 400_000) return;
				const cid = blobCid(new Uint8Array(await file.arrayBuffer()));
				if (!Object.hasOwn(starters, cid)) return;
				node.content = {
					$type: 'page.atmo.content#image',
					image: { $type: 'blob', ref: { $link: cid }, size: file.size, mimeType: file.type }
				};
			})()
		);
	}
	await Promise.allSettled(pending);
	return page.value;
}
