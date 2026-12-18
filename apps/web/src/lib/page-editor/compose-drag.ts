import type { PageNode } from '@atmo-dev/kit/page';
import type { EditorState } from './editor.svelte.ts';
import { kindOf } from './document.ts';
import { accepts, cardOf, freeCell, transfer, type Card, type Destination } from './compose.ts';

// The picker and existing content share the same hit boxes and insertion markers.
export function dropMarker(ed: EditorState) {
	let marked: HTMLElement | undefined;
	let insertion: HTMLElement | undefined;

	function clear() {
		if (marked) {
			delete marked.dataset.transfer;
			for (const name of ['label', 'x', 'y', 'w', 'h'])
				marked.style.removeProperty(`--drop-${name}`);
		}
		if (insertion) delete insertion.dataset.insert;
		marked = insertion = undefined;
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
					const cell = freeCell(card, target, ed.gridArrangement(target), destination.point);
					section.style.setProperty('--drop-x', `${cell.x * 12.5}%`);
					section.style.setProperty('--drop-y', `${(cell.y * grid.clientWidth) / 8}px`);
					section.style.setProperty('--drop-w', `${cell.width * 12.5}%`);
					section.style.setProperty('--drop-h', `${(cell.height * grid.clientWidth) / 8}px`);
				} catch {
					clear();
					return;
				}
			}
		} else {
			const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-node]');
			const i = target.children?.findIndex((n) => n.id === hit?.dataset.node) ?? -1;
			if (hit && i >= 0) {
				const box = hit.getBoundingClientRect();
				const row = kindOf(target) === 'links';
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
	const update = (x: number, y: number) => {
		marker.clear();
		destination = undefined;
		const section = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-section]');
		const rect = source.getBoundingClientRect();
		outside = section
			? section !== source
			: y < rect.top || y > rect.bottom || x < rect.left || x > rect.right;
		if (!outside || !section || !root?.contains(section) || ed.open !== page) return outside;
		const target = ed.content.find((s) => s.id === section.dataset.section);
		if (target && accepts(target, card)) destination = marker.mark(section, target, x, y, card);
		return true;
	};
	const end = (cancel: boolean) => {
		const to = destination;
		marker.clear();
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
	const id = tile?.dataset.mediaId;
	if (!tile || !id) return;
	const grip = el.closest('.grip');
	if (
		!grip &&
		(event.pointerType !== 'mouse' ||
			section.children?.length !== 1 ||
			el.closest(
				'input,textarea,button,a,[contenteditable=true],.caption,.reposition,[role=slider]'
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
