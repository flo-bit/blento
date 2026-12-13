<script lang="ts">
	import type { ViewProps } from '../views.ts';
	import { getPageHost } from '../../context.ts';
	import { safeHref, safeSrc, cellStyle } from '../../safe.ts';
	import { grainAddress, grainMessage, type GrainGallery } from './grain.ts';
	let { data }: ViewProps = $props();
	const host = getPageHost();
	const gallery = $derived(data?.loaded as GrainGallery | undefined);
	const address = $derived(grainAddress(data?.settings.galleryUri));
	const message = $derived(grainMessage(gallery, data?.settings.guestPreview === true));
</script>

<div class="flex h-full w-full flex-col gap-2 overflow-auto p-3">
	{#if gallery?.photos.length}
		<div class="columns-2 gap-1.5 @md/card:columns-3">
			{#each gallery.photos as photo, i (i)}
				{@const src = safeSrc(photo.src)}
				<button
					type="button"
					class="mb-1.5 block w-full break-inside-avoid overflow-hidden rounded-lg"
					aria-label={photo.alt || `Open photo ${i + 1}`}
					onclick={() => src && host.openImage?.(src)}
				>
					<img
						class="w-full object-cover"
						src={safeSrc(photo.src)}
						alt={photo.alt}
						loading="lazy"
						style={cellStyle({ 'aspect-ratio': photo.ratio })}
					/>
				</button>
			{/each}
		</div>
	{/if}
	{#if message}
		<div class="m-auto grid gap-1 text-center text-sm">
			{message}
			{#if address}<a class="underline" href={safeHref(address.href)}>View on Grain</a>{/if}
		</div>
	{/if}
</div>
