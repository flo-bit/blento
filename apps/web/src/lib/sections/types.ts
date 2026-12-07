import type { Snippet } from 'svelte';
import type { Item, SectionRecord } from '#lib/types.ts';

export type SectionContentProps = {
	section: SectionRecord;
	items: Item[];
	isMobile: boolean;
};

export type EditingGridSectionProps = SectionContentProps & {
	selectedCardId: string | null;
	isCoarse: boolean;
	onlayoutchange: () => void;
	ondeselect: () => void;
	onrequestaddcard: () => void;
	oncreatefilecards: (files: File[]) => Promise<Item[]>;
	onactivate: () => void;
	onrefchange: (el: HTMLDivElement | undefined) => void;
	/** Shown instead of the plain "Add a card" box while this grid has no cards. */
	empty?: Snippet;
	/** The inside of a card the editor shows read-only (the page.atmo editor's unknown nodes). */
	readonlyCard?: Snippet<[Item]>;
	isReadonly?: (item: Item) => boolean;
};

export type AddItemOptions = {
	gridRef?: HTMLDivElement;
	isMobile: boolean;
};
