<script lang="ts">
	import DrawCard from '#lib/cards/visual/DrawCard/DrawCard.svelte';
	import type { Item } from '#lib/types.ts';

	// The real drawing card, with a thin layer on top that adds strokes to its data.
	let { item = $bindable() }: { item: Item } = $props();

	const SIZE = 200;
	type Point = [number, number, number];
	type Stroke = { points: Point[]; size: number };

	let strokes = $state<Stroke[]>([]);
	let current: Stroke | undefined;
	let pad: HTMLDivElement | undefined = $state();

	function point(event: PointerEvent): Point {
		const rect = pad!.getBoundingClientRect();
		const scale = Math.min(rect.width, rect.height) / SIZE;
		return [
			(event.clientX - rect.left - (rect.width - SIZE * scale) / 2) / scale,
			(event.clientY - rect.top - (rect.height - SIZE * scale) / 2) / scale,
			event.pressure || 0.5
		];
	}

	function sync() {
		item.cardData = { ...item.cardData, strokesJson: JSON.stringify(strokes) };
	}

	function down(event: PointerEvent) {
		// Drawing, not dragging the card.
		event.stopPropagation();
		pad?.setPointerCapture(event.pointerId);
		current = { points: [point(event)], size: 6 };
		strokes.push(current);
		sync();
	}

	function move(event: PointerEvent) {
		if (!current) return;
		strokes[strokes.length - 1].points.push(point(event));
		sync();
	}

	const up = () => (current = undefined);
</script>

<DrawCard {item} />
<div
	bind:this={pad}
	role="img"
	aria-label="Drawing pad"
	class="absolute inset-0 cursor-crosshair touch-none"
	onpointerdown={down}
	onpointermove={move}
	onpointerup={up}
	onpointercancel={up}
></div>
{#if strokes.length}
	<button
		type="button"
		class="bg-base-50/80 dark:bg-base-800/80 text-base-900 dark:text-base-50 focus-visible:outline-accent-700 dark:focus-visible:outline-accent-300 absolute top-2 right-2 cursor-pointer rounded-full px-2.5 py-1 text-xs font-medium focus-visible:outline-2"
		onclick={() => {
			strokes = [];
			sync();
		}}
	>
		Clear
	</button>
{:else}
	<div
		class="text-base-600 dark:text-base-400 pointer-events-none absolute inset-0 flex items-center justify-center text-sm"
	>
		Draw something
	</div>
{/if}
