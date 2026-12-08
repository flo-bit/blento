<script lang="ts" generics="T extends { id: string }">
	/**
	 * A vertical or horizontal list whose entries are reordered by dragging their handle, or by
	 * the arrow keys while the handle has focus. Only the order is reported (`onmove`); the caller
	 * writes it into its node.
	 */
	import type { Snippet } from 'svelte';

	let {
		items,
		onmove,
		row,
		label,
		horizontal = false,
		class: className
	}: {
		items: T[];
		/** Move the entry `id` to `index` in the list. */
		onmove: (id: string, index: number) => void;
		/** One entry; spread `handle` on the element that starts a drag (a button). */
		row: Snippet<[T, { handle: Record<string, unknown>; dragging: boolean; index: number }]>;
		/** What the entries are, for the handles' labels: "Move <label>". */
		label: (item: T) => string;
		horizontal?: boolean;
		class?: string;
	} = $props();

	const help = $props.id();
	let container: HTMLElement | undefined = $state();
	let dragging: string | null = $state(null);
	let offset = $state(0);
	let target = $state(-1);
	let announcement = $state('');
	let start = 0;
	let rects: DOMRect[] = [];

	const axis = (event: PointerEvent) => (horizontal ? event.clientX : event.clientY);
	const entries = () =>
		container
			? Array.from(container.querySelectorAll<HTMLElement>(':scope > [data-sortable]'))
			: [];

	function down(event: PointerEvent, id: string, index: number) {
		if (event.button !== 0) return;
		event.preventDefault();
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		rects = entries().map((element) => element.getBoundingClientRect());
		dragging = id;
		start = axis(event);
		offset = 0;
		target = index;
	}

	function moveTo(event: PointerEvent, index: number) {
		if (!dragging) return;
		offset = axis(event) - start;
		const rect = rects[index];
		const centre = horizontal
			? rect.left + rect.width / 2 + offset
			: rect.top + rect.height / 2 + offset;
		let next = 0;
		for (const [other, box] of rects.entries()) {
			if (other === index) continue;
			const middle = horizontal ? box.left + box.width / 2 : box.top + box.height / 2;
			if (centre > middle) next = other < index ? other + 1 : other;
		}
		target = next;
	}

	function up() {
		const id = dragging;
		const index = target;
		dragging = null;
		offset = 0;
		target = -1;
		if (id && index >= 0 && items.findIndex((item) => item.id === id) !== index) onmove(id, index);
	}

	function key(event: KeyboardEvent, item: T, index: number) {
		const back = horizontal ? 'ArrowLeft' : 'ArrowUp';
		const forward = horizontal ? 'ArrowRight' : 'ArrowDown';
		let to = -1;
		if (event.key === back) to = index - 1;
		else if (event.key === forward) to = index + 1;
		else if (event.key === 'Home') to = 0;
		else if (event.key === 'End') to = items.length - 1;
		else return;
		event.preventDefault();
		if (to < 0 || to >= items.length || to === index) return;
		onmove(item.id, to);
		announcement = `${label(item)}: ${to + 1} of ${items.length}`;
		// Keep the focus on the moved entry's handle.
		const handle = event.currentTarget as HTMLElement;
		requestAnimationFrame(() => handle.isConnected && handle.focus());
	}

	/** How far an entry shifts while another one is dragged past it. */
	function shift(index: number): string {
		if (!dragging) return '';
		const from = items.findIndex((item) => item.id === dragging);
		if (index === from) {
			return horizontal ? `translateX(${offset}px)` : `translateY(${offset}px)`;
		}
		const size = horizontal ? (rects[from]?.width ?? 0) + 8 : (rects[from]?.height ?? 0) + 8;
		if (from < index && target >= index)
			return horizontal ? `translateX(${-size}px)` : `translateY(${-size}px)`;
		if (from > index && target <= index)
			return horizontal ? `translateX(${size}px)` : `translateY(${size}px)`;
		return '';
	}
</script>

<div bind:this={container} class={className}>
	{#each items as item, index (item.id)}
		<div
			data-sortable={item.id}
			class={[
				'relative',
				dragging === item.id ? 'z-10' : dragging && 'transition-transform duration-150'
			]}
			style:transform={shift(index)}
		>
			{@render row(item, {
				dragging: dragging === item.id,
				index,
				handle: {
					type: 'button',
					'aria-label': `Move ${label(item)}`,
					'aria-describedby': help,
					title: 'Drag, or use the arrow keys',
					class: 'touch-none cursor-grab active:cursor-grabbing',
					onpointerdown: (event: PointerEvent) => down(event, item.id, index),
					onpointermove: (event: PointerEvent) => moveTo(event, index),
					onpointerup: up,
					onpointercancel: up,
					onkeydown: (event: KeyboardEvent) => key(event, item, index)
				}
			})}
		</div>
	{/each}
	<span id={help} class="sr-only">Use the arrow keys to move.</span>
	<span class="sr-only" aria-live="polite">{announcement}</span>
</div>
