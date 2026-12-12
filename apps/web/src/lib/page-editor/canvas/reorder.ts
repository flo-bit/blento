/**
 * Reorder rows by dragging a handle (from the round-3 prototype): calls `move(from, to)` as the
 * pointer passes the middle of another row of the same list (`[data-row]`).
 */
export function dragReorder(
	event: PointerEvent,
	from: number,
	move: (from: number, to: number) => void,
	onend?: () => void
) {
	const row = (event.currentTarget as HTMLElement).closest<HTMLElement>('[data-row]');
	const list = row?.parentElement;
	if (!row || !list) return;
	event.preventDefault();
	let index = from;
	let lastY = event.clientY;
	const onMove = (moveEvent: PointerEvent) => {
		const down = moveEvent.clientY > lastY;
		lastY = moveEvent.clientY;
		const rows = [...list.querySelectorAll<HTMLElement>(':scope > [data-row]')];
		// Hit-test the final positions, not the animated rectangles crossing the pointer.
		const top = list.getBoundingClientRect().top + list.clientTop - list.scrollTop;
		const to = rows.filter((other, i) => {
			if (i === index) return false;
			if (other.offsetParent === list)
				return moveEvent.clientY > top + other.offsetTop + other.offsetHeight / 2;
			const box = other.getBoundingClientRect();
			return moveEvent.clientY > box.top + box.height / 2;
		}).length;
		if (to === index || to > index !== down) return;
		move(index, to);
		index = to;
	};
	const stop = () => {
		onend?.();
		window.removeEventListener('pointermove', onMove);
		window.removeEventListener('pointerup', stop);
		window.removeEventListener('pointercancel', stop);
	};
	window.addEventListener('pointermove', onMove);
	window.addEventListener('pointerup', stop);
	window.addEventListener('pointercancel', stop);
}
