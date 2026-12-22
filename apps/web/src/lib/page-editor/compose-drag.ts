import type { PageNode } from '@atmo-dev/kit/page';
import type { EditorState } from './editor.svelte.ts';
import { kindOf } from './document.ts';
import { accepts, cardOf, freeCell, transfer, type Card, type Destination } from './compose.ts';

/** What follows the pointer: a copy of the lifted tile or card, never the live one. */
export function dragGhost(source: HTMLElement, event: { clientX: number; clientY: number }) {
	const from = source.getBoundingClientRect();
	// A large card shrinks to a tile, so the page under it stays readable. A long row keeps
	// its text size and is cut off instead.
	const fit = Math.min(1, 140 / from.height);
	const scale = Math.max(Math.min(fit, 240 / from.width), Math.min(fit, 40 / from.height));
	const el = document.createElement('div');
	el.dataset.pickerDrag = '';
	el.setAttribute('aria-hidden', 'true');
	el.inert = true;
	const copy = source.cloneNode(true) as HTMLElement;
	// Never start a second player or frame, and keep ids and editor hooks unique.
	// Nor the editor's own controls on a card.
	for (const node of copy.querySelectorAll('iframe, video, audio, object, embed, button'))
		node.remove();
	// The picker unmounts on lift. Keep only the static illustrations' local clip
	// references, with new ids so the ghost can coexist with the original tile.
	const clips = new Map<string, Element>();
	for (const clip of copy.querySelectorAll('svg[data-picker-art] clipPath[id]'))
		clips.set(`url(#${clip.id})`, clip);
	for (const node of [copy, ...copy.querySelectorAll<HTMLElement>('*')]) {
		node.removeAttribute('id');
		for (const name of ['node', 'section', 'tile', 'choice', 'stickerCard', 'free'])
			delete node.dataset[name];
	}
	for (const group of copy.querySelectorAll('svg[data-picker-art] [clip-path]')) {
		const clip = clips.get(group.getAttribute('clip-path')!);
		if (!clip) continue;
		clip.id ||= `ghost-${crypto.randomUUID()}`;
		group.setAttribute('clip-path', `url(#${clip.id})`);
	}
	copy.style.cssText = `position:absolute;inset:0 auto auto 0;width:${from.width}px;height:${from.height}px;margin:0;transform:scale(${scale});transform-origin:0 0`;
	el.appendChild(copy);
	el.className =
		'pointer-events-none fixed top-0 left-0 z-[100] overflow-hidden rounded-xl bg-base-50 text-base-950 shadow-xl ring-2 ring-accent-600 transition-opacity duration-150 motion-reduce:transition-none dark:bg-base-900 dark:text-base-100 dark:ring-accent-400';
	const width = Math.min(240, from.width * scale);
	const height = from.height * scale;
	el.style.width = `${width}px`;
	el.style.height = `${height}px`;
	// Held where it was grabbed, like a card moved inside its grid.
	const grab = {
		x: Math.max(0, Math.min(width, (event.clientX - from.left) * scale)),
		y: Math.max(0, Math.min(height, (event.clientY - from.top) * scale))
	};
	document.body.appendChild(el);
	return {
		el,
		move(x: number, y: number, valid: boolean) {
			const left = Math.max(4, Math.min(innerWidth - width - 4, x - grab.x));
			const top = Math.max(4, Math.min(innerHeight - height - 4, y - grab.y));
			el.style.translate = `${left}px ${top}px`;
			el.style.opacity = valid ? '0.92' : '0.5';
		},
		remove: () => el.remove()
	};
}

