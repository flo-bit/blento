<script lang="ts">
	import { onMount } from 'svelte';
	import { upcomingFeed } from '#lib/page/feed-events.ts';
	import type { FeedEvents, ListEntry } from '#lib/page/types.ts';
	import List from './List.svelte';

	let {
		entries,
		events,
		view
	}: {
		entries: ListEntry[];
		events: FeedEvents;
		view?: 'compact' | 'card' | import('#lib/page/feed.ts').Presentation;
	} = $props();
	let now = $state<number>();
	onMount(() => {
		const update = () => (now = Date.now());
		update();
		const timer = setInterval(update, 60_000);
		return () => clearInterval(timer);
	});
</script>

{#if now === undefined && !entries.length}
	<p class="text-sm opacity-70">Upcoming events</p>
{:else}
	<List entries={now === undefined ? entries : upcomingFeed(entries, events, now)} {view} />
{/if}
