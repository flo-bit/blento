import type { CoreCardType, CardSettings } from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import { tileAddress, tilePointer, tileUrl } from '../page/webtile.ts';

// The Kit format has a first-class tile leaf. The core card pack only recognises
// the two older migration placeholders, which keep their existing behaviour.
export const webTile: CoreCardType = {
	type: 'webtile',
	cardType: 'webtile',
	level: 'content',
	priority: 50,
	meta: { name: 'WebTile', icon: '' },
	// Most tiles are designed portrait, around 420 by 560.
	size: { default: { width: 8, height: 10 }, wide: { default: { width: 4, height: 5 } } },
	match: (node) => node.content?.$type === 'page.atmo.content#tile' && !!tilePointer(node.content),
	read: (node) => {
		const pointer = tilePointer(node.content);
		return pointer
			? { uri: pointer.uri, ...(pointer.cid && { cid: pointer.cid }), title: node.fallback?.title }
			: {};
	},
	write: tileParts,
	create: {
		priority: 100,
		fromUrl(url) {
			const pointer = tileAddress(url.href);
			return pointer ? { uri: pointer.uri } : null;
		}
	}
};

function tileParts(
	settings: CardSettings
): Pick<PageNode, 'content' | 'fallback'> | { error: string } {
	const pointer = tilePointer(settings);
	if (!pointer) return { error: 'Choose a WebTile or paste its atmo apps link.' };
	const title =
		(typeof settings.title === 'string' && settings.title.trim().slice(0, 100)) || 'WebTile';
	return {
		content: {
			$type: 'page.atmo.content#tile',
			uri: pointer.uri,
			...(pointer.cid && { cid: pointer.cid })
		} as PageNode['content'],
		fallback: { title, uri: tileUrl(pointer) } as PageNode['fallback']
	};
}

export function newTile(settings: CardSettings, id: string, placement: PageNode['placement']) {
	const parts = tileParts(settings);
	if ('error' in parts) return parts;
	const node: PageNode = {
		id,
		kind: 'leaf',
		...parts,
		...(placement && { placement })
	};
	return { node, tasks: [] };
}