// The picker and existing content share the same hit boxes and insertion markers.
export function dropMarker(ed: EditorState) {
	let marked: HTMLElement | undefined;
	let insertion: HTMLElement | undefined;
	let grown: HTMLElement | undefined;

	function clear() {
		if (marked) {
			delete marked.dataset.transfer;
			for (const name of ['label', 'x', 'y', 'w', 'h', 'm'])
				marked.style.removeProperty(`--drop-${name}`);
		}
		if (insertion) delete insertion.dataset.insert;
		grown?.style.removeProperty('min-height');
		marked = insertion = grown = undefined;
	}
	function mark(
		section: HTMLElement,
		target: PageNode,
		x: number,
		y: number,
		card: { type: Card['type']; node?: PageNode },
		add = false
	) {
		const destination: Destination = { page: ed.open, section: target.id };
		marked = section;
		section.dataset.transfer = `${add ? 'Add' : 'Move'} to ${ed.sectionName(target)}`;
		const box = section.getBoundingClientRect();
		section.style.setProperty(
			'--drop-label',
			`${Math.max(0, Math.min(box.height - 20, 86 - box.top)) / ed.zoom}px`
		);
		const grid = section.querySelector<HTMLElement>('[data-transfer-grid]');
		const canvas = section.querySelector<HTMLElement>('[data-canvas-editor] .canvas-frame');
		if (canvas) {
			const center = ed.canvasCenter.get(target.id);
			const rect = canvas.getBoundingClientRect();
			if (!center?.scale || x < rect.left || x > rect.right || y < rect.top || y > rect.bottom) {
				clear();
				return;
			}
			const scale = center.scale * (rect.width / canvas.clientWidth);
			destination.point = {
				x: center.x + (x - rect.left - rect.width / 2) / scale,
				y: center.y + (y - rect.top - rect.height / 2) / scale
			};
			section.style.setProperty('--drop-x', `${((x - rect.left) * 100) / rect.width}%`);
			section.style.setProperty('--drop-y', `${((y - rect.top) * 100) / rect.height}%`);
		} else if (grid) {
			const box = grid.getBoundingClientRect();
			const unit = box.width / 8;
			if (unit > 0) {
				destination.point = { x: (x - box.left) / unit, y: (y - box.top) / unit };
				try {
					const arrangement = ed.gridArrangement(target);
					const cell = freeCell(card, target, arrangement, destination.point);
					const row = grid.clientWidth / 8;
					// The card's own box: its cell less the theme's gutter, as Grid draws it.
					section.style.setProperty(
						'--drop-m',
						arrangement === 'wide'
							? 'var(--theme-card-margin-wide, 16px)'
							: 'var(--theme-card-margin, 12px)'
					);
					section.style.setProperty('--drop-x', `${cell.x * 12.5}%`);
					section.style.setProperty('--drop-y', `${cell.y * row}px`);
					section.style.setProperty('--drop-w', `${cell.width * 12.5}%`);
					section.style.setProperty('--drop-h', `${cell.height * row}px`);
					// Room for a place below the last row, as the grid will have after the drop.
					if ((cell.y + cell.height) * row > grid.clientHeight + 1) {
						grown = grid;
						grid.style.minHeight = `${(cell.y + cell.height) * row}px`;
					}
				} catch {
					clear();
					return;
				}
			}
		} else {
			// The nearest item: a release in a gap or under the last one still lands beside it.
			const row = kindOf(target) === 'links';
			let hit: HTMLElement | undefined;
			let i = -1;
			let near = Infinity;
			for (const el of section.querySelectorAll<HTMLElement>('[data-node]')) {
				const at = target.children?.findIndex((n) => n.id === el.dataset.node) ?? -1;
				if (at < 0) continue;
				const r = el.getBoundingClientRect();
				if (!r.width || !r.height) continue;
				const far = Math.hypot(
					Math.max(r.left - x, 0, x - r.right),
					Math.max(r.top - y, 0, y - r.bottom)
				);
				if (far < near) [hit, i, near] = [el, at, far];
			}
			if (hit) {
				const box = hit.getBoundingClientRect();
				const after = row ? y > box.top + box.height / 2 : x > box.left + box.width / 2;
				destination.index = i + Number(after);
				insertion = hit;
				hit.dataset.insert = row ? (after ? 'bottom' : 'top') : after ? 'right' : 'left';
			}
		}
		return destination;
	}
	return { mark, clear };
}

