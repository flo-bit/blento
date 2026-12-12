<script lang="ts">
	import { tick } from 'svelte';
	import { Icon } from '@atmo-dev/kit';
	import { ChevronLeft, ChevronRight, Maximize, X } from '@sketchyicons/svelte';
	import type { ViewProps } from '../types.ts';
	import { paper, readScene } from './scene.ts';
	import Sheet from './Sheet.svelte';
	let { items, kind, options }: ViewProps = $props();
	const scene = $derived(readScene(options));
	const stock = $derived(paper(options, kind === 'zine'));
	const total = $derived(scene.sheets.length);
	let index = $state(0);
	let fullscreen = $state(false);
	const current = $derived(Math.min(index, total - 1));
	let dialog = $state<HTMLDialogElement>()!;
	let start: { x: number; y: number } | undefined;
	function go(next: number) {
		if (next < 0 || next >= total || next === current) return;
		index = next;
	}
	async function expand() {
		fullscreen = true;
		await tick();
		dialog?.showModal();
	}
	function keys(e: KeyboardEvent) {
		if (e.altKey || e.ctrlKey || e.metaKey) return;
		if (e.key === 'Escape' && dialog.open) {
			e.preventDefault();
			e.stopPropagation();
			dialog.close();
			return;
		}
		const next = (
			{ ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: total - 1 } as Record<
				string,
				number
			>
		)[e.key];
		if (typeof next === 'number') {
			e.preventDefault();
			go(next);
		}
	}
	function swipe(e: TouchEvent) {
		if (!start) return;
		const x = e.changedTouches[0].clientX - start.x,
			y = e.changedTouches[0].clientY - start.y;
		start = undefined;
		if (Math.abs(x) > 35 && Math.abs(x) > Math.abs(y) * 1.5) go(current + (x < 0 ? 1 : -1));
	}
</script>

{#snippet reader(expanded: boolean)}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (the reader owns page navigation while focused) -->
	<section
		aria-label="Zine"
		tabindex="0"
		class="reader"
		style:--ratio={stock.ratio}
		onkeydown={keys}
	>
		<!-- svelte-ignore a11y_no_static_element_interactions (swipe complements the page buttons) -->
		<div
			class="book"
			data-sticker-anchor={expanded ? undefined : ''}
			ontouchstart={(e) => {
				start =
					e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : undefined;
			}}
			ontouchend={swipe}
			ontouchcancel={() => (start = undefined)}
		>
			{#each scene.sheets as id, i (id)}
				<div
					class="leaf"
					class:turned={i < current}
					inert={i !== current}
					style:z-index={total - i}
					style:background={stock.background}
				>
					<Sheet pieces={scene.pieces.filter((p) => p.sheet === id)} {items} />
				</div>
			{/each}
		</div>
		<nav aria-label="Zine pages">
			<button
				aria-label="Previous page"
				aria-disabled={current === 0}
				onclick={() => go(current - 1)}
			>
				<Icon img={ChevronLeft} size={20} />
			</button>
			<span aria-live="polite">{current + 1} / {total}</span>
			<button
				aria-label="Next page"
				aria-disabled={current === total - 1}
				onclick={() => go(current + 1)}
			>
				<Icon img={ChevronRight} size={20} />
			</button>
			<button
				class="expand"
				aria-label={expanded ? 'Close zine' : 'Fullscreen zine'}
				onclick={() => (expanded ? dialog.close() : expand())}
			>
				<Icon img={expanded ? X : Maximize} size={18} />
			</button>
		</nav>
	</section>
{/snippet}
{#if scene.pieces.length}
	{#if kind === 'zine'}
		{@render reader(false)}
		<dialog bind:this={dialog} aria-label="Fullscreen zine" onclose={() => (fullscreen = false)}>
			{#if fullscreen}{@render reader(true)}{/if}
		</dialog>
	{:else}
		<div
			class="collage"
			data-sticker-anchor
			style:aspect-ratio={stock.ratio}
			style:background={stock.background}
		>
			<Sheet pieces={scene.pieces.filter((p) => p.sheet === scene.sheets[0])} {items} />
		</div>
	{/if}
{/if}

<style>
	.collage,
	.book,
	.leaf {
		position: relative;
		overflow: hidden;
		isolation: isolate;
	}
	.reader {
		width: min(100%, calc(76svh * var(--ratio)));
		margin: auto;
	}
	.book {
		aspect-ratio: var(--ratio);
		touch-action: pan-y pinch-zoom;
		perspective: 1600px;
		box-shadow:
			0 6px 20px #0001,
			0 1px 3px #0002;
	}
	.leaf {
		position: absolute;
		inset: 0;
		transform-origin: left;
		transition:
			transform 0.42s ease,
			filter 0.42s,
			visibility 0s 0.42s;
		visibility: hidden;
	}
	.leaf:not([inert]) {
		visibility: visible;
		transition-delay: 0s;
	}
	.leaf.turned {
		transform: rotateY(-100deg);
		filter: brightness(0.7);
	}
	nav {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.3rem;
		margin-top: 0.5rem;
		font:
			500 0.875rem/1.2 system-ui,
			sans-serif;
		font-variant-numeric: tabular-nums;
	}
	button {
		width: 42px;
		height: 42px;
		display: grid;
		place-items: center;
		border-radius: 50%;
		cursor: pointer;
	}
	button:hover {
		background: color-mix(in srgb, currentColor 10%, transparent);
	}
	button[aria-disabled='true'] {
		opacity: 0.3;
		cursor: default;
	}
	.expand {
		position: absolute;
		right: 0;
	}
	dialog {
		margin: 0;
		padding: 12px;
		width: 100dvw;
		max-width: none;
		height: 100dvh;
		max-height: none;
		background: #18181b;
		color: white;
		overscroll-behavior: contain;
	}
	dialog[open] {
		display: grid;
		place-content: center;
		grid-template-columns: 100%;
	}
	dialog .reader {
		width: min(100%, calc((100dvh - 86px) * var(--ratio)));
	}
	@media (prefers-reduced-motion: reduce) {
		.leaf {
			transition: none;
		}
	}
</style>
