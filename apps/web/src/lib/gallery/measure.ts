/** A card's real size on a published page: the grid's width and margins at each viewport. */
export const GRID = {
	/** `max-w-4xl` (896 px) less the section's `lg:px-8`. */
	desktop: { width: 832, columns: 8 },
	/** A 390 px phone less the section's `px-2`. */
	mobile: { width: 374, columns: 8 }
} as const;

/** Width and height in px of a card of these cells (of 8) in the page's grid. */
export function cardBox(w: number, h: number, phone: boolean) {
	const grid = phone ? GRID.mobile : GRID.desktop;
	const unit = grid.width / grid.columns;
	return { width: w * unit, height: h * unit, cells: { w, h } };
}