// A different section never receives an edit until release, even during auto-scroll.
export function trackTransfer(ed: EditorState, id: string, handle: HTMLElement) {
	const source = handle.closest<HTMLElement>('[data-section]');
	const card = cardOf(ed, id);
	if (!source || !card || ed.content.length < 2) return;
	const page = ed.open;
	const root = source.closest('[data-atmo-site]');
	const marker = dropMarker(ed);
	let destination: Destination | undefined;
	let outside = false;
	let ghost: ReturnType<typeof dragGhost> | undefined;
	// The card snaps back into its own section while it is away: a copy follows the pointer.
	const follow = (x: number, y: number) => {
		if (!outside) {
			ghost?.remove();
			ghost = undefined;
			return;
		}
		const el = source.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`);
		if (!ghost && el) ghost = dragGhost(el, { clientX: x, clientY: y });
		ghost?.move(x, y, !!destination);
	};
	const update = (x: number, y: number) => {
		marker.clear();
		destination = undefined;
		const section = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-section]');
		const rect = source.getBoundingClientRect();
		outside = section
			? section !== source
			: y < rect.top || y > rect.bottom || x < rect.left || x > rect.right;
		if (outside && section && root?.contains(section) && ed.open === page) {
			const target = ed.content.find((s) => s.id === section.dataset.section);
			if (target && accepts(target, card)) destination = marker.mark(section, target, x, y, card);
		}
		follow(x, y);
		return outside;
	};
	const end = (cancel: boolean) => {
		const to = destination;
		marker.clear();
		ghost?.remove();
		ghost = undefined;
		if (!cancel && outside && ed.open === page) {
			const current = cardOf(ed, id);
			// Canceling a Grid preview can restore a fresh copy of the same serialized node.
			if (!to) ed.say('Drop on a compatible section.');
			else if (
				current &&
				current.source === card.source &&
				JSON.stringify(current.node) === JSON.stringify(card.node)
			)
				transfer(ed, current, to, 'move');
			else ed.say('This item changed. Try moving it again.');
		}
	};
	return {
		update,
		end,
		get outside() {
			return outside;
		}
	};
}

/** Media's own pointer capture still handles reordering. Listen beside it, and only act if
 * the pointer leaves the block. A sole slide has no reorder grip: its body can drag by mouse. */
export function mediaTransfer(event: PointerEvent, ed: EditorState, section: PageNode) {
	if (
		event.button !== 0 ||
		!event.isPrimary ||
		ed.content.length < 2 ||
		!['carousel', 'gallery'].includes(kindOf(section))
	)
		return;
	const el = event.target;
	if (!(el instanceof Element)) return;
	const tile = el.closest<HTMLElement>('[data-media-id]');
	const id = tile?.querySelector<HTMLElement>('[data-node]')?.dataset.node ?? tile?.dataset.mediaId;
	if (!tile || !id) return;
	const grip = el.closest('.grip');
	if (
		!grip &&
		(event.pointerType !== 'mouse' ||
			section.children?.length !== 1 ||
			el.closest(
				'input,textarea,button:not([data-draggable]),a,[contenteditable=true],.caption,.reposition,[role=slider]'
			))
	)
		return;
	const drag = trackTransfer(ed, id, tile);
	if (!drag) return;
	let active = false;
	let frame = 0;
	let point = event;
	const scroll = () => {
		frame = 0;
		const delta = edgeScroll(point.clientY);
		if (!delta) return;
		window.scrollBy(0, delta);
		drag.update(point.clientX, point.clientY);
		frame = requestAnimationFrame(scroll);
	};
	const move = (e: PointerEvent) => {
		if (e.pointerId !== event.pointerId) return;
		if (!active && Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) < 5) return;
		active = true;
		point = e;
		drag.update(e.clientX, e.clientY);
		if (!frame) frame = requestAnimationFrame(scroll);
	};
	const finish = (e: Event) => {
		if (e instanceof PointerEvent && e.pointerId !== event.pointerId) return;
		if (e instanceof KeyboardEvent && e.key !== 'Escape') return;
		window.removeEventListener('pointermove', move, true);
		window.removeEventListener('pointerup', finish, true);
		window.removeEventListener('pointercancel', finish, true);
		window.removeEventListener('keydown', finish, true);
		window.removeEventListener('blur', finish);
		cancelAnimationFrame(frame);
		if (active && drag.outside) swallowClick();
		if (e.type !== 'pointerup' && grip?.hasPointerCapture(event.pointerId))
			grip.releasePointerCapture(event.pointerId);
		drag.end(e.type !== 'pointerup');
	};
	window.addEventListener('pointermove', move, true);
	window.addEventListener('pointerup', finish, true);
	window.addEventListener('pointercancel', finish, true);
	window.addEventListener('keydown', finish, true);
	window.addEventListener('blur', finish);
}
/** Undo and redo wait for a held card: history must not change under an open transaction. */
export function holdsHistory(event: KeyboardEvent) {
	if (!(event.metaKey || event.ctrlKey) || !['z', 'y'].includes(event.key.toLowerCase()))
		return false;
	event.preventDefault();
	event.stopPropagation();
	return true;
}
/** After Escape the pointer is still down: its release is not a click on what is under it. */
export function swallowRelease() {
	const done = (event: Event) => {
		window.removeEventListener('pointerup', done, true);
		window.removeEventListener('pointercancel', done, true);
		if (event.type === 'pointerup') swallowClick();
	};
	window.addEventListener('pointerup', done, true);
	window.addEventListener('pointercancel', done, true);
}
export function swallowClick() {
	const swallow = (e: MouseEvent) => {
		e.preventDefault();
		e.stopPropagation();
	};
	window.addEventListener('click', swallow, { capture: true, once: true });
	setTimeout(() => window.removeEventListener('click', swallow, true));
}
export function edgeScroll(y: number) {
	return y < 72 ? -10 : y > window.innerHeight - 72 ? 10 : 0;
}
