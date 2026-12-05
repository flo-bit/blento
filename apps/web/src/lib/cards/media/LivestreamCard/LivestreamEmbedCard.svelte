<script lang="ts">
	import { safeEmbedSrc } from '#lib/helpers/embeds.ts';
	import type { ContentComponentProps } from '../../types';

	let { item }: ContentComponentProps = $props();

	const src = $derived(
		safeEmbedSrc(item.cardData.embed || item.cardData.href, { hosts: ['stream.place'] })
	);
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
