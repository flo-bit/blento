<script lang="ts">
	import { onDestroy, tick } from 'svelte';
	import { Icon } from '@atmo-dev/kit';
	import { GripVertical } from '@sketchyicons/svelte';

	/**
	 * Drag a project to a new place in the shared order: works across rows and columns, shows
	 * where it lands, commits on drop and cancels with Escape. Arrow keys move one place. Only
	 * the grip takes the gesture, so scrolling and selecting text elsewhere stay normal.
	 */
	let {
		name,
		index,
		count,
		onmove
	}: {
		name: string;
		index: number;
		count: number;
		onmove: (to: number) => void;
	} = $props();
	const hint = $props.id();
	let button: HTMLButtonElement;
	let cancel: (() => void) | undefined;
	onDestroy(() => cancel?.());

	const cards = (list: Element) => [
		...list.querySelectorAll<HTMLElement>(':scope > [data-project]')
	];

	async function move(to: number) {
		if (to < 0 || to >= count || to === index) return;
		const id = button.closest<HTMLElement>('[data-project]')?.dataset.project;
		const list = button.closest('[data-projects]');
		onmove(to);
		await tick();
		const grip = list?.querySelector<HTMLElement>(`[data-project="${id}"] [data-project-grip]`);
		grip?.focus({ preventScroll: true });
		grip?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
	}

	function keyboard(e: KeyboardEvent) {
		const by = {
			ArrowUp: -1,
			ArrowLeft: -1,
			ArrowDown: 1,
			ArrowRight: 1,
			Home: -count,
			End: count
		}[e.key];
		if (!by || cancel) return;
		e.preventDefault();
		e.stopPropagation();
		void move(Math.max(0, Math.min(count - 1, index + by)));
	}

	function drag(e: PointerEvent) {
		if (cancel || !e.isPrimary || e.button !== 0) return;
		const card = button.closest<HTMLElement>('[data-project]');
		const list = card?.parentElement;
		if (!card || !list) return;
		const items = cards(list);
		const order = items.map((item) => item.dataset.project);
		const stale = () => {
			const now = cards(list);
			return (
				now.length !== order.length || now.some((item, i) => item.dataset.project !== order[i])
			);
		};
		const from = items.indexOf(card);
		if (items.length < 2 || from < 0) return;
		e.preventDefault();
		button.setPointerCapture(e.pointerId);
		const scroll0 = scrollY;
		let to = from;
		let moved = false;
		let shift = { x: 0, y: 0 };
		card.dataset.dragging = '';
		const controller = new AbortController();
		const options = { signal: controller.signal };
		/**
		 * Measured now, not at pointerdown: selecting the project can change the layout (an empty
		 * description appears) and the page may scroll. The dragged card counts where it would be
		 * without its drag offset.
		 */
		const measure = () =>
			items.map((item) => {
				const r = item.getBoundingClientRect();
				return item === card ? new DOMRect(r.x - shift.x, r.y - shift.y, r.width, r.height) : r;
			});
		const place = (x: number, y: number) => {
			const boxes = measure();
			let best = from;
			let distance = Infinity;
			boxes.forEach((box, i) => {
				const cx = Math.max(box.left, Math.min(x, box.right));
				const cy = Math.max(box.top, Math.min(y, box.bottom));
				const d = Math.hypot(x - cx, y - cy);
				if (d < distance) [distance, best] = [d, i];
			});
			const box = boxes[best];
			const wide = box.width > list.clientWidth * 0.66;
			const after = wide ? y > box.top + box.height / 2 : x > box.left + box.width / 2;
			let target = best + (after ? 1 : 0);
			if (target > from) target--;
			to = Math.max(0, Math.min(items.length - 1, target));
			for (const item of items) {
				delete item.dataset.drop;
				if (wide) item.dataset.dropAxis = 'y';
				else delete item.dataset.dropAxis;
			}
			if (to !== from) items[best].dataset.drop = after ? 'after' : 'before';
		};
		cancel = () => {
			controller.abort();
			if (button.hasPointerCapture(e.pointerId)) button.releasePointerCapture(e.pointerId);
			delete card.dataset.dragging;
			card.style.removeProperty('translate');
			for (const item of items) {
				delete item.dataset.drop;
				delete item.dataset.dropAxis;
			}
			cancel = undefined;
		};
		button.addEventListener(
			'pointermove',
			(event) => {
				if (event.pointerId !== e.pointerId) return;
				if (stale()) return cancel?.();
				const dx = event.clientX - e.clientX;
				const dy = event.clientY - e.clientY;
				if (!moved && Math.hypot(dx, dy) < 4) return;
				moved = true;
				shift = { x: dx, y: dy + scrollY - scroll0 };
				card.style.translate = `${shift.x}px ${shift.y}px`;
				place(event.clientX, event.clientY);
				// Keep going past the edge of the screen.
				const edge = 48;
				if (event.clientY < edge) scrollBy(0, -12);
				else if (event.clientY > innerHeight - edge) scrollBy(0, 12);
			},
			options
		);
		button.addEventListener(
			'pointerup',
			(event) => {
				if (event.pointerId !== e.pointerId) return;
				if (stale()) return cancel?.();
				// Where it is dropped, against the cards as they are now.
				if (moved) place(event.clientX, event.clientY);
				const target = to;
				cancel?.();
				if (moved && target !== from) void move(target);
			},
			options
		);
		button.addEventListener('pointercancel', () => cancel?.(), options);
		button.addEventListener('lostpointercapture', () => cancel?.(), options);
		window.addEventListener('blur', () => cancel?.(), options);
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
	bind:this={button}
	type="button"
	data-project-grip
	class="grip"
	aria-label="Move {name}"
	aria-describedby={hint}
	aria-keyshortcuts="ArrowUp ArrowDown ArrowLeft ArrowRight Home End"
	title="Drag to reorder"
	onpointerdown={drag}
	onkeydown={keyboard}
	onclick={(e) => e.stopPropagation()}
>
	<Icon img={GripVertical} size={16} />
	<span class="sr-only" id={hint}>
		Position {index + 1} of {count}. Drag, or use the arrow keys.
	</span>
</button>

<style>
	.grip {
		display: grid;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 999px;
		cursor: grab;
		touch-action: none;
		color: inherit;
		background: var(--theme-card-bg, Canvas);
		box-shadow: 0 1px 3px rgb(0 0 0 / 0.18);
	}
	.grip:active {
		cursor: grabbing;
	}
	.grip:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: 1px;
	}
	:global([data-project][data-dragging]) {
		z-index: 3;
		opacity: 0.9;
		box-shadow: 0 10px 30px rgb(0 0 0 / 0.2);
		pointer-events: none;
	}
	/* Where it lands: a line beside (or above / below) the card it goes next to. */
	:global([data-project][data-drop])::after {
		content: '';
		position: absolute;
		top: 0.5rem;
		bottom: 0.5rem;
		width: 3px;
		border-radius: 2px;
		background: currentColor;
		pointer-events: none;
	}
	:global([data-project][data-drop='before'])::after {
		left: 0;
	}
	:global([data-project][data-drop='after'])::after {
		right: 0;
	}
	:global([data-project][data-drop][data-drop-axis='y'])::after {
		top: auto;
		bottom: auto;
		left: 0.5rem;
		right: 0.5rem;
		width: auto;
		height: 3px;
	}
	:global([data-project][data-drop='before'][data-drop-axis='y'])::after {
		top: 0;
	}
	:global([data-project][data-drop='after'][data-drop-axis='y'])::after {
		bottom: 0;
	}
</style>
