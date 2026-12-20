import { readNode as read } from '#lib/page/bridge/item.ts';
import { imageUrl } from './repo.ts';

// Drawings normally get an SVG URL from the owner's PDS. Resolve that CID here instead.
export const readNode: typeof read = (node, context) => {
	const result = read(node, context);
	const body = result?.leaf.body;
	if (body?.kind === 'image') body.src = imageUrl(body.src) ?? body.src;
	return result;
};
