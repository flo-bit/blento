/** Read the glyph hit in the still-rendered label, before swapping it for an input. */
export function caretOffset(event: MouseEvent) {
	if (!event.detail || !(event.currentTarget instanceof HTMLElement)) return;
	const root = event.currentTarget;
	const { clientX: x, clientY: y } = event;
	const hit = document.caretPositionFromPoint?.(x, y);
	const legacy = hit ? null : document.caretRangeFromPoint?.(x, y);
	const node = hit?.offsetNode ?? legacy?.startContainer;
	if (!node || !root.contains(node)) return;
	const range = document.createRange();
	range.selectNodeContents(root);
	range.setEnd(node, hit?.offset ?? legacy!.startOffset);
	return range.toString().length;
}
