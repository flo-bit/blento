/**
 * The card inventory: every card the editor can add (`page-editor/registry.ts`), with the sizes
 * and Looks the editor offers for it. Pure and route-free, so a public gallery can reuse it.
 */
import { CardDefinitionsByType } from '#lib/cards/index.ts';
import { presetsFor } from '#lib/page-editor/canvas/rules.ts';
import { elements, GROUPS, matches, type Element } from '#lib/page-editor/registry.ts';
import { eligibleLooks, type LookChoice } from '#lib/page/look.ts';
import { examplesOf, type Example } from './examples.ts';

export interface Size {
	label: string;
	/** Desktop grid cells (of 8). */
	w: number;
	h: number;
	/** Phone grid cells (of 8): what the editor stores as the card's default arrangement. */
	mw: number;
	mh: number;
}

export interface Entry {
	/** Unique: the editor type (`social-icons` and `bigsocial` share a card type). */
	id: string;
	cardType: string;
	name: string;
	group: Element['group'];
	element: Element;
	examples: Example[];
}

export const catalog: Entry[] = elements
	.map((element) => ({
		id: element.type.type,
		cardType: element.type.cardType,
		name: element.name,
		group: element.group,
		element,
		examples: examplesOf(element.type.type)
	}))
	.filter((entry, i, all) => all.findIndex((other) => other.id === entry.id) === i);

export const entryOf = (id: string | undefined) => catalog.find((entry) => entry.id === id);

/** Search by name, other names and group, as the Add menu does. */
export function search(query: string): Entry[] {
	const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
	return words.length ? catalog.filter((entry) => matches(entry.element, words)) : catalog;
}

/** In the Add menu's group order. */
export function grouped(entries: Entry[]) {
	return GROUPS.map((group) => ({
		group,
		entries: entries.filter((entry) => entry.group === group)
	})).filter((section) => section.entries.length);
}

/** The size a new card gets in the editor: `size.wide.default` and `size.default`. */
export function defaultSize(entry: Entry): Size {
	const size = entry.element.type.size;
	const w = size?.wide?.default?.width ?? 4;
	const h = size?.wide?.default?.height ?? 4;
	return {
		label: 'Default',
		w,
		h,
		mw: size?.default?.width ?? Math.min(8, w * 2),
		mh: size?.default?.height ?? h * 2
	};
}

/**
 * The size presets the editor offers in this arrangement (`CardSize.svelte`): the phone's own
 * presets on a phone. A card with fewer than two keeps its default size, as the editor shows no
 * choice then.
 */
export function sizesOf(entry: Entry, phone = false): Size[] {
	const offered =
		entry.element.type.size?.resizable === false
			? []
			: presetsFor(CardDefinitionsByType[entry.cardType], phone);
	if (offered.length < 2) return [defaultSize(entry)];
	// `width`/`height`: the preset in the arrangement's own units, as `CardSize` resizes to them.
	return offered.map(({ label, w, h, width, height }) =>
		phone ? { label, w, h, mw: width, mh: height } : { label, w, h, mw: w * 2, mh: h * 2 }
	);
}

/** Every Look the editor offers for this example (link Looks depend on the address). */
export function looksOf(entry: Entry, example?: Example): readonly LookChoice[] {
	const key = entry.id === 'social-icons' ? 'social-icons' : entry.cardType;
	const looks = eligibleLooks(key, example?.settings.href);
	return looks.length ? looks : [{ id: 'auto', name: 'Default', glyph: 'auto' }];
}
