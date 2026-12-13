<script lang="ts">
	import { tick } from 'svelte';
	import { Icon } from '@atmo-dev/kit';
	import { ChevronLeft, ChevronRight, Maximize, X } from '@sketchyicons/svelte';
	import type { ViewProps } from '../types.ts';
	import { paper, readScene, spread } from './scene.ts';
	import Sheet from './Sheet.svelte';
	let { items, kind, options }: ViewProps = $props();
	const scene = $derived(readScene(options, kind === 'zine'));
	const stock = $derived(paper(options, kind === 'zine'));
	const total = $derived(scene.sheets.length);
	let index = $state(0);
	let fullscreen = $state(false);
	const current = $derived(Math.min(index, total - 1));
	let width = $state(0),
		fullWidth = $state(0);
	const facing = $derived(total > 2 && (fullscreen ? fullWidth : width) >= 540);
	const pages = $derived(facing ? spread(scene.sheets, current) : [scene.sheets[current]]);
	const first = $derived(scene.sheets.indexOf(pages[0]));
	const nextPage = $derived(first + pages.length);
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
			{ ArrowLeft: first - 1, ArrowRight: nextPage, Home: 0, End: total - 1 } as Record<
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
		if (Math.abs(x) > 35 && Math.abs(x) > Math.abs(y) * 1.5) go(x < 0 ? nextPage : first - 1);
	}
</script>

{#snippet reader(expanded: boolean)}
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (the reader owns page navigation while focused) -->
	<section
		aria-label="Zine"
		tabindex="0"
		class="reader"
		bind:clientWidth={
			null,
			(value) => {
				if (expanded) fullWidth = value ?? 0;
				else width = value ?? 0;
			}
		}
		class:facing
		class:pair={pages.length === 2}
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
			<!-- Keep every page in stored HTML, including links on the inside pages. -->
			{#each scene.sheets as id (id)}
				<div
					class="leaf"
					class:right={pages[1] === id}
					hidden={!pages.includes(id)}
					style:background={stock.background}
				>
					<Sheet pieces={scene.pieces.filter((p) => p.sheet === id)} {items} />
				</div>
			{/each}
		</div>
		<nav aria-label="Zine pages">
			<button aria-label="Previous page" aria-disabled={first === 0} onclick={() => go(first - 1)}>
				<Icon img={ChevronLeft} size={20} />
			</button>
			<span aria-live="polite">
				{first + 1}{pages.length === 2 ? `–${nextPage}` : ''} / {total}
			</span>
			<button
				aria-label="Next page"
				aria-disabled={nextPage === total}
				onclick={() => go(nextPage)}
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
{#if scene.pieces.length || kind === 'zine'}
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
		--page: calc(76svh * var(--ratio));
		width: min(100%, calc(2 * var(--page)));
		margin: auto;
	}
	.book {
		display: flex;
		margin-inline: auto;
		max-width: var(--page);
		touch-action: pan-y pinch-zoom;
		perspective: 1600px;
		box-shadow:
			0 6px 20px #0001,
			0 1px 3px #0002;
	}
	.facing:not(.pair) .book {
		width: 50%;
	}
	.pair .book {
		max-width: none;
	}
	.leaf {
		width: 100%;
		aspect-ratio: var(--ratio);
		animation: turn 240ms ease-out;
		transform-origin: left;
	}
	.pair .leaf:not(.right) {
		transform-origin: right;
	}
	.pair .right {
		box-shadow: inset 1px 0 #8886;
	}
	@keyframes turn {
		from {
			opacity: 0.65;
			transform: rotateY(12deg);
		}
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
		--page: calc((100dvh - 86px) * var(--ratio));
	}
	@media (prefers-reduced-motion: reduce) {
		.leaf {
			animation: none;
		}
	}
</style>
