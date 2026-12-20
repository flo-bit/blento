<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, noAction, type CardData } from '../../context.ts';
	import { cellStyle, imageSrc, safeHref } from '../../safe.ts';
	import MediaExample from '../music/MediaExample.svelte';
	import { frameStyle } from '../../image-frame.ts';

	let { data, editing: isEditing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const qrOverlay = host.qr ?? noAction;
	const settings = $derived(data?.settings ?? {});

	let src = $derived(imageSrc(settings.image, host));
	let alt = $derived(String(settings.alt ?? ''));
	let clickable = $derived(!settings.href && !isEditing && !!src);
	let crop = $derived(frameStyle(settings.imageFrame));
</script>

{#snippet photo()}
	<img
		class={[
			'absolute inset-0 h-full w-full object-cover opacity-100',
			crop && 'atmo-framed-image',
			!crop &&
				(clickable || (!isEditing && settings.href)) &&
				'motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover/card:scale-101'
		]}
		style={cellStyle(crop ?? {})}
		{src}
		{alt}
	/>
{/snippet}

{#key src}
	{#if !src && isEditing && !settings.image}
		<MediaExample layout="photo" message="Choose an image" />
	{:else if !src}
		<div class="grid h-full place-items-center text-sm">Image unavailable</div>
	{:else if clickable}
		<button
			type="button"
			class="absolute inset-0 h-full w-full cursor-zoom-in"
			onclick={() => src && host.openImage?.(src)}
			aria-label={alt ? `View image fullscreen: ${alt}` : 'View image fullscreen'}
		>
			{@render photo()}
		</button>
	{:else}
		{@render photo()}
	{/if}
{/key}
{#if settings.href && !isEditing}
	<a
		href={safeHref(settings.href)}
		class="absolute inset-0 z-50 h-full w-full"
		target="_blank"
		rel="noopener noreferrer"
		use:qrOverlay={{ context: { title: settings.hrefText ?? 'Learn more' } }}
	>
		<span class="sr-only">
			{settings.hrefText || alt || 'Learn more'}
		</span>

		<div
			class="bg-base-800/30 border-base-900/30 absolute top-2 right-2 rounded-full border p-1 text-white opacity-50 backdrop-blur-lg group-focus-within:opacity-100 group-hover:opacity-100"
		>
			<svg
				xmlns="http://www.w3.org/2000/svg"
				fill="none"
				viewBox="0 0 24 24"
				stroke-width="2.5"
				stroke="currentColor"
				class="size-4"
			>
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					d="m4.5 19.5 15-15m0 0H8.25m11.25 0v11.25"
				/>
			</svg>
		</div>
	</a>
{/if}
