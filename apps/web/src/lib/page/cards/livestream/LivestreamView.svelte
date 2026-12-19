<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import type { CardData } from '../../context.ts';
	import { safeEmbedSrc } from '../../embeds.ts';
	import MediaExample from '../music/MediaExample.svelte';

	let { data, editing }: CardViewProps<CardData> = $props();
	const settings = $derived(data?.settings ?? {});
	const src = $derived(safeEmbedSrc(settings.embed || settings.href, { hosts: ['stream.place'] }));
	let requested = $state<string>();
</script>

{#if editing && !settings.embed && !settings.href}
	<MediaExample layout="stream" message="Add a stream.place link" />
{:else if !src}
	<div class="grid h-full place-items-center text-sm">Stream unavailable</div>
{:else if editing}
	<div class="grid h-full place-items-center text-sm font-medium">stream.place</div>
{:else if requested === src}
	<iframe
		{src}
		sandbox="allow-scripts allow-same-origin"
		referrerpolicy="no-referrer"
		class="absolute inset-0 h-full w-full"
		title="stream.place livestream"
	></iframe>
{:else}
	<button
		type="button"
		class="size-full cursor-pointer text-sm font-medium focus-visible:outline-2 focus-visible:-outline-offset-4"
		onclick={() => (requested = src)}
	>
		Load stream.place player
	</button>
{/if}
