<script lang="ts">
	import { Icon, IconButton } from '@atmo-dev/kit';
	import { Plus, Trash2 } from '@sketchyicons/svelte';
	import type { Leaf } from '#lib/page/types.ts';
	import { clamp, maxSheets, type Scene, type paper } from './scene.ts';
	import Sheet from './Sheet.svelte';

	let {
		scene,
		items,
		stock,
		sheet,
		navigate,
		reorder,
		add,
		remove,
		removeLabel
	}: {
		scene: Scene;
		items: (Leaf | null | undefined)[];
		stock: ReturnType<typeof paper>;
		sheet: string;
		navigate: (id: string) => void;
		reorder: (from: number, to: number) => void;
		add: () => void;
		remove: () => void;
		removeLabel?: string;
	} = $props();
	let strip: HTMLDivElement;
	let drag = $state<{
		pointer: number;
		from: number;
		to: number;
		x: number;
		start: number;
		offset: number;
		stride: number;
		scale: number;
		moved: boolean;
	}>();
	let suppressClick = false;
	$effect(() => {
		const index = scene.sheets.indexOf(sheet);
		const thumb = strip.children[index] as HTMLElement;
		if (!thumb) return;
		// Scroll the filmstrip, not the editor viewport.
		const left = thumb.offsetLeft - strip.scrollLeft;
		if (left < 0) strip.scrollLeft += left - 5;
		else if (left + thumb.offsetWidth > strip.clientWidth)
			strip.scrollLeft += left + thumb.offsetWidth - strip.clientWidth + 5;
	});
	function down(e: PointerEvent, from: number) {
		if (e.button || !e.isPrimary || drag) return;
		suppressClick = false;
		const button = e.currentTarget as HTMLButtonElement;
		button.setPointerCapture(e.pointerId);
		const scale = button.getBoundingClientRect().width / button.offsetWidth;
		drag = {
			pointer: e.pointerId,
			from,
			to: from,
			x: e.clientX,
			scale,
			start: e.clientX / scale + strip.scrollLeft,
			offset: 0,
			stride: button.offsetWidth + parseFloat(getComputedStyle(strip).columnGap),
			moved: false
		};
	}
	function position() {
		if (!drag) return;
		drag.offset = drag.x / drag.scale + strip.scrollLeft - drag.start;
		drag.to = clamp(drag.from + drag.offset / drag.stride, 0, scene.sheets.length - 1);
	}
	function move(e: PointerEvent) {
		if (drag?.pointer !== e.pointerId) return;
		if (!drag.moved && Math.abs(e.clientX - drag.x) < 5) return;
		drag.x = e.clientX;
		drag.moved = true;
		position();
	}
	$effect(() => {
		if (!drag?.moved) return;
		let frame: number;
		function scroll() {
			if (!drag) return;
			const box = strip.getBoundingClientRect();
			const before = strip.scrollLeft;
			if (drag.x < box.left + 24) strip.scrollLeft -= 7;
			else if (drag.x > box.right - 24) strip.scrollLeft += 7;
			if (before !== strip.scrollLeft) position();
			frame = requestAnimationFrame(scroll);
		}
		frame = requestAnimationFrame(scroll);
		return () => cancelAnimationFrame(frame);
	});
	function finish(e: PointerEvent) {
		if (drag?.pointer !== e.pointerId) return;
		const { from, to, moved } = drag;
		drag = undefined;
		if (!moved || e.type !== 'pointerup') return;
		suppressClick = true;
		reorder(from, to);
	}
	function offset(i: number) {
		if (!drag?.moved) return 0;
		const { from, to, stride } = drag;
		if (i === from) return drag.offset;
		if (from < i && i <= to) return -stride;
		if (to <= i && i < from) return stride;
		return 0;
	}
</script>

<div class="pages">
	<div class="strip" bind:this={strip}>
		{#each scene.sheets as id, i (id)}
			{@const cover = i === 0 ? 'Cover' : i === scene.sheets.length - 1 ? 'Back cover' : ''}
			<button
				class="thumb"
				class:dragging={drag?.moved && drag.from === i}
				style:transform={`translateX(${offset(i)}px)`}
				aria-label={cover || `Page ${i + 1}`}
				aria-pressed={id === sheet}
				aria-keyshortcuts="Alt+ArrowLeft Alt+ArrowRight"
				title="Drag or use Alt + Left or Right to reorder"
				onpointerdown={(e) => down(e, i)}
				onpointermove={move}
				onpointerup={finish}
				onpointercancel={finish}
				onlostpointercapture={finish}
				onkeydown={(e) => {
					if (e.key === 'Escape' && drag) {
						drag = undefined;
						return;
					}
					if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
					e.preventDefault();
					e.stopPropagation();
					const to = clamp(i + (e.key === 'ArrowLeft' ? -1 : 1), 0, scene.sheets.length - 1);
					if (e.altKey) reorder(i, to);
					else {
						navigate(scene.sheets[to]);
						(strip.children[to] as HTMLElement).focus();
					}
				}}
				onclick={(e) => {
					if (!suppressClick || !e.detail) navigate(id);
					suppressClick = false;
				}}
			>
				<span style:aspect-ratio={stock.ratio} style:background={stock.background}>
					<Sheet thumbnail pieces={scene.pieces.filter((p) => p.sheet === id)} {items} />
				</span>
				{cover === 'Back cover' ? 'Back' : cover || i + 1}
			</button>
		{/each}
	</div>
	<IconButton label="Add zine pages" disabled={scene.sheets.length + 2 > maxSheets} onclick={add}>
		<Icon img={Plus} size={18} />
	</IconButton>
	{#if removeLabel}<IconButton label={removeLabel} onclick={remove}>
			<Icon img={Trash2} size={17} />
		</IconButton>{/if}
</div>

<style>
	.pages {
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 17;
		pointer-events: none;
	}
	.pages > :global(*) {
		pointer-events: auto;
	}
	.pages > :global(button) {
		flex-shrink: 0;
	}
	.strip {
		position: relative;
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 5px;
		overflow-x: auto;
		scrollbar-width: thin;
	}
	.thumb {
		width: clamp(36px, calc((100cqw - 120px) / 4), 48px);
		flex-shrink: 0;
		font:
			500 11px/1.5 system-ui,
			sans-serif;
		cursor: grab;
		user-select: none;
	}
	.thumb > span {
		display: block;
		position: relative;
		overflow: hidden;
		border-radius: 3px;
		margin-bottom: 4px;
		box-shadow: 0 0 0 1px #8885;
		touch-action: pan-y;
	}
	.thumb > span :global(*) {
		pointer-events: none;
	}
	.thumb[aria-pressed='true'] > span {
		outline: 2px solid #6366f1;
		outline-offset: 2px;
	}
	.dragging {
		z-index: 1;
		cursor: grabbing;
		filter: drop-shadow(0 3px 4px #0004);
	}
	@media (prefers-reduced-motion: no-preference) {
		.strip:has(.dragging) .thumb:not(.dragging) {
			transition: transform 170ms ease-out;
		}
	}
</style>
