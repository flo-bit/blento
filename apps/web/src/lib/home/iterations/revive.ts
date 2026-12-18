/** Gives each kept file of a stored copy a live URL, as the guest store does on reading. */
import { locate, type PageDocument } from '@atmo-dev/kit/page-editor/core';

export function revive(doc: PageDocument, images: Map<string, Blob>) {
	const live = new Map<string, string>();
	const local = doc.tasks.filter((task) => task.kind === 'uploadImage');
	for (const { url } of local)
		if (url.startsWith('blob:') && !images.has(url)) throw new Error('Photo missing');
	for (const task of local) {
		const previous = task.url;
		const blob = images.get(previous);
		if (!blob) continue;
		const url = live.get(previous) ?? URL.createObjectURL(blob);
		live.set(previous, url);
		task.url = url;
		const content = locate(doc, task.page, task.node)?.node.content as { uri?: string } | undefined;
		if (content?.uri === previous) content.uri = url;
	}
	return doc;
}

/** Release only copies which were not adopted by the open editor. */
export function release(doc: PageDocument) {
	for (const task of doc.tasks)
		if (task.kind === 'uploadImage' && task.url.startsWith('blob:')) URL.revokeObjectURL(task.url);
}
