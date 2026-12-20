<script lang="ts">
	import type { ViewProps } from '../views.ts';
	import { safeHref } from '../../safe.ts';
	import MediaExample from '../music/MediaExample.svelte';
	import Gallery from './Gallery.svelte';
	import { grainAddress, grainMessage, type GrainGallery } from './grain.ts';
	let { data, editing }: ViewProps = $props();
	const gallery = $derived(data?.loaded as GrainGallery | undefined);
	const address = $derived(grainAddress(data?.settings.galleryUri));
	const message = $derived(grainMessage(gallery, data?.settings.guestPreview === true));
</script>

{#if gallery?.photos.length}
	<Gallery {gallery} look={data?.settings.look} />
{:else if editing && !gallery && !data?.settings.galleryUri && !data?.settings.href}
	<MediaExample layout="gallery" message="Choose a Grain gallery" />
{:else if message}
	<div class="flex h-full w-full p-3">
		<div class="m-auto grid gap-1 text-center text-sm">
			{message}
			{#if address && !editing}<a class="underline" href={safeHref(address.href)}>
					View on Grain
				</a>{/if}
		</div>
	</div>
{/if}
