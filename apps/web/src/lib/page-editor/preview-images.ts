import {
	blobCid,
	childrenOf,
	taskKey,
	type PageDocument,
	type StoredPage
} from '@atmo-dev/kit/page-editor/core';
import type { BlobRef, PageNode } from '@atmo-dev/kit/page';
import { osaka, snapshotField, snapshotHint } from '../page/cards/atlas/snapshot.ts';
import { photoSlot } from '../og/preview-photo.ts';
import starters from '../og/starter-images.json';

/** Pending photos are local self-links, not uploaded blobs yet. The preview
 * command gets only numbered slots or (first publish only) exact starter matches,
 * never the local URL, bytes or a fingerprint of a private replacement. */
export async function reviewPage(doc: PageDocument, source: StoredPage, matchStarters = true) {
	const page = structuredClone(source);
	const uploads = new Map<string, string>();
	const maps = new Map<string, string>();
	for (const task of doc.tasks) {
		if (task.kind !== 'uploadImage' || task.page !== taskKey(page)) continue;
		if (task.field === 'content.image') uploads.set(task.node, task.url);
		if (task.field === snapshotField) maps.set(task.node, task.url);
	}
	const pending: Promise<void>[] = [];
	function match(node: PageNode, url: string, use: (image: BlobRef) => void) {
		if (
			!matchStarters ||
			!node.id.startsWith('preview-') ||
			pending.length >= 8 ||
			!url.startsWith(`blob:${location.origin}/`)
		)
			return;
		pending.push(
			(async () => {
				const file = await (await fetch(url)).blob();
				if (file.type !== 'image/webp' || file.size > 400_000) return;
				const cid = blobCid(new Uint8Array(await file.arrayBuffer()));
				if (Object.hasOwn(starters, cid))
					use({ $type: 'blob', ref: { $link: cid }, size: file.size, mimeType: file.type });
			})()
		);
	}
	let slot = 0;
	const nodes = [...(page.value.sections ?? [])] as PageNode[];
	for (const node of nodes) {
		nodes.push(...childrenOf(node));
		if (node.content?.$type === 'page.atmo.content#location') {
			const url = maps.get(node.id);
			const hint = snapshotHint(node.style);
			// Pending captures stay private. Only the exact bundled still can
			// stand in for a not-yet-uploaded map, never a user's replacement.
			if (url && hint?.key === osaka.key && !hint.media)
				match(node, url, (image) => {
					if (image.ref.$link === osaka.cid) hint.media = { image };
				});
			continue;
		}
		if (node.content?.$type !== 'page.atmo.content#link') continue;
		const url = node.content.uri;
		if (!/^(blob:|data:image\/)/i.test(url)) continue;
		// Even a stale or missing task must not expose a local URL.
		if (uploads.get(node.id) !== url) {
			delete node.content;
			continue;
		}
		// Preserve each photo's place even when it isn't one of our starter files.
		node.content = {
			$type: 'page.atmo.content#image',
			image: { $type: 'blob', ref: { $link: photoSlot(slot++) }, size: 1, mimeType: 'image/png' }
		};
		match(node, url, (image) => {
			if (image.ref.$link !== osaka.cid) node.content = { $type: 'page.atmo.content#image', image };
		});
	}
	await Promise.allSettled(pending);
	return page.value;
}
