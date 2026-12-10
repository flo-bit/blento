<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import type { CardData } from '../../context.ts';
	import { safeEmbedSrc } from '../../embeds.ts';

	let { data }: CardViewProps<CardData> = $props();
	const settings = $derived(data?.settings ?? {});
	const src = $derived(safeEmbedSrc(settings.embed || settings.href, { hosts: ['stream.place'] }));
</script>

{#if src}
	<iframe
		{src}
		sandbox="allow-scripts allow-same-origin"
		referrerpolicy="no-referrer"
		class="absolute inset-0 h-full w-full"
		title=""
	></iframe>
{:else}
	<div class="p-4">Invalid domain</div>
{/if}
