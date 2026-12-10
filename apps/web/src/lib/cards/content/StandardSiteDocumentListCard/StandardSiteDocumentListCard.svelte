<script lang="ts">
	import {
		getAdditionalUserData,
		getCanEdit,
		getDidContext,
		getHandleContext
	} from '#lib/website/data/context.ts';
	import { onMount } from 'svelte';
	import { CardDefinitionsByType } from '../..';
	import type { ContentComponentProps } from '../../types';
	import BlogEntry from '#lib/page/cards/publication-list/BlogEntry.svelte';
	import Button from '#lib/page/components/Button.svelte';

	let { item }: ContentComponentProps = $props();

	const data = getAdditionalUserData();
	// svelte-ignore state_referenced_locally
	let feed = $state(data[item.cardType] as any);

	let did = getDidContext();
	let handle = getHandleContext();

	let canEdit = getCanEdit();

	onMount(async () => {
		if (!feed) {
			feed = (await CardDefinitionsByType[item.cardType]?.loadData?.([item], {
				did,
				handle
			})) as any;

			data[item.cardType] = feed;
		}
	});
</script>

<div class="flex h-full flex-col gap-10 overflow-y-scroll p-8">
	{#if feed && feed.length > 0}
		{#each feed as document (document.href)}
			<BlogEntry {...document} />
		{/each}
	{:else if feed}
		<div class="z-50 flex h-full flex-col items-center justify-center gap-4 text-center text-sm">
			<span class="text-lg font-semibold">No blog posts found.</span>

			{#if canEdit()}
				<span>
					Create some for example on <Button
						href="https://leaflet.pub"
						target="_blank"
						rel="noopener noreferrer"
						class=""
					>
						Leaflet
					</Button>
					or
					<Button href="https://pckt.blog" target="_blank" rel="noopener noreferrer" class="">
						Pckt
					</Button>
				</span>
			{/if}
		</div>
	{:else}
		<div
			class="text-base-500 dark:text-base-400 accent:text-white/60 flex h-full items-center justify-center text-center text-sm"
		>
			Loading blog posts...
		</div>
	{/if}
</div>
