<script lang="ts">
	import type { Leaf } from '#lib/page/types.ts';
	import { getPageHost } from '#lib/page/context.ts';
	import { cellStyle, safeHref } from '#lib/page/safe.ts';
	import { frameStyle } from '#lib/page/image-frame.ts';
	import { photo } from './media.ts';
	let {
		leaf,
		copy = false,
		editing = false
	}: { leaf: Leaf; copy?: boolean; editing?: boolean } = $props();
	const host = getPageHost();
	let entry = $derived(photo(leaf, host));
	let data = $derived(leaf.item.cardData ?? {});
	let label = $derived(String(data.text || data.title || data.domain || data.href || ''));
	let href = $derived(safeHref(data.href));
</script>

{#snippet content()}
	{#if entry.src && (leaf.item.cardType === 'image' || leaf.body.kind === 'image')}
		{@const crop = frameStyle(entry.frame)}
		<span class="card-inner logo">
			<img
				class={[
					'object-cover',
					!entry.ratio && !crop && 'natural',
					entry.invert && 'dark:invert',
					crop && 'atmo-framed-image'
				]}
				style={cellStyle({ ...crop, 'aspect-ratio': entry.ratio || undefined })}
				src={entry.src}
				alt={entry.alt}
				draggable="false"
			/>
		</span>
	{:else}<span>{label}</span>{/if}
{/snippet}
{#if href && !editing}
	<a
		{href}
		tabindex={copy ? -1 : undefined}
		target="_blank"
		rel="noopener noreferrer"
		aria-label={entry.alt || label || 'Open link'}
	>
		{@render content()}
	</a>
{:else}{@render content()}{/if}

<style>
	img {
		display: block;
		width: auto;
		max-width: 12em;
		height: 2.4em;
	}
	.logo {
		border-radius: 0;
		overflow: hidden;
	}
	img.natural {
		object-fit: contain;
	}
	a {
		display: block;
		color: inherit;
		text-underline-offset: 0.2em;
	}
	a:hover {
		text-decoration: underline;
	}
	span {
		display: block;
		max-width: 42em;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	/* The static belt is a native horizontal scroller: expose all of each title. */
	@media (prefers-reduced-motion: reduce) {
		span:not(.logo) {
			max-width: none;
		}
	}
</style>
