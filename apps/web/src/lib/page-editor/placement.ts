import type { PageNode } from '@atmo-dev/kit/page';
import type { EditorState } from './editor.svelte.ts';
import { isConnected, type IntegrationTarget } from './integrations.ts';
import { cardSection, fitsSection, type Destination } from './compose.ts';
import { kindOf } from './document.ts';
import { fits, type Element } from './registry.ts';

// Creation also supports freeform positions and collections with their own editing rules.
// A transfer must additionally preserve the existing node, so cardSection is stricter.
export function manual(section: PageNode) {
	return (
		!section.generatedChildren &&
		!isConnected(section) &&
		(cardSection(section) || ['canvas', 'marquee', 'now'].includes(kindOf(section)))
	);
}

export type Entry = 'global' | 'local' | 'seam' | 'before';
/** Capture before focus changes. Kit replaces immutable sections on every document edit. */
export function placement(
	ed: EditorState,
	entry: Entry,
	anchor = ed.content.find((n) => n.id === ed.currentId)
) {
	const { content, sections } = ed;
	const implicit = entry === 'global' && !anchor && content.length === 1;
	const candidate = implicit ? content[0] : anchor;
	const collection =
		(entry === 'local' || entry === 'global') && candidate && manual(candidate)
			? candidate
			: undefined;
	return {
		page: ed.open,
		sections,
		entry,
		anchor,
		collection,
		implicit: implicit && !!collection,
		index: anchor ? sections.indexOf(anchor) + Number(entry !== 'before') : sections.length
	};
}
export type Placement = ReturnType<typeof placement> & { drop?: Destination };
export const stillValid = (ed: EditorState, target: Placement) =>
	ed.open === target.page &&
	ed.sections.length === target.sections.length &&
	ed.sections.every((section, i) => section === target.sections[i]) &&
	(!target.anchor || target.sections.includes(target.anchor));
export function acceptsContent(target: Placement, entry: Element) {
	const section = target.collection;
	return !!section && fitsSection(section, entry);
}
export function integrationTarget(
	ed: EditorState,
	target?: Placement
): IntegrationTarget & { hasOwner: boolean } {
	const section = target?.collection;
	const kind = section && kindOf(section);
	const gallery = kind === 'gallery' && !target?.implicit;
	return {
		hasOwner: !!ed.publications,
		kind: gallery
			? section?.children?.length
				? 'images'
				: 'gallery'
			: section || target?.entry === 'local'
				? 'tile'
				: 'standalone',
		accepts: (entry) =>
			section && !target?.implicit ? fitsSection(section, entry) : fits('grid', entry),
		feeds: !kind || !!target?.implicit || ['grid', 'links', 'canvas'].includes(kind)
	};
}
export const changed = 'This destination changed. Choose where to add again.';
