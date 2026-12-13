import { tick } from 'svelte';
import { swallowClick } from '../compose-drag.ts';

// The public row owns icon sizing and wrapping. Reorder its buttons directly,
// without adding grips that change where the next line starts.
export function iconOrder(root: HTMLElement, move: (from: number, to: number) => void) {
	const items = () => [...root.querySelectorAll<HTMLButtonElement>('[data-icon-index]')];
	const button = (e: Event) =>
		e.target instanceof Element && e.target.closest<HTMLButtonElement>('[data-icon-index]');
	let cancel: (() => void) | undefined;
	function key(e: KeyboardEvent) {
		const el = button(e);
		const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key];
		if (!el || !by || e.metaKey || e.ctrlKey || e.altKey || cancel) return;
		e.preventDefault();
		e.stopPropagation();
		const from = items().indexOf(el);
		if (!items()[from + by]) return;
		move(from, from + by);
		void tick().then(() => items()[from + by]?.focus({ preventScroll: true }));
	}
	function start(e: PointerEvent) {
		const el = button(e);
		if (!el || cancel || !e.isPrimary || e.button !== 0) return;
		const list = items();
		if (list.length < 2) return;
		const from = list.indexOf(el);
		const boxes = list.map((item) => item.getBoundingClientRect());
		const scale = boxes[from].width / el.offsetWidth || 1;
		let active = false;
		let to = from;
		const controller = new AbortController();
		const opts = { signal: controller.signal };
		cancel = () => {
			controller.abort();
			if (el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
			for (const item of list) {
				item.style.removeProperty('translate');
				delete item.dataset.lifted;
			}
			cancel = undefined;
		};
		el.setPointerCapture(e.pointerId);
		el.addEventListener(
			'pointermove',
			(ev) => {
				if (ev.pointerId !== e.pointerId) return;
				const dx = ev.clientX - e.clientX,
					dy = ev.clientY - e.clientY;
				if (!active && Math.hypot(dx, dy) < 6) return;
				active = true;
				el.dataset.lifted = '';
				el.style.translate = `${dx / scale}px ${dy / scale}px`;
				const target = boxes.findIndex(
					(b) =>
						ev.clientX >= b.left - 4 &&
						ev.clientX <= b.right + 4 &&
						ev.clientY >= b.top - 4 &&
						ev.clientY <= b.bottom + 4
				);
				to = target < 0 ? from : target;
				list.forEach((item, i) => {
					if (i === from) return;
					const slot = i < from && i >= to ? i + 1 : i > from && i <= to ? i - 1 : i;
					item.style.translate = `${(boxes[slot].left - boxes[i].left) / scale}px ${(boxes[slot].top - boxes[i].top) / scale}px`;
				});
			},
			opts
		);
		el.addEventListener(
			'pointerup',
			(ev) => {
				if (ev.pointerId !== e.pointerId) return;
				cancel?.();
				if (!active) return;
				swallowClick();
				if (to !== from && list.length === items().length) move(from, to);
			},
			opts
		);
		el.addEventListener('lostpointercapture', cancel, opts);
		window.addEventListener('blur', cancel, opts);
		window.addEventListener(
			'keydown',
			(ev) => {
				if (ev.key !== 'Escape') return;
				ev.preventDefault();
				ev.stopPropagation();
				cancel?.();
			},
			{ ...opts, capture: true }
		);
	}
	root.addEventListener('pointerdown', start);
	root.addEventListener('keydown', key);
	return {
		destroy() {
			cancel?.();
			root.removeEventListener('pointerdown', start);
			root.removeEventListener('keydown', key);
		}
	};
}
