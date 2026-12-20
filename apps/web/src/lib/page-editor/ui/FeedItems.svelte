<script lang="ts">
	// The current items of a feed (articles, RSS), each addable on its own as a Link.
	import { Button } from '@atmo-dev/kit';
	import type { Feed } from '../../page/feed.ts';
	import type { ListEntry } from '../../page/types.ts';
	import ActionRow from './ActionRow.svelte';
	import Skeleton from './Skeleton.svelte';
	type Item = Extract<ListEntry, { kind: 'link' }>;
	let {
		feed,
		owner,
		label,
		empty,
		onpick
	}: {
		feed: Feed;
		owner?: string;
		label: string;
		empty: string;
		onpick: (entry: Item) => void;
	} = $props();
	let items = $state.raw<Item[]>();
	let failed = $state(false);
	let retry = $state(0);
	const key = $derived(JSON.stringify(feed));
	$effect(() => {
		const request = JSON.parse(key) as Feed,
			did = owner;
		void retry;
		items = undefined;
		failed = false;
		const controller = new AbortController();
		const timer = setTimeout(async () => {
			try {
				const { preview } = await import('../live.ts');
				if (controller.signal.aborted) return;
				const result = await preview(request, did, controller.signal);
				if (controller.signal.aborted) return;
				const links = result.entries.flatMap((entry) =>
					entry.kind === 'link' && !entry.internal ? [entry] : []
				);
				items = links;
				failed = result.state === 'failed' && !links.length;
			} catch {
				if (!controller.signal.aborted) failed = true;
			}
		}, 300);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	});
	const day = (value?: string) => {
		const date = value ? new Date(value) : undefined;
		return date && !isNaN(date.getTime())
			? date.toLocaleDateString(undefined, { dateStyle: 'medium' })
			: undefined;
	};
</script>

<div class="grid gap-0.5">
	<p class="text-base-500 px-2 text-xs">{label}</p>
	{#if failed}<p role="alert" class="px-2 text-sm">
			Couldn’t load items. <Button variant="ghost" size="sm" onclick={() => retry++}>Retry</Button>
		</p>
	{:else if !items}<Skeleton rows={3} label="Loading items" />
	{:else}
		{#each items as entry (entry.href)}
			<ActionRow
				label={entry.title}
				hint={day(entry.date)}
				lines={2}
				onclick={() => onpick(entry)}
			/>
		{:else}<p role="status" class="px-2 text-sm">{empty}</p>{/each}
	{/if}
</div>
