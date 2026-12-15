import type { PageNode } from '@atmo-dev/kit/page';

// A Card section is a standard vertical flow with one ordinary card. Other readers see a
// one-row list. Nothing is stored until a card is picked, so cancelling leaves no section.
export type CardSlot = {
	card: 'new' | 'replace';
	page: string;
	/** Empty for a section that does not exist yet. */
	section: string;
	original?: PageNode;
};

export function cardSlot(page: string, section?: PageNode): CardSlot {
	return section
		? { card: 'replace', page, section: section.id, original: section }
		: { card: 'new', page, section: '' };
}

/** Never silently consume extra records from a different client. */
export function replaceCard(section: PageNode, card: PageNode) {
	if (section.preset !== 'card' || section.generatedChildren) return;
	if ((section.children?.length ?? 0) > 1) return;
	return { ...section, children: [card] };
}
