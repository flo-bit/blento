import type { EditorState } from './editor.svelte.ts';
import type { Element } from './registry.ts';
import { elements, familyMembers, liveFeed } from './registry.ts';
import type { layouts } from './add-layouts.ts';
import {
	dragGhost,
	dropMarker,
	edgeScroll,
	holdsHistory,
	swallowClick,
	swallowRelease
} from './compose-drag.ts';
import {
	acceptsContent,
	changed,
	integrationTarget,
	placement,
	stillValid,
	type Placement
} from './placement.ts';
import { integrationEntries } from './integrations.ts';

export type PickerItem =
	| { element: Element; settings?: Record<string, unknown>; prefill?: string }
	| { layout: (typeof layouts)[number] }
	| { app: string; initial?: string }
	/** A tile with several variants: the variant is chosen after the drop. */
	| { family: string }
	| { category: 'music' | 'gallery' };

/** No Kit transaction until release and, for configurable content, confirmation. */
export function pickerDrag(
	ed: EditorState,
	event: PointerEvent,
	item: PickerItem,
	collapse: () => void,
	finish: (target?: Placement) => void
) {
	// Let a finger scroll the full-screen sheet. Tapping the local plus targets the same section.
	if (event.button !== 0 || !event.isPrimary || event.pointerType === 'touch') return;
	const start = ed.insertion;
	const column = document.querySelector<HTMLElement>('[data-editor-content]');
	const tile = event.currentTarget;
	if (!start || !column || !(tile instanceof HTMLElement)) return;
	const root = column.closest<HTMLElement>('[data-atmo-site]') ?? column;
	const marker = dropMarker(ed);
	let seam: HTMLElement | undefined;
	let frame = 0;
	let pointer = event;
	let ghost: ReturnType<typeof dragGhost> | undefined;
	const clear = () => {
		marker.clear();
		if (seam) delete seam.dataset.dropSide;
		seam = undefined;
	};
	function find(x: number, y: number): Placement | undefined {
		const hit = document.elementFromPoint(x, y);
		if (!hit || !root.contains(hit) || !stillValid(ed, start!)) return;
		let el = column!.contains(hit) ? hit.closest<HTMLElement>('[data-section]') : null;
		if (!ed.content.length) {
			seam = column!.querySelector<HTMLElement>('[data-empty-page]') ?? undefined;
			if (!seam) return;
			seam.dataset.dropSide = 'before';
			return placement(ed, 'seam');
		}
		// Above or below the sections, or in their margins: the nearest one, at its nearest point.
		let beyond = false;
		if (!el) {
			const bounds = column!.getBoundingClientRect();
			if (x < bounds.left || x > bounds.right) return;
			let near = Infinity;
			for (const other of column!.querySelectorAll<HTMLElement>('[data-section]')) {
				const r = other.getBoundingClientRect();
				const far = Math.hypot(
					Math.max(r.left - x, 0, x - r.right),
					Math.max(r.top - y, 0, y - r.bottom)
				);
				if (far < near) [el, near] = [other, far];
			}
			if (!el) return;
			const r = el.getBoundingClientRect();
			beyond = y < r.top || y > r.bottom;
			x = Math.max(r.left + 1, Math.min(r.right - 1, x));
			y = Math.max(r.top + 1, Math.min(r.bottom - 1, y));
		}
		const section = ed.content.find((s) => s.id === el.dataset.section);
		if (!section) return;
		const box = el.getBoundingClientRect();
		const before = y < box.top + box.height / 2;
		const boundary = before ? box.top : box.bottom;
		const edge = Math.min(22, box.height / 4);
		const boundaryDrop = () => {
			seam = el!;
			seam.dataset.dropSide = before ? 'before' : 'after';
			return placement(ed, before ? 'before' : 'seam', section);
		};
		// Layouts snap to the nearest boundary. Content in the middle must fit this section.
		if (
			'layout' in item ||
			(!beyond && (Math.abs(y - boundary) <= edge || hit.closest('[data-seam]')))
		)
			return boundaryDrop();
		// Past the first or last section: into it when it takes this content, else beside it.
		if (beyond) y = before ? box.top + edge + 1 : box.bottom - edge - 1;
		const target = placement(ed, 'local', section);
		if (!target.collection) return beyond ? boundaryDrop() : undefined;
		// Inside a collection Gallery can only mean Grain. At a boundary it can also
		// create a layout, so leave the choice to the reopened picker.
		let member: Element | undefined;
		if ('app' in item || ('category' in item && item.category === 'gallery')) {
			const { app, initial } = 'app' in item ? item : { app: 'grain', initial: undefined };
			if (
				!integrationEntries(integrationTarget(ed, target), initial).some(
					(entry) => entry.id === app
				)
			)
				return beyond ? boundaryDrop() : undefined;
		} else {
			const candidates =
				'element' in item
					? [item.element]
					: 'family' in item
						? familyMembers(item.family)
						: elements.filter((entry) => entry.group === 'Music');
			member = candidates.find((entry) => acceptsContent(target, entry));
			if (!member) return beyond ? boundaryDrop() : undefined;
		}
		const drop = marker.mark(el, section, x, y, { type: member?.type ?? liveFeed }, true);
		if (drop) return { ...target, drop };
	}
	function update() {
		clear();
		if (!ghost) return;
		const { clientX: x, clientY: y } = pointer;
		const target = find(x, y);
		ghost.move(x, y, !!target);
		return target;
	}
	function scroll() {
		frame = 0;
		const by = edgeScroll(pointer.clientY);
		if (!by) return;
		const before = scrollY;
		window.scrollBy(0, by);
		if (scrollY !== before) {
			update();
			frame = requestAnimationFrame(scroll);
		}
	}
	function move(e: PointerEvent) {
		if (e.pointerId !== event.pointerId) return;
		if (!ghost) {
			if (Math.hypot(e.clientX - event.clientX, e.clientY - event.clientY) < 6) return;
			ghost = dragGhost(tile as HTMLElement, event);
			document.getSelection()?.removeAllRanges();
			collapse();
		}
		e.preventDefault();
		pointer = e;
		update();
		if (!frame) frame = requestAnimationFrame(scroll);
	}
	function end(e?: Event) {
		if (e instanceof PointerEvent && e.pointerId !== event.pointerId) return;
		if (e instanceof KeyboardEvent) {
			if (!ghost || holdsHistory(e) || e.key !== 'Escape') return;
			e.preventDefault();
			e.stopPropagation();
			swallowRelease();
		}
		listeners.abort();
		cancelAnimationFrame(frame);
		if (!ghost) return;
		let target: Placement | undefined;
		if (e instanceof PointerEvent && e.type === 'pointerup') {
			pointer = e;
			target = update();
			swallowClick();
			if (!stillValid(ed, start!)) ed.say(changed);
		}
		clear();
		ghost.remove();
		ghost = undefined;
		finish(target);
	}
	const listeners = new AbortController();
	const options = { capture: true, signal: listeners.signal };
	window.addEventListener('pointermove', move, options);
	window.addEventListener('pointerup', end, options);
	window.addEventListener('pointercancel', end, options);
	window.addEventListener('blur', end, { signal: listeners.signal });
	window.addEventListener('keydown', end, options);
	window.addEventListener('scroll', update, options);
	return () => end();
}
