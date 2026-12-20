<script lang="ts">
	import MediaExample from '../music/MediaExample.svelte';
	import EmbedGate from '../EmbedGate.svelte';
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import type { CardData } from '../../context.ts';
	import { frameSrc } from '../../embeds.ts';
	import { bandcampPlayerUri, isBandcampUrl } from './shared.ts';

	let { data, editing: isEditing }: CardViewProps<CardData> = $props();
	const settings = $derived(data?.settings ?? {});
	const src = $derived(
		frameSrc(
			isBandcampUrl(settings?.href) ? bandcampPlayerUri(settings.href) : null,
			'bandcamp-embed'
		) ?? null
	);
</script>

{#if src}
	{#key src}<EmbedGate provider="Bandcamp" editing={isEditing}>
			<div class="absolute inset-0 p-2">
				<iframe
					class={['h-full w-full rounded-2xl', isEditing && 'pointer-events-none']}
					{src}
					frameborder="0"
					allow="autoplay"
					loading="lazy"
					seamless
					title="Bandcamp player"
				></iframe>
			</div>
		</EmbedGate>{/key}
{:else if isEditing && !settings.href}
	<MediaExample message="Add a Bandcamp link" />
{:else}
	<div class="flex h-full items-center justify-center p-4 text-center text-sm">
		Bandcamp unavailable
	</div>
{/if}
