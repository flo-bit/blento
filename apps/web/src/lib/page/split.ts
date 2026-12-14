import type { PageNode } from '@atmo-dev/kit/page';
import { blockOptions, patchBlock } from './blocks.ts';

// Older Splits could paint a second, inset background over the section.
export function splitPanel(section: PageNode) {
	const tone = section.preset === 'split' && blockOptions(section).tone;
	return tone === 'accent' || tone === 'gradient' ? tone : undefined;
}

// The original Split has an unmarked photo and a group of text + button leaves.
// A replacement is one ordinary card. Its role follows the card when ids change.
export type SplitSide = 'media' | 'copy';
export function splitSide(style: unknown): SplitSide | undefined {
	const side = (style as { splitSide?: unknown } | undefined)?.splitSide;
	return side === 'media' || side === 'copy' ? side : undefined;
}
export const isPhoto = (node: PageNode) =>
	node.presentation?.$type === 'page.atmo.presentation#image' ||
	node.content?.$type === 'page.atmo.content#image';

export type SplitSlot = { section: string; split: SplitSide; page: string; original: PageNode };

/** Never silently consume extra or unrecognised records from a different client. */
export function replaceSide(section: PageNode, side: SplitSide, card?: PageNode) {
	const children = section.children ?? [];
	const old = children.filter(
		(node) => (splitSide(node.style) ?? (isPhoto(node) ? 'media' : 'copy')) === side
	);
	if (old.some((node) => splitSide(node.style))) {
		if (old.length !== 1) return;
	} else if (
		!card ||
		old.some(
			(node) =>
				node.kind !== 'leaf' ||
				node.children?.length ||
				node.generatedChildren ||
				(node.style && 'splitSide' in node.style)
		)
	) {
		return;
	} else if (side === 'media') {
		if (old.length > 1) return;
	} else {
		const fields = old.filter(
			(node) => node.presentation?.$type !== 'page.atmo.presentation#button'
		);
		if (
			fields.length > 2 ||
			old.length - fields.length > 3 ||
			old.some(
				(node) =>
					node.presentation?.$type === 'page.atmo.presentation#button' &&
					node.content?.$type !== 'page.atmo.content#link'
			) ||
			fields.some((node) => node.content?.$type !== 'page.atmo.content#text')
		)
			return;
	}
	const next = side === 'media' ? patchBlock(section, { phoneFrame: undefined }) : section;
	const kept = children.filter((node) => !old.includes(node));
	if (card) {
		const style = { ...card.style, splitSide: side };
		kept.push({ ...card, style });
	}
	return { ...next, children: kept };
}
