import {
	measureSubjects,
	place,
	type Point,
	type Pose,
	type Rect,
	type StickerTarget
} from '../../page/stickers.ts';

// Move freely off the paper. Retain the pin while the sticker still overlaps
// its subject, but never let the record's bounded relative offset trap it.
export function moveSticker(pose: Pose, point: Point, page: Rect, anchor?: StickerTarget) {
	if (anchor) {
		const dx = Math.max(anchor.left - point.x, point.x - anchor.left - anchor.width, 0);
		const dy = Math.max(anchor.top - point.y, point.y - anchor.top - anchor.height, 0);
		if (Math.hypot(dx, dy) <= pose.size / 2 && dx <= anchor.width * 2 && dy <= anchor.height * 2)
			return place(pose, point, page, anchor);
	}
	return place(pose, point, page);
}

const inside = (r: Rect, point: Point) =>
	point.x >= r.left - 1 &&
	point.x <= r.left + r.width + 1 &&
	point.y >= r.top - 1 &&
	point.y <= r.top + r.height + 1;
// The smaller paper wins where a card or photo also belongs to a section.
export function stickerUnder(point: Point, targets: StickerTarget[]) {
	return targets.find((t) => t.card && inside(t, point)) ?? targets.find((t) => inside(t, point));
}

// Page coordinates drift from a card as soon as anything above it reflows: in
// Preview, on another screen or after an edit. So a sticker dropped on a card
// or photo sticks to it. Sections stay opt-in, since every new row changes their
// height. `stay` is the card it was unpinned from by hand: leave that choice alone.
export function dropSticker(
	pose: Pose,
	point: Point,
	page: Rect,
	targets: StickerTarget[],
	stay?: string
) {
	const moved = moveSticker(
		pose,
		point,
		page,
		targets.find((t) => t.id === pose.anchor?.id)
	);
	if (moved.anchor) return moved;
	const card = targets.find((t) => t.card && inside(t, point));
	return card && card.id !== stay ? place(moved, point, page, card) : moved;
}

// A sticker dragged out of the picker lands in page units (x in thousandths).
export function stickerDrop(x: number, y: number) {
	if (typeof document === 'undefined') return;
	const root = document.querySelector<HTMLElement>('[data-atmo-site="editor"]');
	if (!root?.offsetWidth) return;
	const point = { x: (x * root.offsetWidth) / 1000, y };
	const card = measureSubjects(root, root.getBoundingClientRect()).find(
		(t) => t.card && inside(t, point)
	);
	if (!card?.width || !card.height) return;
	return {
		id: card.id,
		x: Math.round(((point.x - card.left) * 1000) / card.width),
		y: Math.round(((point.y - card.top) * 1000) / card.height)
	};
}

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

// Keep the upper left down and roll the opposite edge onto the page. Only
// animate the print, never its hit area, saved rotation or Preview counterpart.
const lifted = {
	transform: 'rotate3d(1,-1,0,24deg) rotate(-3deg)',
	filter: 'drop-shadow(5px 9px 5px rgb(0 0 0 / 24%)) brightness(1.06)'
};
const flat = {
	transform: 'rotate3d(1,-1,0,0deg) rotate(0deg)',
	filter: 'drop-shadow(0 0 0 transparent) brightness(1)'
};
function artwork(id: string) {
	if (
		typeof window === 'undefined' ||
		window.matchMedia('(prefers-reduced-motion: reduce)').matches
	)
		return;
	return document.querySelector(`[data-editing] [data-artwork="${CSS.escape(id)}"]`);
}
// Kit's Sticker stacks the image and, for a material or tilt, a painted canvas in one
// element. Animate that element so the paper moves whichever of the two is showing.
const print = (image: Element | null | undefined) =>
	image?.closest<HTMLElement>('[data-slot="sticker"]') ?? (image as HTMLElement | null | undefined);
function animatePaper(image: HTMLElement, lift: boolean) {
	for (const a of image.getAnimations()) if (a.id === 'sticker-paper') a.cancel();
	const depth = Math.max(480, image.clientWidth * 4);
	const frames = lift
		? [flat, lifted]
		: [
				lifted,
				{ ...flat, offset: 0.62 },
				{
					transform: 'rotate3d(1,-1,0,5deg) rotate(.6deg)',
					offset: 0.79
				},
				flat
			];
	return image.animate(
		frames.map((frame) => ({
			...frame,
			transform: `perspective(${depth}px) ${frame.transform}`,
			transformOrigin: '18% 18%'
		})),
		{
			id: 'sticker-paper',
			duration: lift ? 135 : 330,
			fill: lift ? 'forwards' : 'none',
			easing: 'ease-out'
		}
	);
}
export function peelSticker(id: string) {
	const image = print(artwork(id)?.querySelector('img'));
	if (image) return animatePaper(image, true);
}
export function settleSticker(id: string) {
	const paper = artwork(id);
	if (!paper) return;
	const image = paper.querySelector('img');
	if (image?.complete) animatePaper(print(image)!, false);
	else
		paper.addEventListener(
			'load',
			(event) => {
				if (event.target instanceof HTMLImageElement && paper === artwork(id))
					animatePaper(print(event.target)!, false);
			},
			{ capture: true, once: true }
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
	if (!matchMedia('(prefers-reduced-motion: reduce)').matches) animatePaper(ghost, true);
	const abort = new AbortController();
	const options = { capture: true, signal: abort.signal };
	let last = start;
	let frame = 0;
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
		const aligned = alignSticker(at, size, 0, page, measureSubjects(root, rect), e.altKey ? -1 : 5);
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
