import { measureSubjects, type Point, type Rect, type StickerTarget } from '../../page/stickers.ts';

export type Guide = { at: number; start: number; length: number };
export type Alignment = { point: Point; x?: Guide; y?: Guide };

// Snap in page units, not normalized record coordinates. Consider only nearby
// paper so a distant card does not pull the pointer across unrelated content.
export function alignSticker(
	point: Point,
	size: number,
	angle: number,
	page: Rect,
	targets: StickerTarget[],
	distance = 5
): Alignment {
	const radians = (angle * Math.PI) / 180;
	const radius = (size * (Math.abs(Math.cos(radians)) + Math.abs(Math.sin(radians)))) / 2;
	const result: Alignment = { point: { ...point } };
	function offer(axis: 'x' | 'y', at: number, offset: number, start: number, length: number) {
		const candidate = at + offset;
		const delta = Math.abs(candidate - point[axis]);
		if (delta > distance || (result[axis] && delta >= Math.abs(result.point[axis] - point[axis])))
			return;
		result.point[axis] = candidate;
		result[axis] = { at, start, length };
	}
	for (const rect of targets) {
		const { left, top, width, height } = rect;
		const right = left + width,
			bottom = top + height;
		if (
			point.x < left - distance ||
			point.x > right + distance ||
			point.y < top - distance ||
			point.y > bottom + distance
		)
			continue;
		offer('x', left + width / 2, 0, top, height);
		offer('y', top + height / 2, 0, left, width);
		for (const offset of [0, radius]) {
			offer('x', left, offset, top, height);
			offer('x', right, -offset, top, height);
			offer('y', top, offset, left, width);
			offer('y', bottom, -offset, left, width);
		}
	}
	offer('x', page.width / 2, 0, 0, page.height);
	offer('x', 0, radius, 0, page.height);
	offer('x', page.width, -radius, 0, page.height);
	offer('y', 0, radius, 0, page.width);
	return result;
}

// Animate the print, never the hit area or its persisted transform.
export function settleSticker(id: string) {
	if (
		typeof window === 'undefined' ||
		!window.matchMedia('(prefers-reduced-motion: no-preference)').matches
	)
		return;
	const image = document.querySelector(`[data-editing] [data-artwork="${CSS.escape(id)}"] img`);
	image?.animate(
		[
			{ transform: 'scale(1.055)' },
			{ transform: 'scale(.978)', offset: 0.62 },
			{ transform: 'scale(1)' }
		],
		{ duration: 185, easing: 'ease-out' }
	);
}

// Shared by the picker ghost (before a sticker layer exists) and canvas moves.
export function stickerGuides(root: HTMLElement) {
	const guides = (['x', 'y'] as const).map((axis) => {
		const line = document.createElement('span');
		line.className = 'pointer-events-none absolute z-20 bg-accent-500 ring-1 ring-white/60';
		line.dataset.stickerGuide = axis;
		line.hidden = true;
		root.append(line);
		return { axis, line };
	});
	return {
		show(aligned?: Alignment) {
			for (const { axis, line } of guides) {
				const guide = aligned?.[axis];
				line.hidden = !guide;
				if (!guide) continue;
				const vertical = axis === 'x';
				line.style.left = `${vertical ? guide.at : guide.start}px`;
				line.style.top = `${vertical ? guide.start : guide.at}px`;
				line.style.width = `${vertical ? 1 : guide.length}px`;
				line.style.height = `${vertical ? guide.length : 1}px`;
			}
		},
		remove() {
			for (const { line } of guides) line.remove();
		}
	};
}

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
	const targets = measureSubjects(root, root.getBoundingClientRect());
	const guides = stickerGuides(root);
	function point(e: PointerEvent) {
		const rect = root.getBoundingClientRect();
		ghost.style.left = `${e.clientX}px`;
		ghost.style.top = `${e.clientY}px`;
		if (
			e.clientX < rect.left ||
			e.clientX >= rect.right ||
			e.clientY < Math.max(rect.top, 56) ||
			e.clientY >= Math.min(rect.bottom, window.innerHeight)
		) {
			guides.show();
			return;
		}
		const page = { width: root.offsetWidth, height: root.offsetHeight, left: 0, top: 0 };
		const scale = rect.width / page.width;
		const at = { x: (e.clientX - rect.left) / scale, y: (e.clientY - rect.top) / scale };
		const aligned = alignSticker(at, size, 0, page, targets, e.altKey ? -1 : 5);
		guides.show(aligned);
		ghost.style.left = `${rect.left + aligned.point.x * scale}px`;
		ghost.style.top = `${rect.top + aligned.point.y * scale}px`;
		return { x: (aligned.point.x * 1000) / page.width, y: aligned.point.y };
	}
	function scroll() {
		frame = 0;
		const dy = last.clientY < 90 ? -10 : last.clientY > window.innerHeight - 42 ? 10 : 0;
		if (!dy) return;
		const before = window.scrollY;
		window.scrollBy(0, dy);
		if (window.scrollY !== before) {
			point(last);
			frame = requestAnimationFrame(scroll);
		}
	}
	function move(e: PointerEvent) {
		if (e.pointerId !== start.pointerId) return;
		last = e;
		ghost.style.opacity = point(e) ? '0.92' : '0.3';
		if (!frame) frame = requestAnimationFrame(scroll);
	}
	function finish(at?: Point) {
		if (abort.signal.aborted) return;
		abort.abort();
		cancelAnimationFrame(frame);
		ghost.remove();
		guides.remove();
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
