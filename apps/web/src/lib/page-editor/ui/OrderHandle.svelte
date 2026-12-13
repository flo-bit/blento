<script lang="ts">
	import { tick, onDestroy } from 'svelte';
	import { Icon } from '@atmo-dev/kit';
	import { GripVertical } from '@sketchyicons/svelte';

	// Mark movable direct siblings with data-order-row. Only commit on drop:
	// dragging across ten rows is one history entry, Escape is none.
	let {
		label,
		index,
		count,
		onmove
	}: {
		label: string;
		index: number;
		count: number;
		onmove: (from: number, to: number) => void;
	} = $props();
	const description = $props.id();
	let cancel: (() => void) | undefined;
	onDestroy(() => cancel?.());
	function rows(list: HTMLElement) {
		return [...list.querySelectorAll<HTMLElement>(':scope > [data-order-row]')];
	}
	async function move(list: HTMLElement, from: number, to: number) {
		if (to < 0 || to >= count || to === from) return;
		onmove(from, to);
		await tick();
		const handle = rows(list)[to]?.querySelector<HTMLElement>('[data-order-handle]');
		handle?.focus({ preventScroll: true });
		handle?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
	}
	function keyboard(e: KeyboardEvent) {
		const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
		const list = (e.currentTarget as HTMLElement).closest('[data-order-row]')?.parentElement;
		if (!by || !list) return;
		e.preventDefault();
		e.stopPropagation();
		if (!cancel) void move(list, index, index + by);
	}
	function drag(e: PointerEvent) {
		if (cancel || !e.isPrimary || e.button !== 0) return;
		const button = e.currentTarget as HTMLElement;
		const row = button.closest<HTMLElement>('[data-order-row]');
		const list = row?.parentElement;
		if (!row || !list) return;
		const items = rows(list);
		const from = index;
		if (items.length < 2 || items[from] !== row) return;
		e.preventDefault();
		button.focus({ preventScroll: true });
		button.setPointerCapture(e.pointerId);
		const start = list.getBoundingClientRect().top;
		const boxes = items.map((item) => item.getBoundingClientRect());
		const gap = boxes[1].top - boxes[0].bottom;
		const step = boxes[from].height + gap;
		let scroller = list.parentElement;
		while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY))
			scroller = scroller.parentElement;
		let pointer = e;
		let frame = 0;
		let to = from;
		row.dataset.dragging = '';
		const update = () => {
			const dy = start - list.getBoundingClientRect().top;
			const y = pointer.clientY + dy;
			row.style.translate = `${pointer.clientX - e.clientX}px ${y - e.clientY}px`;
			to = boxes.filter((box, i) => i !== from && y > box.top + box.height / 2).length;
			items.forEach((item, i) => {
				if (i === from) return;
				const offset = i < from && i >= to ? step : i > from && i <= to ? -step : 0;
				item.style.translate = `0 ${offset}px`;
			});
		};
		const scroll = () => {
			frame = 0;
			if (!scroller) return;
			const box = scroller.getBoundingClientRect();
			const direction =
				pointer.clientY < box.top + 32 ? -1 : pointer.clientY > box.bottom - 32 ? 1 : 0;
			if (!direction) return;
			const top = scroller.scrollTop;
			scroller.scrollTop += direction * 8;
			if (scroller.scrollTop !== top) {
				update();
				frame = requestAnimationFrame(scroll);
			}
		};
		const controller = new AbortController();
		const options = { signal: controller.signal };
		cancel = () => {
			controller.abort();
			cancelAnimationFrame(frame);
			if (button.hasPointerCapture(e.pointerId)) button.releasePointerCapture(e.pointerId);
			delete row.dataset.dragging;
			for (const item of items) {
				item.style.transition = 'none';
				item.style.removeProperty('translate');
			}
			void list.offsetHeight;
			for (const item of items) item.style.removeProperty('transition');
			cancel = undefined;
		};
		button.addEventListener(
			'pointermove',
			(event) => {
				if (event.pointerId !== e.pointerId) return;
				pointer = event;
				update();
				if (!frame) frame = requestAnimationFrame(scroll);
			},
			options
		);
		button.addEventListener(
			'pointerup',
			(event) => {
				if (event.pointerId !== e.pointerId) return;
				cancel?.();
				if (from === index && count === items.length) void move(list, from, to);
			},
			options
		);
		button.addEventListener('lostpointercapture', cancel, options);
		window.addEventListener('blur', cancel, options);
		window.addEventListener(
			'keydown',
			(event) => {
				if (event.key !== 'Escape') return;
				event.preventDefault();
				event.stopPropagation();
				cancel?.();
			},
			{ ...options, capture: true }
		);
	}
</script>

<button
	type="button"
	data-order-handle
	class="text-base-500 hover:text-base-900 dark:hover:text-base-200 grid size-8 shrink-0 cursor-grab touch-none place-items-center rounded-lg active:cursor-grabbing"
	aria-label={`Move ${label}`}
	aria-describedby={description}
	aria-keyshortcuts="ArrowUp ArrowDown"
	title="Drag or use ↑ and ↓"
	onpointerdown={drag}
	onkeydown={keyboard}
>
	<Icon img={GripVertical} size={16} />
	<span class="sr-only" id={description}>
		Position {index + 1} of {count}. Drag or use the up and down arrow keys.
	</span>
</button>

<style>
	:global([data-order-row][data-dragging]) {
		position: relative;
		z-index: 1;
		background: var(--color-base-100, white);
		border-radius: 0.75rem;
		box-shadow: 0 4px 14px #0002;
	}
	:global(.dark [data-order-row][data-dragging]) {
		background: var(--color-base-800, #27272a);
	}
	@media (prefers-reduced-motion: no-preference) {
		:global([data-order-row]:not([data-dragging])) {
			transition: translate 150ms ease-out;
		}
	}
</style>
