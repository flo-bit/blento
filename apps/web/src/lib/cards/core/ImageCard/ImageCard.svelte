<script lang="ts">
	import { safeLinkHref } from '@atmo-dev/kit/urls';
	import { getDidContext } from '#lib/website/data/context.ts';
	import type { ContentComponentProps } from '../../types';
	import { qrOverlay } from '#lib/components/qr/qrOverlay.svelte.ts';
	import { getImage } from '#lib/helpers/images.ts';
	import { openImageViewer } from '#lib/components/image-viewer/imageViewer.svelte.ts';

	let { item = $bindable(), isEditing }: ContentComponentProps = $props();

	const did = getDidContext();

	let src = $derived(getImage(item.cardData, did, 'image'));
	let clickable = $derived(!item.cardData.href && !isEditing && !!src);
</script>

{#key src}
	{#if clickable}
		<button
			type="button"
			class="absolute inset-0 h-full w-full cursor-zoom-in"
			onclick={() => src && openImageViewer(src)}
			aria-label="View image fullscreen"
		>
			<img
				class="absolute inset-0 h-full w-full object-cover opacity-100 transition-transform duration-300 ease-in-out group-hover/card:scale-101"
				{src}
				alt=""
			/>
		</button>
	{:else}
		<img
			class={[
				'absolute inset-0 h-full w-full object-cover opacity-100 transition-transform duration-300 ease-in-out',
				item.cardData.href ? 'group-hover/card:scale-101' : ''
			]}
			{src}
			alt=""
		/>
	{/if}
{/key}
{#if item.cardData.href && !isEditing}
	<a
		href={safeLinkHref(item.cardData.href)}
		class="absolute inset-0 z-50 h-full w-full"
		target="_blank"
		rel="noopener noreferrer"
		use:qrOverlay={{ context: { title: item.cardData.hrefText ?? 'Learn more' } }}
	>
		<span class="sr-only">
			{item.cardData.hrefText ?? 'Learn more'}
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
