<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import LiveStatus from '../LiveStatus.svelte';
	import FeedExample from '../articles/FeedExample.svelte';
	import Articles from '../articles/Articles.svelte';

	type Entry = { href: string; title: string; description?: string; date: string };
	// `data.loaded`: the documents `load` read; in the browser only when the render had none.
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const settings = $derived(data?.settings ?? {});
	const guest = $derived(host.did === 'did:example:atmo-guest');
	const live = useLive(
		host,
		(sources) => loads.publicationList(nodeFor('publicationList', settings, host.did), sources),
		() => guest || !!data?.loaded
	);
	const feed = $derived((data?.loaded ?? live.value) as Entry[] | undefined);
	const canEdit = () => editing || !!host.canEdit?.();
</script>

<div class={['flex h-full flex-col', !feed?.length && !editing && 'p-4', settings.label && 'pt-8']}>
	{#if feed && feed.length > 0}
		<Articles entries={feed} look={settings.look} />
	{:else if editing && (guest || feed)}
		<FeedExample
			kind="blog"
			look={settings.look}
			hint={guest ? 'Choose a publication' : 'No published articles yet'}
		/>
	{:else if feed || guest}
		<div class="m-auto grid gap-2 text-center text-sm">
			No blog posts
			{#if canEdit()}
				<span>
					Write on <a
						class="underline"
						href="https://leaflet.pub"
						target="_blank"
						rel="noopener noreferrer"
					>
						Leaflet
					</a>
					or
					<a class="underline" href="https://pckt.blog" target="_blank" rel="noopener noreferrer">
						Pckt
					</a>
				</span>
			{/if}
		</div>
	{:else}
		<LiveStatus
			pending={live.pending}
			loading="Loading posts…"
			unavailable="Blog posts unavailable"
		/>
	{/if}
</div>
