<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { Pause, Play } from '@sketchyicons/svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import type { Leaf } from '#lib/page/types.ts';
	import { cellStyle } from '#lib/page/safe.ts';
	import type { Preferences } from './media.ts';
	import TickerItem from './TickerItem.svelte';
	let { items, prefs }: { items: Leaf[]; prefs: Preferences } = $props();
	let width = $state(0),
		period = $state(0),
		paused = $state(false);
	let moving = $derived(!prefersReducedMotion.current && period > 0);
	let copies = $derived(moving ? Math.min(32, Math.ceil(width / period) + 1) : 1);
	const scrollable = $derived(!moving && period > width);
	function scroll(event: KeyboardEvent & { currentTarget: HTMLDivElement }) {
		const el = event.currentTarget;
		if (!scrollable || event.target !== el || event.altKey || event.ctrlKey || event.metaKey)
			return;
		if (event.key !== 'Home' && event.key !== 'End') return;
		event.preventDefault();
		el.scrollLeft = event.key === 'Home' ? 0 : el.scrollWidth;
	}
</script>

<div
	class="marquee"
	style={cellStyle({
		'--size': `${{ Small: 18, Medium: 28, Large: 44 }[prefs.size]}px`,
		'--seconds': period / { Slow: 28, Steady: 52, Fast: 96 }[prefs.speed],
		'--distance': `${-period}px`
	})}
>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex (the scroll region needs keyboard access even when there are no links) -->
	<div
		class="window"
		onkeydown={scroll}
		role={scrollable ? 'region' : undefined}
		aria-label={scrollable ? 'Marquee, scroll horizontally' : undefined}
		tabindex={scrollable ? 0 : undefined}
		bind:clientWidth={width}
		class:moving
		class:paused
		class:reverse={prefs.right}
	>
		<div class="belt">
			{#each Array(copies) as _, i (i)}
				<div
					class="repeat"
					aria-hidden={i > 0 ? 'true' : undefined}
					bind:clientWidth={
						null,
						(w) => {
							if (!i && typeof w === 'number') period = w;
						}
					}
				>
					{#each items as leaf (leaf.id)}<TickerItem {leaf} copy={i > 0} />{/each}
				</div>
			{/each}
		</div>
	</div>
	{#if !prefersReducedMotion.current}
		<button
			type="button"
			class="toggle"
			aria-label={paused ? 'Play marquee' : 'Pause marquee'}
			onclick={() => (paused = !paused)}
		>
			<Icon img={paused ? Play : Pause} size={16} />
		</button>
	{/if}
</div>

<style>
	.marquee {
		display: flex;
		align-items: center;
		gap: 12px;
		container-type: inline-size;
	}
	.window {
		min-width: 0;
		flex: 1;
		overflow-x: auto;
		padding-block: 6px;
		scrollbar-width: thin;
	}
	.window:focus-visible {
		outline: 2px solid currentColor;
		outline-offset: -2px;
	}
	.belt,
	.repeat {
		display: flex;
		align-items: center;
		width: max-content;
	}
	.repeat {
		font-size: min(var(--size), 9cqw);
		font-weight: 600;
		letter-spacing: -0.025em;
		line-height: 1.3;
		gap: 1.8em;
		padding-right: 1.8em;
	}
	.toggle {
		display: grid;
		place-items: center;
		cursor: pointer;
		background: color-mix(in srgb, currentColor 8%, transparent);
		width: 36px;
		height: 36px;
		border-radius: 99px;
	}
	.toggle:hover {
		background: color-mix(in srgb, currentColor 16%, transparent);
	}
	@media (prefers-reduced-motion: no-preference) {
		.moving:not(:has(:focus-visible)) {
			overflow: clip;
		}
		.moving:not(:has(:focus-visible)) .belt {
			animation: move calc(var(--seconds) * 1s) linear infinite;
		}
		.moving.paused:not(:has(:focus-visible)) .belt {
			animation-play-state: paused;
		}
		.moving.reverse:not(:has(:focus-visible)) .belt {
			animation-direction: reverse;
		}
		.moving:has(:focus-visible) .repeat[aria-hidden] {
			display: none;
		}
	}
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.moving:not(:has(:focus-visible)):hover .belt {
			animation-play-state: paused;
		}
	}
	@keyframes move {
		to {
			transform: translateX(var(--distance));
		}
	}
</style>
