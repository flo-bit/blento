<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import type { CardData } from '../../context.ts';
	import { safeSrc } from '../../safe.ts';
	import MediaExample from '../music/MediaExample.svelte';

	let { data, editing }: CardViewProps<CardData> = $props();
	const settings = $derived(data?.settings ?? {});
	const src = $derived(safeSrc(settings.url));
	let failed = $state<string>();
</script>

<div class="relative h-full w-full overflow-hidden">
	{#key src}
		{#if src && failed !== src}
			<video
				class="absolute inset-0 h-full w-full object-cover"
				{src}
				aria-label={settings.alt || 'GIF'}
				autoplay={!editing}
				loop
				muted
				playsinline
				onerror={() => (failed = src)}
			></video>
		{:else if editing && !settings.url}
			<MediaExample layout="photo" message="Choose a GIF" />
		{:else}
			<div class="grid h-full place-items-center text-sm">GIF unavailable</div>
		{/if}
	{/key}
</div>
