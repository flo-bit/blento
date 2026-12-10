<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';

	// `data.loaded`: what `load` returned (`{ feed }`). Read in the browser only when the render
	// had none (`live`), as before.
	let { data }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const BlueskyPost = host.post;
	const settings = $derived(data?.settings ?? {});
	const live = useLive(
		host,
		(sources) => loads.latestPost(nodeFor('latestPost', settings, host.did), sources),
		() => !!data?.loaded
	);
	const feed = $derived(((data?.loaded ?? live.value) as { feed?: any[] } | undefined)?.feed);
</script>

<div class="flex h-full flex-col justify-center-safe overflow-y-scroll p-4">
	{#if feed?.[0]?.post}
		<div class={[settings.label ? 'pt-8' : '']}>
			<BlueskyPost showLogo feedViewPost={feed?.[0].post}></BlueskyPost>
		</div>
		<div class="h-4 w-full"></div>
	{:else}
		Your latest bluesky post will appear here.
	{/if}
</div>
