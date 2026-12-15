<script lang="ts">
	import EmbedGate from '../EmbedGate.svelte';
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import type { CardData } from '../../context.ts';
	import { frameSrc, segment } from '../../embeds.ts';

	let { data, editing: isEditing }: CardViewProps<CardData> = $props();
	const settings = $derived(data?.settings ?? {});
	const src = $derived(
		frameSrc(
			`https://embed.music.apple.com/${segment(settings.appleMusicStorefront)}/${segment(settings.appleMusicType)}/${segment(settings.appleMusicId)}`,
			'apple-music-embed'
		)
	);
</script>

{#if settings?.appleMusicType && settings?.appleMusicId && settings?.appleMusicStorefront}
	{#key src}<EmbedGate provider="Apple Music" editing={isEditing}>
			<div class="absolute inset-0 p-2">
				<iframe
					class={['h-full w-full rounded-2xl', isEditing && 'pointer-events-none']}
					{src}
					sandbox="allow-forms allow-popups allow-same-origin allow-scripts allow-storage-access-by-user-activation allow-top-navigation-by-user-activation"
					loading="lazy"
					title="Apple Music {settings.appleMusicType}"
				></iframe>
			</div>
		</EmbedGate>{/key}
{:else}
	<div class="flex h-full items-center justify-center p-4 text-center opacity-50">
		Missing Apple Music data
	</div>
{/if}
