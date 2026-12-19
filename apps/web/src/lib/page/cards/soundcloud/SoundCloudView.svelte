<script lang="ts">
	import MediaExample from '../music/MediaExample.svelte';
	import EmbedGate from '../EmbedGate.svelte';
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import type { CardData } from '../../context.ts';
	import { frameSrc } from '../../embeds.ts';

	let { data, editing: isEditing }: CardViewProps<CardData> = $props();
	const settings = $derived(data?.settings ?? {});
	let src = $derived(
		frameSrc(
			settings?.href
				? `https://w.soundcloud.com/player/?url=${encodeURIComponent(
						settings.href
					)}&color=%23ff5500&auto_play=false&hide_related=false&show_comments=false&show_user=true&show_reposts=false&show_teaser=false&visual=true`
				: null,
			'soundcloud-embed'
		) ?? null
	);
</script>

{#if src}
	{#key src}<EmbedGate provider="SoundCloud" editing={isEditing}>
			<div class="absolute inset-0 p-2">
				<iframe
					class={['h-full w-full rounded-2xl', isEditing && 'pointer-events-none']}
					{src}
					frameborder="0"
					allow="autoplay"
					loading="lazy"
					scrolling="no"
					title="SoundCloud player"
				></iframe>
			</div>
		</EmbedGate>{/key}
{:else if isEditing && !settings.href}
	<MediaExample message="Add a SoundCloud link" />
{:else}
	<div class="flex h-full items-center justify-center p-4 text-center text-sm">
		SoundCloud unavailable
	</div>
{/if}
