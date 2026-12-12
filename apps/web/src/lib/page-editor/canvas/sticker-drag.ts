import type { Point } from '../../page/stickers.ts';

// Track the pointer independently of the picker: closing its popover on lift
// makes the whole canvas available, including the area behind the picker.
export function dragSticker(
	start: PointerEvent,
	image: HTMLImageElement,
	root: HTMLElement,
	size: number,
	onend: (point?: Point) => void
) {
	const ghost = image.cloneNode(false) as HTMLImageElement;
	ghost.alt = '';
	ghost.loading = 'eager';
	ghost.className =
		'pointer-events-none fixed z-[100] -translate-x-1/2 -translate-y-1/2 object-contain drop-shadow-lg';
	ghost.style.width = ghost.style.height = `${size}px`;
	ghost.dataset.stickerDrag = '';
	document.body.append(ghost);
	const abort = new AbortController();
	const options = { capture: true, signal: abort.signal };
	let last = start;
	let frame = 0;
	function point(e: PointerEvent) {
		const rect = root.getBoundingClientRect();
		if (
			e.clientX < rect.left ||
			e.clientX >= rect.right ||
			e.clientY < Math.max(rect.top, 56) ||
			e.clientY >= Math.min(rect.bottom, window.innerHeight)
		)
			return;
		return {
			x: ((e.clientX - rect.left) * 1000) / rect.width,
			y: ((e.clientY - rect.top) * root.offsetHeight) / rect.height
		};
	}
	function scroll() {
		frame = 0;
		const dy = last.clientY < 90 ? -10 : last.clientY > window.innerHeight - 42 ? 10 : 0;
		if (!dy) return;
		const before = window.scrollY;
		window.scrollBy(0, dy);
		if (window.scrollY !== before) frame = requestAnimationFrame(scroll);
	}
	function move(e: PointerEvent) {
		if (e.pointerId !== start.pointerId) return;
		last = e;
		ghost.style.left = `${e.clientX}px`;
		ghost.style.top = `${e.clientY}px`;
		ghost.style.opacity = point(e) ? '0.92' : '0.3';
		if (!frame) frame = requestAnimationFrame(scroll);
	}
	function finish(at?: Point) {
		if (abort.signal.aborted) return;
		abort.abort();
		cancelAnimationFrame(frame);
		ghost.remove();
		onend(at);
	}
	const cancel = () => finish();
	window.addEventListener('pointermove', move, options);
	window.addEventListener(
		'pointerup',
		(e) => {
			if (e.pointerId === start.pointerId) finish(point(e));
		},
		options
	);
	window.addEventListener(
		'pointercancel',
		(e) => {
			if (e.pointerId === start.pointerId) cancel();
		},
		options
	);
	// Focus leaves the picker button as the sheet closes; only cancel when
	// the window itself loses focus.
	window.addEventListener('blur', cancel, { signal: abort.signal });
	window.addEventListener(
		'keydown',
		(e) => {
			if (e.key === 'Escape') {
				e.preventDefault();
				cancel();
			}
		},
		options
	);
	move(start);
	return cancel;
}
