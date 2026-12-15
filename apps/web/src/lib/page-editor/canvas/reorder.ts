import {
	edgeScroll,
	holdsHistory,
	swallowClick,
	swallowRelease,
	type trackTransfer
} from '../compose-drag.ts';

/**
 * Reorder rows by dragging a handle (from the round-3 prototype): calls `move(from, to)` as the
 * pointer passes the middle of another row of the same list (`[data-row]`).
 */
export function dragReorder(
	event: PointerEvent,
	from: number,
	move: (from: number, to: number) => void,
	onend?: (cancel: boolean) => void,
	transfer?: ReturnType<typeof trackTransfer>
) {
	const row = (event.currentTarget as HTMLElement).closest<HTMLElement>('[data-row]');
	const list = row?.parentElement;
	if (!row || !list) return;
	event.preventDefault();
	let index = from;
	let lastY = event.clientY;
	let frame = 0;
	let pointer = event;
	const scroll = () => {
		frame = 0;
		const dy = edgeScroll(pointer.clientY);
		if (!dy) return;
		window.scrollBy(0, dy);
		transfer?.update(pointer.clientX, pointer.clientY);
		frame = requestAnimationFrame(scroll);
	};
	const onMove = (moveEvent: PointerEvent) => {
		if (moveEvent.pointerId !== event.pointerId) return;
		pointer = moveEvent;
		if (transfer && !frame) frame = requestAnimationFrame(scroll);
		if (transfer?.update(moveEvent.clientX, moveEvent.clientY)) return;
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
	const stop = (e: Event) => {
		if (e instanceof PointerEvent && e.pointerId !== event.pointerId) return;
		if (e instanceof KeyboardEvent) {
			if (holdsHistory(e) || e.key !== 'Escape') return;
			e.preventDefault();
		}
		cancelAnimationFrame(frame);
		const cancel = e.type !== 'pointerup';
		if (e instanceof KeyboardEvent) swallowRelease();
		if (transfer?.outside) swallowClick();
		onend?.(cancel || !!transfer?.outside);
		transfer?.end(cancel);
		window.removeEventListener('keydown', stop, true);
		window.removeEventListener('blur', stop);
		window.removeEventListener('pointermove', onMove);
		window.removeEventListener('pointerup', stop);
		window.removeEventListener('pointercancel', stop);
	};
	if (onend) {
		window.addEventListener('keydown', stop, true);
		window.addEventListener('blur', stop);
	}
	window.addEventListener('pointermove', onMove);
	window.addEventListener('pointerup', stop);
	window.addEventListener('pointercancel', stop);
}
