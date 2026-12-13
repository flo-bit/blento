<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Icon } from '@atmo-dev/kit';
	import { ArrowUpRight } from '@sketchyicons/svelte';
	import { cellStyle } from '#lib/page/safe.ts';
	import { frameStyle } from '#lib/page/image-frame.ts';
	import type { Photo, Preferences } from './media.ts';
	let {
		item,
		prefs,
		open,
		editing = false,
		caption
	}: {
		item: Photo;
		prefs: Preferences;
		open?: () => void;
		editing?: boolean;
		caption?: Snippet;
	} = $props();
	let crop = $derived(frameStyle(item.frame));
</script>

<div class="card-inner picture" class:slide={prefs.layout === 'Slideshow'}>
	{#if item.src}
		<img
			data-photo
			class={['object-cover', crop && 'atmo-framed-image', item.invert && 'dark:invert']}
			style={cellStyle(crop ?? {})}
			src={item.src}
			draggable="false"
			alt={item.alt}
		/>
	{/if}
	{#if caption || (item.caption && prefs.captions)}<span class="caption">
			{#if caption}{@render caption()}{:else}{item.caption}{/if}
		</span>{/if}
	{#if open && prefs.zoom && item.src}
		<button
			type="button"
			class="expand"
			aria-label={`View image fullscreen${item.alt ? `: ${item.alt}` : ''}`}
			onclick={open}
		></button>
	{/if}
	{#if item.href}
		{#if editing}<span class="jump"><Icon img={ArrowUpRight} size={16} /></span>
		{:else}
			<a
				class:whole={!prefs.zoom}
				href={item.href}
				target="_blank"
				rel="noopener noreferrer"
				aria-label={item.alt || item.caption || 'Open link'}
			>
				<span class="jump"><Icon img={ArrowUpRight} size={16} /></span>
			</a>
		{/if}
	{/if}
</div>

<style>
	.picture {
		position: absolute;
		inset: 0;
		border-radius: var(--radius);
		overflow: hidden;
		background: color-mix(in srgb, currentColor 6%, transparent);
	}
	img {
		width: 100%;
		height: 100%;
		display: block;
	}
	.slide img:not(.atmo-framed-image) {
		object-fit: contain;
	}
	.caption {
		position: absolute;
		inset: auto 0 0;
		padding: 2rem 0.85rem 0.75rem;
		color: white;
		font-size: clamp(0.75rem, 2cqw, 0.95rem);
		line-height: 1.35;
		text-shadow: 0 1px 5px #0005;
		background: linear-gradient(transparent, #000a);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.expand,
	.whole {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
	}
	.expand {
		cursor: zoom-in;
	}
	.jump {
		position: absolute;
		right: 8px;
		top: 8px;
		display: grid;
		place-items: center;
		background: #1119;
		color: white;
		width: 34px;
		height: 34px;
		border-radius: 99px;
		backdrop-filter: blur(8px);
	}
	a:hover .jump {
		background: #111c;
	}
	.expand:focus-visible,
	a:focus-visible .jump {
		outline: 2px solid white;
		outline-offset: -4px;
		box-shadow: inset 0 0 0 5px #111;
		border-radius: inherit;
	}
</style>
