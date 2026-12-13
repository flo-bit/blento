<script lang="ts">
	import { onMount } from 'svelte';
	import { Button } from '@atmo-dev/kit';
	import Showcase from './Showcase.svelte';
	const examples = [
		{
			name: 'Cosmic Cat Club',
			work: 'Pixel art',
			colors: ['#07071e', '#401658', '#11266a'],
			ink: '#ffabe7',
			font: 3
		},
		{
			name: 'Low Tide',
			work: 'Journal',
			colors: ['#f5f2ec', '#d4e4f6', '#ffe0c4'],
			ink: '#232b3a',
			font: 2
		},
		{
			name: 'Mina Mori',
			work: 'Illustration',
			colors: ['#fff5d8', '#ffdee5', '#cad8ff'],
			ink: '#191933',
			font: 0
		},
		{
			name: 'Signal Club',
			work: 'Music',
			colors: ['#ff502f', '#c4a4ff', '#edf358'],
			ink: '#151313',
			font: 1
		},
		{
			name: 'Flora',
			work: 'Magazine',
			colors: ['#ffbfde', '#ffc142', '#c4adff'],
			ink: '#261438',
			font: 2
		}
	];
	const fonts = [
		'Shantell Sans Variable',
		'Geist Variable',
		'Georgia, serif',
		'Geist Mono Variable'
	];
	let current = $state(2);
	const designs = $state(examples.map(({ font }) => ({ color: 0, font, sticker: false })));
	const active = $derived(designs[current]);
	let rail: HTMLDivElement;
	function stride() {
		return (rail.scrollWidth - rail.clientWidth) / (examples.length - 1);
	}
	let drag = $state<{ x: number; scroll: number; pointer: number }>();
	let moved = false;
	const arrow = 'size-11 rounded-full border-zinc-300 dark:border-zinc-700';
	function go(index: number) {
		rail.scrollTo({
			left: stride() * index,
			behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
		});
	}
	function sync() {
		const step = stride();
		if (!step) return;
		const position = rail.scrollLeft / step;
		current = Math.max(0, Math.min(examples.length - 1, Math.round(position)));
		rail.style.setProperty('--position', String(position));
	}
	onMount(() => {
		// Use native scrolling and snapping for trackpads, touch and Shift+wheel. The
		// static first paint already has Mina centered while the app hydrates.
		rail.dataset.ready = '';
		rail.scrollLeft = current * stride();
	});
	// Some mice still send a vertical delta when Shift is held. Never consume a
	// regular vertical wheel event (or a horizontal gesture handled natively).
	function wheel(e: WheelEvent) {
		if (!e.shiftKey || e.ctrlKey || e.deltaX || !e.deltaY) return;
		const target = current + Math.sign(e.deltaY);
		if (target < 0 || target >= examples.length) return;
		e.preventDefault();
		go(target);
	}
	function down(e: PointerEvent) {
		moved = false;
		if (e.pointerType === 'mouse' && e.button === 0)
			drag = { x: e.clientX, scroll: rail.scrollLeft, pointer: e.pointerId };
	}
	function move(e: PointerEvent) {
		if (!drag || drag.pointer !== e.pointerId) return;
		const dx = e.clientX - drag.x;
		if (!moved && Math.abs(dx) < 4) return;
		moved = true;
		rail.setPointerCapture(e.pointerId);
		rail.scrollLeft = drag.scroll - dx;
	}
	function release(e: PointerEvent) {
		if (!drag || drag.pointer !== e.pointerId) return;
		const delta = drag.x - e.clientX;
		const step = stride();
		const from = Math.round(drag.scroll / step);
		drag = undefined;
		if (moved) {
			const nearest = Math.round(rail.scrollLeft / step);
			const target =
				nearest === from && Math.abs(delta) > step * 0.16 ? from + Math.sign(delta) : nearest;
			go(target);
		}
	}
</script>

