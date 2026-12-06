<script lang="ts">
	import { onMount } from 'svelte';
	import type { ContentComponentProps } from '../../types';
	import { CardDefinitionsByType } from '../..';
	import {
		getAdditionalUserData,
		getDidContext,
		getHandleContext
	} from '#lib/website/data/context.ts';
	import Badge from '#lib/components/site/Badge.svelte';
	import Button from '#lib/components/site/Button.svelte';

	let { item }: ContentComponentProps = $props();

	const data = getAdditionalUserData();
	// svelte-ignore state_referenced_locally
	let collections = $state(data[item.cardType] as string[]);

	let did = getDidContext();
	let handle = getHandleContext();

	onMount(async () => {
		if (!collections) {
			collections = (await CardDefinitionsByType[item.cardType]?.loadData?.([], {
				did,
				handle
			})) as string[];

			data[item.cardType] = collections;
		}
	});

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
				<Button target="_blank" href={getLink(collection)} size="sm">{collection}</Button>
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
