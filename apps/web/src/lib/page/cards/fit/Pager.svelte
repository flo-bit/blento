<script lang="ts">
	import type { Snippet } from 'svelte';

	// Pages instead of vertical scrolling. The children are the items, in order; CSS alone lays
	// them out in pages of whole items and snaps to a page (so it works in the served HTML, and
	// without JavaScript). The script adds what needs a page count: dots, arrows and keys.
	//
	// `rows` (default): a grid that flows into columns of one page each. Set `--pager-row` to an
	// item's smallest height and every page holds as many rows as fit, stretched to fill it.
	// A page of several columns sets `--pager-cols` and `--pager-rows`, and `--pager-snap: none`
	// on the items that do not start a page.
	// `columns`: CSS multi-column, for items of uneven height. Pages end where an item ends.
	let {
		label,
		flow = 'rows',
		children
	}: {
		/** Names the group for assistive technology, for example "Recent tracks". */
		label: string;
		flow?: 'rows' | 'columns';
		children: Snippet;
	} = $props();

	let scroller: HTMLDivElement;
	const surface = 'bg-base-50/70 dark:bg-base-900/70 accent:bg-accent-50/70';
	let page = $state(0);
	let pages = $state(1);

	// Keep fractional page widths. Only resize and item changes need layout measurements.
	let width = 0;
	function measure() {
		if (!width) return;
		pages = Math.max(1, Math.round(scroller.scrollWidth / width));
		updatePage();
	}

	// Observe native momentum and snap without steering either one.
	function updatePage() {
		if (width) page = Math.min(pages - 1, Math.round(Math.abs(scroller.scrollLeft) / width));
	}

	function go(to: number) {
		const next = Math.min(pages - 1, Math.max(0, to));
		const rtl = getComputedStyle(scroller).direction === 'rtl';
		scroller.scrollTo({
			left: next * width * (rtl ? -1 : 1),
			behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'
		});
	}

	function keys(event: KeyboardEvent) {
		if (event.altKey || event.ctrlKey || event.metaKey || pages < 2) return;
		const rtl = getComputedStyle(scroller).direction === 'rtl';
		const step = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, PageDown: 1, PageUp: -1 }[
			event.key
		];
		const to = step ? page + step : event.key === 'Home' ? 0 : event.key === 'End' ? pages - 1 : -1;
		if (to < 0 || to > pages - 1 || to === page) return;
		event.preventDefault();
		// If a post or track has focus, Enter should open an item on the new page.
		if (scroller.contains(document.activeElement)) {
			const edge = scroller.getBoundingClientRect()[rtl ? 'right' : 'left'];
			const links = scroller.querySelectorAll<HTMLElement>('a, button');
			for (const link of links) {
				const rect = link.getBoundingClientRect();
				const center = (rect.left + rect.right) / 2;
				const x = Math.abs(center - edge + scroller.scrollLeft);
				if (Math.floor(x / width) === to) {
					link.focus({ preventScroll: true });
					break;
				}
			}
		}
		go(to);
	}

	$effect(() => {
		const resized = new ResizeObserver(([entry]) => {
			width = entry.contentRect.width;
			measure();
		});
		resized.observe(scroller);
		// Items that arrive later (more posts) add pages.
		const changed = new MutationObserver(measure);
		changed.observe(scroller, { childList: true });
		return () => {
			resized.disconnect();
			changed.disconnect();
		};
	});
</script>

