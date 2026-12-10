<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import Badge from '../../components/Badge.svelte';
	import Button from '../../components/Button.svelte';
	import { getPageHost, type CardData } from '../../context.ts';
	import { safeHref } from '../../safe.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';

	// `data.loaded`: the collections `load` read; in the browser only when the render had none.
	let { data }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const did = host.did;
	const settings = $derived(data?.settings ?? {});
	const live = useLive(
		host,
		(sources) => loads.atprotocollections(nodeFor('atprotocollections', settings, did), sources),
		() => !!data?.loaded
	);
	const collections = $derived((data?.loaded ?? live.value) as string[] | undefined);

	function getLink(collection: string) {
		const split = collection.split('.');
		return `https://pdsls.dev/at://${did}#collections:${split[1]}.${split[0]}`;
	}
</script>

<div class="h-full overflow-y-scroll py-4">
	<div class="mb-4 inline-flex w-full items-center justify-between px-4 font-semibold">
		<span>My AT Protocol Collections</span>

		{#if collections}
			<Badge size="md" class="accent:text-accent-950">{collections.length}</Badge>
		{/if}
	</div>
	{#if collections && collections.length > 0}
		<div class="flex w-full flex-wrap gap-2 overflow-x-hidden overflow-y-scroll px-4">
			{#each collections as collection (collection)}
				<Button target="_blank" href={safeHref(getLink(collection))} size="sm">{collection}</Button>
			{/each}
		</div>
	{:else if collections}
		<div
			class="text-base-500 dark:text-base-400 accent:text-white/60 flex h-full items-center justify-center text-center text-sm"
		>
			No collections found.
		</div>
	{:else}
		<div
			class="text-base-500 dark:text-base-400 accent:text-white/60 flex h-full items-center justify-center text-center text-sm"
		>
			Loading collections...
		</div>
	{/if}
</div>
