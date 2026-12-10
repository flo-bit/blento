<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';

	// `data.loaded`: the post view `load` read; in the browser only when the render had none.
	let { data }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const BlueskyPost = host.post;
	const settings = $derived(data?.settings ?? {});
	const live = useLive(
		host,
		(sources) => loads.blueskyPost(nodeFor('blueskyPost', settings, host.did), sources),
		() => !!data?.loaded || !settings.uri
	);
	const post = $derived(data?.loaded ?? live.value);
</script>

<div class="flex h-full flex-col justify-center-safe overflow-y-scroll p-4">
	{#if post}
		<div class={[settings.label ? 'pt-8' : '']}>
			<BlueskyPost showLogo feedViewPost={post}></BlueskyPost>
		</div>
		<div class="h-4 w-full"></div>
	{:else}
		<p class="text-base-600 dark:text-base-400 text-center">A bluesky post will appear here</p>
	{/if}
</div>
