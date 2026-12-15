/** Inner dimensions exclude the heading and card padding. Keep all links in SSR / without JS. */
export function preview(look: string, width: number, height: number, total: number) {
	const list = look === 'list' || (look === 'auto' && width < 205 && height >= 225);
	const tight = !list && width < 144;
	const compact = height > 0 && height < (tight ? 48 : 54);
	// Match the minimum track sizes and gaps in CollectionsView.
	const columns = Math.max(1, Math.floor((width + 4) / (list ? 148 : tight ? 60 : 68)));
	const rows = Math.max(1, Math.floor((height + 6) / (list ? 44 : tight ? 54 : 60)));
	const fits = !width || !height || look === 'technical' || columns * rows >= total;
	const visible = fits ? total : columns * rows - 1;
	return { list, tight, compact, visible, more: total - visible };
}
