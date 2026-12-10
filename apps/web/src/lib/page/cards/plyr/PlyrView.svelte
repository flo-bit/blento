<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import type { CardData } from '../../context.ts';
	import { safeEmbedSrc } from '../../embeds.ts';

	let { data, editing: isEditing }: CardViewProps<CardData> = $props();
	const settings = $derived(data?.settings ?? {});
	const src = $derived(safeEmbedSrc(settings?.href, { hosts: ['plyr.fm'], pathPrefix: '/embed/' }));
</script>

{#if src}
	<div class="absolute inset-0 p-2">
		<iframe
			class={['h-full w-full rounded-2xl', isEditing && 'pointer-events-none']}
			{src}
			frameborder="0"
			allow="autoplay; encrypted-media"
			loading="lazy"
			title="Plyr.fm"
		></iframe>
	</div>
{:else}
	<div class="flex h-full items-center justify-center p-4 text-center opacity-50">
		Missing Plyr.fm URL
	</div>
{/if}
