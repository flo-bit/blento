<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { ChevronLeft, ChevronRight } from '@sketchyicons/svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { SvelteMap } from 'svelte/reactivity';
	import type { Snippet } from 'svelte';
	import { justified, stops, type Preferences } from './media.ts';
	import { cellStyle } from '#lib/page/safe.ts';
	let {
		ids,
		kind,
		prefs,
		ratios,
		children,
		trailing,
		boundaries,
		editing = false
	}: {
		ids: string[];
		kind: string;
		prefs: Preferences;
		ratios: number[];
		children: Snippet<[number]>;
		trailing?: Snippet;
		editing?: boolean;
		boundaries?: Snippet<[number, number, number, number]>;
	} = $props();
	// The editor's add slot shares the rail's sizing and snap stops, but has no media id.
	const tiles = $derived(trailing ? [...ids, null] : ids);
	let layout = $derived(kind === 'gallery' ? prefs.layout : kind);
	let rail = $derived(['Filmstrip', 'Slideshow', 'carousel', 'marquee'].includes(layout));
	let track = $state<HTMLDivElement>();
	let width = $state(0);
	let points = $state<number[]>([]);
	let position = $state(0);
	let current = $derived(
		points.reduce(
			(best, x, i) => (Math.abs(x - position) < Math.abs(points[best] - position) ? i : best),
			0
		)
	);
	let limit = $derived(Math.max(1, Math.min(ids.length, 6, width ? Math.floor(width / 133) : 6)));
	let columns = $derived(Math.min(prefs.columns, limit));
	let natural = new SvelteMap<string, number>();
	const size = { Small: 0, Medium: 1, Large: 2 };
	let gap = $derived(
		layout === 'Slideshow'
			? 0
			: layout === 'marquee'
				? 28
				: ((kind === 'gallery' ? prefs.gapPx : undefined) ??
					{ None: 0, Small: 8, Medium: 16, Large: 24 }[prefs.gap])
	);
	let aspects = $derived(
		ids.map((id, i) => Math.min(3, Math.max(0.35, ratios[i] || natural.get(id) || 1)))
	);
	let bases = $derived(layout === 'Justified' ? justified(aspects, width, columns, gap) : []);
	function observe(el: HTMLDivElement) {
		function measure() {
			width = el.clientWidth;
			if (!el.classList.contains('rail')) return;
			const start = (el.firstElementChild as HTMLElement | null)?.offsetLeft ?? 0;
			const items = Array.from(el.children, (child) => (child as HTMLElement).offsetLeft - start);
			points = stops(items, el.scrollWidth - el.clientWidth);
			position = el.scrollLeft;
		}
		function loaded(event: Event) {
			const img = event.target;
			if (!(img instanceof HTMLImageElement) || !img.naturalHeight) return;
			const id = img.closest<HTMLElement>('[data-media-id]')?.dataset.mediaId;
			if (id && img.matches('[data-photo]')) natural.set(id, img.naturalWidth / img.naturalHeight);
		}
		const observer = new ResizeObserver(measure);
		const update = () => {
			observer.disconnect();
			observer.observe(el);
			for (const cell of el.children) observer.observe(cell);
			measure();
		};
		const mutations = new MutationObserver(update);
		mutations.observe(el, { childList: true, attributeFilter: ['data-layout'] });
		// Changing just the gap moves the snap stops without resizing a slide.
		if (el.parentElement) mutations.observe(el.parentElement, { attributeFilter: ['style'] });
		el.addEventListener('load', loaded, true);
		for (const img of el.querySelectorAll<HTMLImageElement>('img[data-photo]'))
			if (img.complete && img.naturalHeight) {
				const id = img.closest<HTMLElement>('[data-media-id]')?.dataset.mediaId;
				if (id) natural.set(id, img.naturalWidth / img.naturalHeight);
			}
		update();
		return {
			destroy() {
				observer.disconnect();
				mutations.disconnect();
				el.removeEventListener('load', loaded, true);
			}
		};
	}
	// Keep touch and trackpad scrolling native. On desktop don't capture a
	// pointer until a horizontal drag is unambiguous: links and taps still work.
	function mouseDrag(el: HTMLDivElement) {
		let down: { id: number; x: number; y: number; left: number } | undefined;
		let dragged = false;
		function start(e: PointerEvent) {
			if (
				!rail ||
				e.pointerType !== 'mouse' ||
				e.button !== 0 ||
				!(e.target instanceof Element) ||
				e.target.closest('input,textarea,[contenteditable=true],.grip,.reposition,video,audio') ||
				el.scrollWidth <= el.clientWidth
			)
				return;
			dragged = false;
			down = { id: e.pointerId, x: e.clientX, y: e.clientY, left: el.scrollLeft };
		}
		function move(e: PointerEvent) {
			if (!down || e.pointerId !== down.id) return;
			if (!(e.buttons & 1)) {
				end();
				return;
			}
			const dx = e.clientX - down.x;
			if (!dragged) {
				if (Math.abs(e.clientY - down.y) > 8) {
					down = undefined;
					return;
				}
				if (Math.abs(dx) < 6) return;
				el.setPointerCapture(e.pointerId);
				dragged = true;
				el.style.scrollSnapType = 'none';
				el.style.cursor = 'grabbing';
			}
			el.scrollLeft = down.left - dx;
		}
		function end() {
			down = undefined;
			el.style.removeProperty('scroll-snap-type');
			el.style.removeProperty('cursor');
		}
		function click(e: MouseEvent) {
			if (dragged && e.detail) {
				e.stopPropagation();
				e.preventDefault();
			}
			dragged = false;
		}
		function prevent(e: DragEvent) {
			if (down) e.preventDefault();
		}
		el.addEventListener('pointerdown', start);
		el.addEventListener('pointermove', move);
		el.addEventListener('pointerup', end);
		el.addEventListener('pointercancel', end);
		el.addEventListener('dragstart', prevent);
		el.addEventListener('click', click, true);
		return {
			destroy() {
				el.removeEventListener('pointerdown', start);
				el.removeEventListener('pointermove', move);
				el.removeEventListener('pointerup', end);
				el.removeEventListener('pointercancel', end);
				el.removeEventListener('dragstart', prevent);
				el.removeEventListener('click', click, true);
			}
		};
	}
	function go(i: number) {
		if (track && points[i] !== undefined)
			track.scrollTo({
				left: points[i],
				behavior: prefersReducedMotion.current ? 'instant' : 'smooth'
			});
	}
	function stop(event: MouseEvent, i: number) {
		event.stopPropagation();
		go(i);
	}
