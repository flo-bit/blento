<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import Button from '../../components/Button.svelte';
	import BlogEntry from './BlogEntry.svelte';

	type Entry = { href: string; title: string; description?: string; date: string };
	// `data.loaded`: the documents `load` read; in the browser only when the render had none.
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const settings = $derived(data?.settings ?? {});
	const live = useLive(
		host,
		(sources) => loads.publicationList(nodeFor('publicationList', settings, host.did), sources),
		() => !!data?.loaded
	);
	const feed = $derived((data?.loaded ?? live.value) as Entry[] | undefined);
	const canEdit = () => editing || !!host.canEdit?.();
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
