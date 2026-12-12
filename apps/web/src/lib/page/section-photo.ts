import type { PageNode } from '@atmo-dev/kit/page';
import type { Leaf } from './types.ts';

// A normal page image carries the upload task and remains readable to other clients.
// This hint places it behind one section without changing that section's children.
export const SECTION_PHOTO = 'section-photo';
export const isSectionPhoto = (node: { preset?: unknown }) => node.preset === SECTION_PHOTO;
export type PhotoLook = { target: string; shade: number; ink: 'dark' | 'light' };
export type SectionPhoto = PhotoLook & { leaf: Leaf };
export function photoLook(node: PageNode): PhotoLook | undefined {
	if (
		!isSectionPhoto(node) ||
		(node.content?.$type !== 'page.atmo.content#image' &&
			!(
				node.presentation?.$type === 'page.atmo.presentation#image' &&
				node.content?.$type === 'page.atmo.content#link' &&
				typeof node.content.uri === 'string' &&
				node.content.uri.startsWith('blob:')
			))
	)
		return;
	const raw = (node.style as { sectionPhoto?: Partial<PhotoLook> } | undefined)?.sectionPhoto;
	if (
		!raw ||
		typeof raw.target !== 'string' ||
		!raw.target ||
		raw.target.length > 64 ||
		raw.target === node.id
	)
		return;
	const { target, shade, ink } = raw;
	return {
		target,
		shade:
			typeof shade === 'number' && Number.isInteger(shade) && shade >= 0 && shade <= 100
				? shade
				: 60,
		ink: ink === 'dark' ? 'dark' : 'light'
	};
}
export function photoViews(nodes: readonly PageNode[], leafOf: (node: PageNode) => Leaf | null) {
	const result = new Map<string, SectionPhoto>();
	for (const node of nodes) {
		const look = photoLook(node);
		if (!look || result.has(look.target)) continue;
		const leaf = leafOf(node);
		if (leaf) result.set(look.target, { ...look, leaf });
	}
	return result;
}
