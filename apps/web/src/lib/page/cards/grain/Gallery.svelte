<script lang="ts">
	import { safeSrc } from '../../safe.ts';
	import type { Photo } from '@atmo-dev/kit';
	import Pager from '../fit/Pager.svelte';
	import type { GrainGallery } from './grain.ts';
	import Tile from './Tile.svelte';
	import Viewer from './Viewer.svelte';

	// A gallery in pages of whole photos, laid out in CSS from the card's shape (so the served
	// HTML needs no measuring). Mosaic (also Auto) sets three photos to a page, a lead and two;
	// Stack is a pile of prints; Filmstrip a row of frames; Featured one photo with the album's
	// name. Every photo opens the same ordered viewer.
	let { gallery, look = 'auto' }: { gallery: GrainGallery; look?: string } = $props();
	const style = $derived(
		look === 'stack' || look === 'filmstrip' || look === 'featured' ? look : 'mosaic'
	);
	const frames = $derived(gallery.photos);
	const total = $derived(frames.length);
	const photos = $derived<Photo[]>(
		frames.map((photo) => ({
			src: photo.src,
			alt: photo.alt,
			// Only the proportion is known: enough for the viewer to keep the photo's shape.
			width: Math.round(1000 * photo.ratio),
			height: 1000
		}))
	);
	const pages = $derived.by(() => {
		const size = style === 'mosaic' ? 3 : 1;
		const out: number[][] = [];
		for (let i = 0; i < total; i += size) {
			out.push(Array.from({ length: Math.min(size, total - i) }, (_, j) => i + j));
		}
		return out;
	});
	let viewer = $state<Viewer>();
	const open = (index: number, trigger: HTMLElement) => viewer?.show(index, trigger);
	const label = $derived(gallery.title || 'Photo gallery');
</script>

