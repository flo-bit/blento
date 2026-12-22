<script lang="ts">
	import { onDestroy } from 'svelte';
	import { channelFeed, channelVideos, type ChannelLayout } from '#lib/page/youtube-channel.ts';
	import type { Feed } from '#lib/page/feed.ts';
	import ActionRow from './ActionRow.svelte';

	let {
		channel,
		action,
		grouped = false,
		onfeed
	}: {
		action?: string;
		grouped?: boolean;
		channel: { handle: string } | { id: string };
		onfeed: (feed: Feed) => void;
	} = $props();
	let busy = $state(false);
	let failed = $state(false);
	const controller = new AbortController();
	onDestroy(() => controller.abort());
	async function choose(layout: ChannelLayout) {
		if (busy) return;
		let id: string;
		if ('id' in channel) id = channel.id;
		else {
			busy = true;
			failed = false;
			try {
				const response = await fetch(
					`/api/youtube-channel?handle=${encodeURIComponent(channel.handle)}`,
					{
						headers: { 'x-atmo-discovery': 'youtube' },
						signal: AbortSignal.any([controller.signal, AbortSignal.timeout(9000)])
					}
				);
				if (!response.ok) throw new Error();
				const data = await response.json();
				if (typeof data.id !== 'string' || !channelFeed(data.id)) throw new Error();
				id = data.id;
			} catch {
				failed = true;
				return;
			} finally {
				busy = false;
			}
		}
		if (!controller.signal.aborted) onfeed(channelVideos(id, layout));
	}
</script>

<p class="text-base-500 text-sm" role="status">
	{busy ? 'Finding channel…' : 'Updates automatically. Videos open on YouTube.'}
</p>
<div class="grid gap-1" aria-busy={busy}>
	{#if action}<ActionRow label={action} onclick={() => choose('grid')} />{:else}
		{#if grouped}
			<ActionRow label="Recent videos" hint="6 videos" onclick={() => choose('grid')} />
		{:else}
			<ActionRow label="Grid" hint="6 videos" onclick={() => choose('grid')} />
			<ActionRow label="Carousel" hint="6 videos" onclick={() => choose('carousel')} />
		{/if}
		<ActionRow label="Latest video" hint="1 video" onclick={() => choose('latest')} />
	{/if}
</div>
{#if failed}<p class="text-sm" role="alert">
		Couldn’t find this channel. Paste a channel URL starting with youtube.com/channel/UC instead.
	</p>{/if}