<!-- Keys bubble up from the arrows and the items, which hold the focus. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="pager" role="group" aria-label={label} onkeydown={keys}>
	{#if pages > 1}
		<!-- Before the items, so a keyboard reaches them without walking every item first. -->
		<button
			class={['arrow previous', surface, page === 0 && 'end']}
			type="button"
			aria-label="Previous page"
			aria-disabled={page === 0}
			tabindex={page === 0 ? -1 : 0}
			onclick={() => go(page - 1)}
		>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 6-6 6 6 6" /></svg>
		</button>
		<button
			class={['arrow next', surface, page === pages - 1 && 'end']}
			type="button"
			aria-label="Next page"
			aria-disabled={page === pages - 1}
			tabindex={page === pages - 1 ? -1 : 0}
			onclick={() => go(page + 1)}
		>
			<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9.5 6 6 6-6 6" /></svg>
		</button>
	{/if}
	<div class={['scroller', flow]} role="list" bind:this={scroller} onscroll={updatePage}>
		{@render children()}
	</div>
	{#if pages > 1}
		<div class={['status', surface]} aria-hidden="true">
			{#if pages <= 8}
				{#each { length: pages }, index (index)}
					<span class={['dot', index === page && 'current']}></span>
				{/each}
			{:else}
				<span class="count" style:min-width="{String(pages).length * 2 + 1}ch">
					{page + 1}/{pages}
				</span>
			{/if}
		</div>
		<span class="sr-only" aria-live="polite">Page {page + 1} of {pages}</span>
	{/if}
</div>

<style>
	.pager {
		container: pager / size;
		position: relative;
		width: 100%;
		height: 100%;
	}
	.scroller {
		height: 100%;
		overflow-x: auto;
		overflow-y: hidden;
		scroll-snap-type: x mandatory;
		scrollbar-width: none;
		/* The last page hands a sideways swipe on to a rail the card sits in (`auto` there);
		   on a plain page it keeps the swipe from turning into the browser's back gesture. */
		overscroll-behavior-x: var(--pager-overscroll, contain);
	}
	.scroller::-webkit-scrollbar {
		display: none;
	}
	.scroller > :global(*) {
		scroll-snap-align: var(--pager-snap, start);
		scroll-snap-stop: always;
	}

	.rows {
		display: grid;
		grid-auto-flow: column;
		grid-auto-columns: calc(100% / var(--pager-cols, 1));
		grid-template-rows: var(--pager-rows, repeat(auto-fill, minmax(var(--pager-row, 100%), 1fr)));
		padding-block: var(--pager-pad, 0);
	}

	.columns {
		columns: 1;
		column-gap: 0;
		column-fill: auto;
		padding-block: var(--pager-pad, 0);
	}
	.columns > :global(*) {
		break-inside: avoid;
	}

	/* Dots sit in the card's bottom padding, so they take no room from the items. */
	.status {
		position: absolute;
		bottom: 0.25rem;
		left: 50%;
		display: flex;
		gap: 0.25rem;
		align-items: center;
		padding: 0.1875rem 0.3125rem;
		translate: -50% 0;
		border-radius: 999px;
		backdrop-filter: blur(8px);
		pointer-events: none;
	}
	.dot {
		width: 0.25rem;
		height: 0.25rem;
		border-radius: 999px;
		background: currentColor;
		opacity: 0.3;
		transition: opacity 0.2s;
	}
	.dot.current {
		opacity: 1;
	}
	.count {
		text-align: center;
		font-size: 0.625rem;
		line-height: 0.625rem;
		font-variant-numeric: tabular-nums;
	}

	.arrow {
		position: absolute;
		top: 50%;
		z-index: 1;
		display: grid;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		padding: 0;
		translate: 0 -50%;
		border: 0;
		border-radius: 999px;
		backdrop-filter: blur(8px);
		box-shadow: 0 1px 3px rgb(0 0 0 / 0.2);
		color: inherit;
		opacity: 0;
		pointer-events: none;
		transition: opacity 0.15s;
	}
	.arrow svg {
		width: 1rem;
		height: 1rem;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
	}
	.previous {
		left: 0.375rem;
	}
	.next {
		right: 0.375rem;
	}
	.arrow:focus-visible {
		opacity: 1;
		pointer-events: auto;
		outline: 2px solid currentColor;
		outline-offset: 2px;
	}
	/* Arrows only where there is a pointer that can hover; touch swipes. */
	@media (hover: hover) and (pointer: fine) {
		.pager:hover .arrow:not(.end) {
			opacity: 1;
			pointer-events: auto;
		}
	}
</style>
