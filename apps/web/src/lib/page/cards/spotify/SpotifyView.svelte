<script lang="ts">
	import MediaExample from '../music/MediaExample.svelte';
	import EmbedGate from '../EmbedGate.svelte';
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import type { CardData } from '../../context.ts';
	import { frameSrc, segment } from '../../embeds.ts';

	let { data, editing: isEditing }: CardViewProps<CardData> = $props();
	const settings = $derived(data?.settings ?? {});
	const src = $derived(
		frameSrc(
			`https://open.spotify.com/embed/${segment(settings.spotifyType)}/${segment(settings.spotifyId)}?utm_source=generator&theme=0`,
			'spotify-list-embed'
		)
	);
</script>

{#if settings?.spotifyType && settings?.spotifyId}
	{#key src}<EmbedGate provider="Spotify" editing={isEditing}>
			<div class="absolute inset-0 p-2">
				<iframe
					class={['h-full w-full rounded-2xl', isEditing && 'pointer-events-none']}
					{src}
					frameborder="0"
					allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
					loading="lazy"
					title="Spotify {settings.spotifyType}"
				></iframe>
			</div>
		</EmbedGate>{/key}
{:else if isEditing && !settings.spotifyId && !settings.href}
	<MediaExample message="Add a Spotify link" />
{:else}
	<div class="flex h-full items-center justify-center p-4 text-center text-sm">
		Spotify unavailable
	</div>
{/if}