<div class={['gallery', style]}>
	{#if style === 'stack'}
		{#each [2, 1] as offset (offset)}
			{#if frames[offset]}
				<div class="paper behind" style:rotate={offset === 1 ? '-6deg' : '7deg'} aria-hidden="true">
					<img src={safeSrc(frames[offset].src)} alt="" loading="lazy" draggable="false" />
				</div>
			{/if}
		{/each}
	{/if}
	<Pager {label}>
		{#each pages as page, p (p)}
			<div class="page" role="listitem" data-count={page.length}>
				{#each page as i (i)}
					{#if style === 'stack'}
						<div class="paper">
							<Tile photo={frames[i]} index={i} {total} {open} class="picture" />
							<span class="label">
								<span>{gallery.title}</span><small>{i + 1}/{total}</small>
							</span>
						</div>
					{:else}
						<Tile photo={frames[i]} index={i} {total} {open} class="frame" />
						{#if style === 'filmstrip'}
							<span class="number" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
						{:else if style === 'featured'}
							<span class="feature">
								{#if gallery.title}<span>{gallery.title}</span>{/if}
								<small>Grain · {i + 1} / {total}</small>
							</span>
						{/if}
					{/if}
				{/each}
			</div>
		{/each}
	</Pager>
	{#if gallery.partial}<span class="notice">Showing some photos</span>{/if}
	<Viewer {photos} {label} bind:this={viewer} />
</div>

<style>
	.gallery {
		--pager-rows: minmax(0, 1fr);
		position: relative;
		isolation: isolate;
		height: 100%;
		overflow: hidden;
	}
	.page {
		position: relative;
		display: grid;
		gap: 3px;
		min-width: 0;
		min-height: 0;
	}
	.page :global(.frame) {
		min-width: 0;
		min-height: 0;
	}
	.notice {
		position: absolute;
		top: 0.625rem;
		left: 0.625rem;
		padding: 0.25rem 0.5625rem;
		border-radius: 999px;
		background: rgb(17 17 17 / 0.8);
		color: white;
		font-size: 0.75rem;
		pointer-events: none;
	}

	/* Mosaic: a lead photo and two beside it; under it in a tall card. */
	.mosaic .page[data-count='3'] {
		grid-template: 1fr 1fr / 3fr 2fr;
	}
	.mosaic .page[data-count='3'] > :global(:first-child) {
		grid-row: span 2;
	}
	.mosaic .page[data-count='2'] {
		grid-template-columns: 1fr 1fr;
	}
	@container pager (aspect-ratio < 0.85) {
		.mosaic .page[data-count='3'] {
			grid-template: 3fr 2fr / 1fr 1fr;
		}
		.mosaic .page[data-count='3'] > :global(:first-child) {
			grid-row: auto;
			grid-column: span 2;
		}
		.mosaic .page[data-count='2'] {
			grid-template: 1fr 1fr / 1fr;
		}
	}
	/* Too small for a mosaic: the lead photo alone. The rest are a tap away. */
	@container pager (width <= 11.5rem) and (height <= 11.5rem) {
		.mosaic .page[data-count] {
			grid-template: 1fr / 1fr;
		}
		.mosaic .page[data-count] > :global(:not(:first-child)) {
			display: none;
		}
		.mosaic .page[data-count] > :global(:first-child) {
			grid-area: 1 / 1;
		}
	}
	@container pager (width >= 40rem) and (aspect-ratio >= 1.5) {
		.mosaic :global(.scroller) {
			--pager-cols: 2;
			column-gap: 3px;
		}
	}

	/* Featured: one photo, the album's name over its foot. */
	.feature {
		position: absolute;
		inset: auto 0 0;
		display: grid;
		gap: 0.1875rem;
		padding: 3.5rem 7cqw 1.75rem;
		background: linear-gradient(transparent, rgb(0 0 0 / 0.72));
		color: white;
		text-align: left;
		pointer-events: none;
	}
	.feature span {
		display: -webkit-box;
		overflow: hidden;
		overflow-wrap: anywhere;
		font-size: clamp(1.125rem, 7cqmin, 2.25rem);
		font-weight: 600;
		line-height: 1.12;
		letter-spacing: -0.03em;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
	}
	.feature small {
		font-size: 0.75rem;
	}

	/* Stack: a white-bordered print on two more. */
	.stack {
		container-type: size;
		--x: max(11cqw, calc(50cqw - 55cqh));
		--y: max(12cqh, calc(50cqh - 56cqw));
		--border: clamp(4px, 2cqmin, 10px);
		--foot: max(1.5625rem, 12cqmin);
	}
	.stack .page {
		padding: var(--y) var(--x);
	}
	.paper {
		position: relative;
		border-radius: 3px;
		background: white;
		box-shadow:
			0 2px 6px rgb(0 0 0 / 0.13),
			0 6px 16px rgb(0 0 0 / 0.13);
		color: #242424;
	}
	.paper :global(.picture) {
		position: absolute;
		inset: var(--border) var(--border) var(--foot);
	}
	.behind {
		position: absolute;
		inset: var(--y) var(--x);
		filter: brightness(0.93);
		pointer-events: none;
	}
	@media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
		.stack .behind {
			transition: transform 160ms ease-out;
		}
		.stack:has(:global(button.picture:hover)) .behind {
			transform: rotate(-4deg);
		}
		.stack:has(:global(button.picture:hover)) .behind:first-child {
			transform: rotate(4deg);
		}
	}
	.behind img {
		position: absolute;
		inset: var(--border) var(--border) var(--foot);
		width: calc(100% - 2 * var(--border));
		height: calc(100% - var(--border) - var(--foot));
		object-fit: cover;
	}
	.label {
		position: absolute;
		bottom: 0;
		inset-inline: var(--border);
		display: flex;
		gap: 0.375rem;
		align-items: center;
		justify-content: space-between;
		height: var(--foot);
		font-size: clamp(0.6875rem, 4cqmin, 1rem);
	}
	.label span {
		overflow: hidden;
		font-family: Georgia, serif;
		font-style: italic;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.label small {
		color: #666;
		font:
			0.625rem ui-monospace,
			monospace;
	}

	/* Filmstrip: frames between two rows of sprocket holes. */
	.filmstrip {
		--pager-pad: 1.375rem;
		background: #171617;
		color: #eee;
	}
	.filmstrip::before,
	.filmstrip::after {
		position: absolute;
		inset: 0.4375rem 0.375rem auto;
		z-index: 1;
		height: 0.5rem;
		background: repeating-linear-gradient(
			90deg,
			rgb(255 255 255 / 0.58) 0 6px,
			transparent 6px 15px
		);
		content: '';
		pointer-events: none;
	}
	.filmstrip::after {
		top: auto;
		bottom: 0.4375rem;
	}
	.filmstrip .page {
		padding: 0 3px 0.875rem;
	}
	.number {
		position: absolute;
		bottom: 0;
		left: 0.25rem;
		color: #edbc7a;
		font:
			0.625rem ui-monospace,
			monospace;
	}
	@container pager (aspect-ratio >= 1.25) {
		.filmstrip :global(.scroller) {
			--pager-cols: 2;
		}
	}
	@container pager (aspect-ratio >= 2.1) {
		.filmstrip :global(.scroller) {
			--pager-cols: 3;
		}
	}
	@container pager (aspect-ratio >= 3) {
		.filmstrip :global(.scroller) {
			--pager-cols: 4;
		}
	}
	@container pager (aspect-ratio >= 3.9) {
		.filmstrip :global(.scroller) {
			--pager-cols: 5;
		}
	}
	@container pager (aspect-ratio < 0.8) {
		.filmstrip :global(.scroller) {
			--pager-rows: repeat(auto-fill, minmax(7.5rem, 1fr));
		}
	}
</style>
