import type { EditorState } from './editor.svelte.ts';
import type { Element } from './registry.ts';
import { familyMembers, liveFeed } from './registry.ts';
import type { layouts } from './add-layouts.ts';
import {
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
	| { family: string };

/** No Kit transaction until release and, for configurable content, confirmation. */
export function pickerDrag(
	ed: EditorState,
	event: PointerEvent,
	name: string,
	item: PickerItem,
	collapse: () => void,
	finish: (target?: Placement) => void
) {
	// Let a finger scroll the full-screen sheet. Tapping the local plus targets the same section.
	if (event.button !== 0 || !event.isPrimary || event.pointerType === 'touch') return;
	const start = ed.insertion;
	const column = document.querySelector<HTMLElement>('[data-editor-content]');
	if (!start || !column) return;
	const marker = dropMarker(ed);
	let seam: HTMLElement | undefined;
	let frame = 0;
	let pointer = event;
	let ghost: HTMLElement | undefined;
	const clear = () => {
		marker.clear();
		if (seam) delete seam.dataset.dropSide;
		seam = undefined;
	};
	function find(x: number, y: number): Placement | undefined {
		const hit = document.elementFromPoint(x, y);
		if (!hit || !column!.contains(hit) || !stillValid(ed, start!)) return;
		const el = hit.closest<HTMLElement>('[data-section]');
		if (!el) {
			if (ed.content.length || !hit.closest('[data-empty-page]')) return;
			seam = hit.closest<HTMLElement>('[data-empty-page]')!;
			seam.dataset.dropSide = 'before';
			return placement(ed, 'seam');
		}
		const section = ed.content.find((s) => s.id === el.dataset.section);
		if (!section) return;
		const box = el.getBoundingClientRect();
		const before = y < box.top + box.height / 2;
		const boundary = before ? box.top : box.bottom;
		// Layouts snap to the nearest boundary. Content in the middle must fit this section.
		if (
			'layout' in item ||
			Math.abs(y - boundary) <= Math.min(22, box.height / 4) ||
			hit.closest('[data-seam]')
		) {
			const side = before ? 'before' : 'after';
			seam = el;
			seam.dataset.dropSide = side;
			return placement(ed, before ? 'before' : 'seam', section);
		}
		const target = placement(ed, 'local', section);
		if (!target.collection) return;
		const member =
			'family' in item
				? familyMembers(item.family).find((entry) => acceptsContent(target, entry))
				: undefined;
		if (
			'element' in item
				? !acceptsContent(target, item.element)
				: 'family' in item
					? !member
					: !integrationEntries(integrationTarget(ed, target), item.initial).some(
							(entry) => entry.id === item.app
						)
		)
			return;
		const drop = marker.mark(
			el,
			section,
			x,
			y,
			{ type: 'element' in item ? item.element.type : (member?.type ?? liveFeed) },
			true
		);
		if (drop) return { ...target, drop };
	}
	function update() {
		clear();
		if (!ghost) return;
		const { clientX: x, clientY: y } = pointer;
		const target = find(x, y);
		ghost.style.left = `${Math.max(4, Math.min(innerWidth - ghost.offsetWidth - 4, x + 14))}px`;
		ghost.style.top = `${Math.max(4, Math.min(innerHeight - ghost.offsetHeight - 4, y + 12))}px`;
		ghost.style.opacity = target ? '1' : '0.55';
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
			ghost = document.createElement('span');
			ghost.dataset.pickerDrag = '';
			ghost.textContent = name;
			ghost.className =
				'pointer-events-none fixed z-[100] rounded-full border border-base-300 bg-base-50 px-3 py-1 text-sm text-base-950 shadow-md dark:border-base-700 dark:bg-base-900 dark:text-base-100';
			document.body.appendChild(ghost);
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