</script>

<div
	class="media"
	style={cellStyle({
		'--gap': `${gap}px`,
		'--columns': columns,
		'--frame': prefs.frameHeight
			? 100 / prefs.frameHeight
			: { Square: 1, Portrait: 0.8, Landscape: 1.5 }[prefs.shape],
		'--tile': `${[188, 282, 434][size[prefs.size]]}px`,
		'--height': `${prefs.stripHeight ?? [138, 220, 340][size[prefs.size]]}px`,
		'--radius': prefs.rounded ? '12px' : '0px'
	})}
>
	<div
		bind:this={track}
		use:observe
		use:mouseDrag
		data-layout={layout}
		class="track"
		class:singleRow={layout === 'Masonry' && ids.length <= columns}
		class:rail
		class:editing
		onscroll={(e) => (position = e.currentTarget.scrollLeft)}
	>
		{#each tiles as id, i (id)}
			{@const basis = bases[i]}
			<div
				data-media-id={id}
				class="tile"
				style={cellStyle({
					'--aspect': aspects[i],
					'--basis': basis ? `${Math.max(0, basis - 1)}px` : undefined
				})}
			>
				{@render (id === null && trailing ? trailing : children)(i)}
				{#if i === 0 && !rail && boundaries}{@render boundaries(columns, limit, gap, width)}{/if}
			</div>
		{/each}
	</div>
	{#if layout === 'Filmstrip' && boundaries}{@render boundaries(columns, limit, gap, width)}{/if}
	{#if rail && points.length > 1 && (prefs.arrows || prefs.dots || editing)}
		<div class="navigation">
			{#if prefs.arrows || editing}<button
					type="button"
					aria-label="Previous slide"
					disabled={current === 0}
					onclick={(e) => stop(e, current - 1)}
				>
					<Icon img={ChevronLeft} size={19} />
				</button>{/if}
			{#if prefs.dots}
				{#if points.length > 9}
					<span class="text-xs tabular-nums" aria-live="polite">
						{current + 1} / {points.length}
					</span>
				{:else}
					<div class="dots">
						{#each points as _, i (i)}<button
								type="button"
								aria-label="Go to slide {i + 1}"
								aria-current={i === current ? 'true' : undefined}
								onclick={(e) => stop(e, i)}
							></button>{/each}
					</div>
				{/if}
			{/if}
			{#if prefs.arrows || editing}<button
					type="button"
					aria-label="Next slide"
					disabled={current === points.length - 1}
					onclick={(e) => stop(e, current + 1)}
				>
					<Icon img={ChevronRight} size={19} />
				</button>{/if}
		</div>
	{/if}
</div>

<style>
	.media {
		container-type: inline-size;
		min-width: 0;
	}
	:global(.section-frame[data-corners='square']) .track {
		--radius: 0px;
	}
	:global(.section-frame[data-corners='round']) .track {
		--radius: 12px;
	}
	.track {
		position: relative;
		gap: var(--gap);
		direction: ltr;
	}
	.tile {
		position: relative;
		min-width: 0;
		isolation: isolate;
		aspect-ratio: var(--aspect);
	}
	/* Column balancing can stack short photos and leave the last column empty. */
	.singleRow,
	[data-layout='Grid'] {
		display: grid;
		grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
	}
	/* Keep Tiles and Carousel sizing. Other photo captions measure the gallery. */
	[data-layout='Grid'] .tile,
	[data-layout='carousel'] .tile,
	:where(.track:not([data-layout='marquee'])) .tile:not(:has(> :global(.picture))) {
		container: card / size;
	}
	/* A justified row can give a player less than its normal three lines. */
	@container card (width < 9rem) or (height < 9rem) {
		.tile :global(.group\/player) {
			gap: 0.25rem;
			padding: 0.25rem;
		}
		.tile :global(.group\/player strong) {
			font-size: 0.875rem;
			line-height: 1.15;
		}
		.tile :global(.group\/player span) {
			margin: 0;
			padding: 0.375rem;
			font-size: 0.75rem;
		}
	}
	@container card (height < 7rem) {
		.tile :global(.group\/player svg) {
			display: none;
		}
	}
	[data-layout='Grid'] .tile {
		aspect-ratio: var(--frame);
	}
	.singleRow {
		align-items: start;
	}
	[data-layout='Masonry']:not(.singleRow) {
		columns: var(--columns);
		column-gap: var(--gap);
		margin-bottom: calc(-1 * var(--gap));
	}
	[data-layout='Masonry']:not(.singleRow) .tile {
		break-inside: avoid;
		margin-bottom: var(--gap);
		width: 100%;
		display: inline-block;
		vertical-align: top;
	}
	[data-layout='Justified'] {
		display: flex;
		flex-wrap: wrap;
		align-items: start;
	}
	[data-layout='Justified'] .tile {
		/* One pixel of slack absorbs flex rounding; grow by aspect to fill it. */
		flex: var(--aspect) 1 var(--basis, calc((100% + var(--gap)) / var(--columns) - var(--gap)));
		max-width: 100%;
	}
	.rail {
		display: flex;
		align-items: center;
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scroll-snap-type: x mandatory;
		scrollbar-width: none;
		padding: 4px;
		margin: -4px;
		scroll-padding: 4px;
	}
	.rail::-webkit-scrollbar {
		display: none;
	}
	.rail .tile {
		scroll-snap-align: start;
		flex: none;
	}
	[data-layout='Filmstrip'] .tile {
		height: min(78cqw, var(--height));
		width: min(90cqw, calc(min(78cqw, var(--height)) * var(--aspect)));
	}
	[data-layout='Slideshow'] {
		padding-inline: 0;
		margin-inline: 0;
		scroll-padding-inline: 0;
	}
	[data-layout='Slideshow'] .tile {
		width: 100%;
		aspect-ratio: 1.55;
		max-height: 75svh;
	}
	[data-layout='carousel'] .tile {
		width: min(86cqw, var(--tile));
		aspect-ratio: 1;
	}
	[data-layout='carousel'].editing .tile {
		width: min(86cqw, var(--tile), calc(100cqw - var(--gap) - 36px));
	}
	[data-layout='carousel'] .tile:only-child {
		width: min(100%, var(--tile));
	}
	[data-layout='marquee'] .tile {
		aspect-ratio: auto;
		max-width: 94cqw;
		min-width: min(128px, 80cqw);
	}
	.navigation,
	.dots {
		display: flex;
		align-items: center;
		justify-content: center;
	}
	.navigation {
		gap: 12px;
		margin-top: 10px;
	}
	.navigation button {
		display: grid;
		place-items: center;
		cursor: pointer;
		height: 36px;
		border-radius: 99px;
	}
	.navigation > button {
		width: 36px;
		background: color-mix(in srgb, currentColor 8%, transparent);
	}
	.navigation button:disabled {
		opacity: 0.35;
		cursor: default;
	}
	.navigation > button:enabled:hover {
		background: color-mix(in srgb, currentColor 16%, transparent);
	}
	.dots button {
		width: min(6cqw, 22px);
	}
	.dots button:before {
		content: '';
		height: 6px;
		width: 6px;
		background: currentColor;
		opacity: 0.28;
		border-radius: 9px;
		transition: width 0.18s;
	}
	.dots button[aria-current]:before {
		opacity: 1;
		width: min(4cqw, 16px);
	}
	.dots button:hover:before {
		opacity: 0.7;
	}
	@media (prefers-reduced-motion: reduce) {
		.dots button:before {
			transition: none;
		}
	}
	@container (width < 400px) {
		[data-layout='Slideshow'] .tile {
			aspect-ratio: 1.1;
		}
	}
</style>
