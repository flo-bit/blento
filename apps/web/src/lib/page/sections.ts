import { blocks, isBlock } from './blocks.ts';
import type { ViewNode } from './types.ts';
import {
	CalendarDays,
	Frame,
	LayoutGrid,
	List,
	Newspaper,
	Rss,
	Shapes,
	Type
} from '@sketchyicons/svelte';

// Keep components out of this module: published pages must not import the editor. `canvas` and
// `view` select the editor and published layouts; `cards` is the policy for unlisted card types.
export const sections = {
	grid: {
		name: 'Cards',
		icon: LayoutGrid,
		canvas: 'Grid',
		view: 'grid',
		cards: 'all',
		create: [{ preset: 'grid' }]
	},
	links: {
		name: 'Links',
		icon: List,
		canvas: 'Rows',
		view: 'flow',
		cards: 'opt-in',
		create: [{ preset: 'links' }]
	},
	// A Cards grid whose cards lie freely, with drawings, text and shapes (`canvas.ts`).
	canvas: {
		name: 'Canvas',
		icon: Frame,
		canvas: 'Canvas',
		view: 'grid',
		cards: 'all',
		create: [{ preset: 'grid' }]
	},
	...blocks,
	text: {
		name: 'Text',
		icon: Type,
		canvas: 'Text',
		view: 'leaf',
		cards: 'none',
		create: [{ preset: 'text' }]
	},
	list: {
		name: 'List',
		icon: Rss,
		canvas: 'Preview',
		view: 'leaf',
		cards: 'none',
		create: [
			{ source: 'posts', name: 'Posts', icon: Rss },
			{ source: 'blog', name: 'Blog', icon: Newspaper },
			{ source: 'events', name: 'Events', icon: CalendarDays }
		]
	},
	profile: {
		name: 'Profile',
		icon: Shapes,
		canvas: 'Profile',
		view: 'profile',
		cards: 'none',
		create: []
	},
	other: {
		name: 'Section',
		icon: Shapes,
		canvas: 'Preview',
		view: 'leaf',
		cards: 'none',
		create: []
	}
} as const;

export type SectionKind = keyof typeof sections;

export const sectionKinds = Object.keys(sections).filter(
	(kind) => kind !== 'projects' || isBlock(kind)
) as SectionKind[];

/** A named variant of an existing layout. Built-in presets still use structural detection. */
export function variantOf(preset: unknown, base: SectionKind) {
	return sectionKinds.find(
		(kind) =>
			kind === preset &&
			kind !== base &&
			sections[kind].create.some((choice) => 'preset' in choice && choice.preset === base)
	);
}

/** The view tree already carries the layout; no additional data in the published payload. */
export function sectionOf(node: Exclude<ViewNode, { type: 'profile' }>): CardSection {
	if (node.type === 'leaf') {
		if (node.body.kind === 'list') return { kind: 'list' };
		return { kind: node.item.cardType === 'text' ? 'text' : 'other' };
	}
	return {
		kind: node.sectionKind ?? (node.type === 'grid' ? 'grid' : 'links'),
		compact: node.type === 'flow' && node.horizontal
	};
}

/** The enclosing section, not the card's own presentation. A horizontal flow uses compact rows. */
export interface CardSection {
	kind: SectionKind;
	compact?: boolean;
}
