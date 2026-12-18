<script lang="ts">
	import { safeSrc } from '../../safe.ts';
	import type { GrainGallery } from './grain.ts';

	// One photo of a gallery as a button that opens the viewer. A photo that fails to load keeps
	// its place and its description, and no longer opens.
	let {
		photo,
		index,
		total,
		open,
		fit = 'cover',
		class: className = ''
	}: {
		photo: GrainGallery['photos'][number];
		index: number;
		total: number;
		open: (index: number, trigger: HTMLElement) => void;
		fit?: 'cover' | 'contain';
		class?: string;
	} = $props();
	const src = $derived(safeSrc(photo.src));
	let failed = $state(false);
</script>

{#if src && !failed}
	<button
		type="button"
		class={['tile focus-visible:outline-2 focus-visible:-outline-offset-4', className]}
		aria-label={`Open photo ${index + 1} of ${total}${photo.alt ? `: ${photo.alt}` : ''}`}
		onclick={(event) => open(index, event.currentTarget)}
	>
		<img
			{src}
			alt={photo.alt}
			loading="lazy"
			draggable="false"
			class={fit === 'contain' ? 'object-contain' : 'object-cover'}
			onerror={() => (failed = true)}
		/>
	</button>
{:else}
	<div class={['tile missing', className]} title={photo.alt}>
		{#if photo.alt}
			<span class="line-clamp-2 wrap-anywhere">{photo.alt}</span>
		{:else}
			<svg
				role="img"
				aria-label="Photo unavailable"
				class="size-5 opacity-60"
				viewBox="0 0 24 24"
				stroke="currentColor"
				stroke-width="1.5"
				fill="none"
				stroke-linecap="round"
				stroke-linejoin="round"
			>
				<path d="M3 3l18 18M8 3h10a3 3 0 0 1 3 3v10M3 8v10a3 3 0 0 0 3 3h10M3 17l5-5 4 4 2-2" />
			</svg>
		{/if}
	</div>
{/if}

<style>
	.tile {
		position: relative;
		display: block;
		min-width: 0;
		min-height: 0;
		overflow: hidden;
		background: color-mix(in srgb, currentColor 8%, transparent);
	}
	button.tile {
		cursor: zoom-in;
		outline-color: white;
	}
	img {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.missing {
		display: grid;
		place-items: center;
		padding: 0.25rem;
		font-size: 0.75rem;
		text-align: center;
	}
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		img {
			transition: scale 180ms ease-out;
		}
		button:hover img {
			scale: 1.025;
		}
	}
	button:active img {
		filter: brightness(0.88);
	}
	button:focus-visible::after {
		content: '';
		position: absolute;
		inset: 2px;
		border: 2px solid white;
		box-shadow: 0 0 0 2px black;
	}
</style>