{#snippet arrowIcon(direction: number)}
	<svg
		aria-hidden="true"
		width="22"
		height="22"
		viewBox="0 0 24 24"
		stroke="currentColor"
		fill="none"
		stroke-width="1.7"
		stroke-linecap="round"
		stroke-linejoin="round"
		style:transform="scaleX({direction})"
	>
		<path d="M4 12h16m-7-7 7 7-7 7" />
	</svg>
{/snippet}
<section aria-label="Example websites" class="gallery">
	<div
		class="rail"
		role="group"
		aria-label="Website previews"
		bind:this={rail}
		class:dragging={drag}
		onscroll={sync}
		onwheel={wheel}
		onpointerdown={down}
		onpointermove={move}
		onpointerup={release}
		onpointercancel={release}
		onlostpointercapture={release}
	>
		{#each examples as site, i (site.name)}
			{@const design = designs[i]}
			<div class="slot" style:--i={i}>
				<div
					class="page"
					style:background={site.colors[design.color]}
					style:color={site.ink}
					style:--face={fonts[design.font]}
				>
					<div aria-hidden="true">
						<Showcase index={i} />
						{#if design.sticker}<div class="sticker">
								<svg
									viewBox="-54 -54 108 108"
									fill="none"
									stroke="#181833"
									stroke-width="5"
									stroke-linecap="round"
								>
									<circle r="47" /><path d="M-25 9Q0 49 25 9" /><path
										stroke-width="9"
										d="M-13 -21v13m26 -13v13"
									/>
								</svg>
							</div>{/if}
					</div>
					<button
						type="button"
						class="absolute inset-0"
						tabindex="-1"
						aria-label="Show {site.name}"
						onclick={() => {
							if (!moved) go(i);
						}}
					></button>
				</div>
			</div>
		{/each}
	</div>
	<div class="tools">
		<Button
			size="icon"
			variant="secondary"
			class={arrow}
			aria-label="Previous website"
			disabled={!current}
			onclick={() => go(current - 1)}
		>
			{@render arrowIcon(-1)}
		</Button>
		<div class="palette">
			{#each examples[current].colors as color, i (i)}
				<button
					type="button"
					aria-label="Background color {i + 1}"
					aria-pressed={i === active.color}
					onclick={() => (active.color = i)}
				>
					<span style:background={color}></span>
				</button>
			{/each}
			<div class="divider"></div>
			<button
				type="button"
				aria-label="Change typeface"
				title="Change typeface"
				onclick={() => (active.font = (active.font + 1) % fonts.length)}
			>
				Aa
			</button>
			<button
				type="button"
				aria-label="Add sticker"
				title="Toggle sticker"
				aria-pressed={active.sticker}
				onclick={() => (active.sticker = !active.sticker)}
			>
				<svg
					aria-hidden="true"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="1.65"
					stroke-linecap="round"
				>
					<circle cx="12" cy="12" r="10" /><path d="M7 14Q12 21 17 14M9 8v2m6-2v2" />
				</svg>
			</button>
		</div>
		<Button
			size="icon"
			variant="secondary"
			class={arrow}
			aria-label="Next website"
			disabled={current === examples.length - 1}
			onclick={() => go(current + 1)}
		>
			{@render arrowIcon(1)}
		</Button>
	</div>
	<p aria-live="polite" class="sr-only">
		{examples[current].name}, {examples[current].work} website. Background {active.color + 1},
		typeface {fonts[active.font]}.
	</p>
	<p class="hint">
		<span>Drag or Shift + scroll to explore.</span><span>Swipe to explore.</span> Try a color or a sticker.
	</p>
</section>

<style>
	.rail {
		--size: min(56vw, 46rem);
		--gap: clamp(10px, 1.2vw, 24px);
		--position: 2;
		display: flex;
		position: relative;
		gap: var(--gap);
		padding: 3rem calc((100% - var(--size)) / 2) 3.2rem;
		overflow-x: auto;
		scrollbar-width: none;
		scroll-snap-type: x mandatory;
		overscroll-behavior-x: contain;
		user-select: none;
		cursor: grab;
	}
	.rail::-webkit-scrollbar {
		display: none;
	}
	.rail:not([data-ready]) {
		scroll-snap-type: none;
		overflow-anchor: none;
	}
	.rail.dragging {
		scroll-snap-type: none;
		cursor: grabbing;
	}
	.rail button {
		cursor: inherit;
	}
	.rail:not([data-ready]) .page {
		translate: calc(-2 * (var(--size) + var(--gap)));
	}
	.slot {
		position: relative;
		flex: 0 0 var(--size);
		aspect-ratio: 1.5;
		scroll-snap-align: center;
	}
	.page {
		--offset: clamp(-1, var(--i) - var(--position), 1);
		--distance: max(var(--offset), -1 * var(--offset));
		position: absolute;
		inset: 0;
		container-type: inline-size;
		box-shadow:
			0 2px 6px #0001,
			0 20px 44px -12px #11112a33,
			inset 0 0 0 1px #0001;
		border-radius: clamp(11px, 1.5vw, 24px);
		transition: background 0.25s;
		overflow: hidden;
		transform: rotate(calc(var(--offset) * 4deg)) scale(calc(1 - var(--distance) * 0.06));
	}
	.sticker {
		position: absolute;
		width: 18cqw;
		bottom: 7%;
		right: 19%;
		background: #ffdf29;
		border: 0.85cqw solid white;
		box-shadow: 0 0.6cqw 1cqw #15153844;
		border-radius: 50%;
		transform: rotate(17deg);
		animation: stick 0.32s ease-out;
	}
	@keyframes stick {
		from {
			transform: scale(1.6) rotate(-8deg);
			opacity: 0;
		}
	}
	.tools,
	.palette,
	.palette button {
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.tools {
		margin: -0.3rem auto 0.85rem;
		gap: clamp(0.4rem, 1.6vw, 1.5rem);
	}
	.palette {
		padding: 5px 9px;
		border-radius: 99px;
		background: var(--paper);
		border: 1px solid var(--rule);
		box-shadow: 0 3px 9px #0000000a;
	}
	.palette button {
		cursor: pointer;
		width: 42px;
		height: 42px;
		border-radius: 50%;
		font:
			500 23px/1 Georgia,
			serif;
		letter-spacing: -0.05em;
	}
	.palette button:hover,
	.palette button:last-child[aria-pressed='true'] {
		background: color-mix(in srgb, currentColor 9%, transparent);
	}
	.palette span {
		display: block;
		border-radius: 50%;
		width: 26px;
		height: 26px;
		box-shadow: inset 0 0 0 1px #0001;
	}
	.palette [aria-pressed='true'] span {
		outline: 2px solid currentColor;
		outline-offset: 2px;
	}
	.palette svg {
		width: 26px;
	}
	.divider {
		height: 23px;
		width: 1px;
		background: var(--rule);
		margin: 0 6px;
	}
	.hint span:last-child {
		display: none;
	}
	@media (pointer: coarse) {
		.hint span:first-child {
			display: none;
		}
		.hint span:last-child {
			display: inline;
		}
	}
	.hint {
		text-align: center;
		color: var(--dim);
		font-size: 0.925rem;
		padding-inline: 1rem;
		text-wrap: balance;
	}
	@media (max-width: 850px) {
		.rail {
			--size: 78vw;
			padding-block: 2rem 2.4rem;
		}
	}
	@media (max-width: 540px) {
		.rail {
			--size: 86vw;
			--gap: 4px;
		}
		.palette {
			padding: 4px;
		}
		.palette button {
			width: clamp(32px, 9.5vw, 41px);
			height: 38px;
		}
		.palette span {
			width: 22px;
			height: 22px;
		}
		.divider {
			margin: 0 3px;
		}
		.hint {
			font-size: 0.85rem;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.page {
			transition: none;
			transform: none;
		}
		.sticker {
			animation: none;
		}
	}
</style>
