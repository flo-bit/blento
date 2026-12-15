import { writeColor, type CoreCardType } from '@atmo-dev/kit/page-editor/core';
import type { PageNode } from '@atmo-dev/kit/page';
import { CARD_KINDS } from '../page/bridge/kinds.ts';
import { PET_COLLECTION, PET_RKEY } from '../page/cards/atmochi/pet.ts';

const AT_URI = /^at:\/\/([^/]+)\/([^/]+)\/([^/]+)$/;
const kind = CARD_KINDS.get('atmochiPet')!;

function petParts(ctx: { did: string; page: string; node: string }) {
	return kind.parts!({}, { ...ctx, todo: [] }) as Pick<PageNode, 'content' | 'fallback'>;
}

// Kit's newCardNode only constructs members of its own card pack.
export function newPet(did: string, page: string, id: string, placement: PageNode['placement']) {
	const node: PageNode = {
		id,
		kind: 'leaf',
		...petParts({ did, page, node: id }),
		...(placement && { placement })
	};
	writeColor(node, atmochiPet.defaultColor);
	return { node, tasks: [] };
}

/**
 * The owner's Atmochi pet, a card the Kit's core pack does not have: a plain record reference to
 * `dev.arigonzalez.atmochi.pet/self` in the page owner's repository, with a link to Atmochi as
 * the fallback other apps show. It has no settings; the published page and the editor read the
 * record through the page's sources (`loads.atmochiPet`).
 */
export const atmochiPet: CoreCardType = {
	type: 'atmochiPet',
	cardType: 'atmochiPet',
	level: 'content',
	priority: 50,
	defaultColor: 'transparent',
	meta: { name: 'Atmochi pet', icon: '' },
	size: {
		default: { width: 4, height: 4 },
		wide: { default: { width: 2, height: 2 }, min: { width: 1, height: 1 } }
	},
	match(node) {
		if (node.content?.$type !== 'page.atmo.content#recordRef') return false;
		const content = node.content as { uri?: unknown; context?: unknown };
		const parts = AT_URI.exec(typeof content.uri === 'string' ? content.uri : '');
		return !content.context && parts?.[2] === PET_COLLECTION && parts[3] === PET_RKEY;
	},
	read: () => ({}),
	write: (_settings, ctx) => petParts(ctx),
	create: { blank: () => ({}) }
};
