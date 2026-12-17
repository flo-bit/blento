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
	/** Desktop grid cells. */
	w: number;
	h: number;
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

/** The size presets the editor offers; a card without any keeps its one default size. */
export function sizesOf(entry: Entry): Size[] {
	const offered = presetsFor(CardDefinitionsByType[entry.cardType], false).filter(
		() => entry.element.type.size?.resizable !== false
	);
	if (offered.length) return offered.map(({ label, w, h }) => ({ label, w, h }));
	const own = entry.element.type.size?.wide?.default;
	return [{ label: 'Default', w: own?.width ?? 4, h: own?.height ?? 2 }];
}

/** The size a new card gets in the editor. */
export function defaultSize(entry: Entry): Size {
	const own = entry.element.type.size?.wide?.default;
	const sizes = sizesOf(entry);
	return (
		sizes.find((size) => size.w === own?.width && size.h === own?.height) ?? {
			label: 'Default',
			w: own?.width ?? sizes[0].w,
			h: own?.height ?? sizes[0].h
		}
	);
}

/** Every Look the editor offers for this example (link Looks depend on the address). */
export function looksOf(entry: Entry, example?: Example): readonly LookChoice[] {
	const key = entry.id === 'social-icons' ? 'social-icons' : entry.cardType;
	const looks = eligibleLooks(key, example?.settings.href);
	return looks.length ? looks : [{ id: 'auto', name: 'Default', glyph: 'auto' }];
}
