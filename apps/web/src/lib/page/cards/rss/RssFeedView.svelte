<script lang="ts">
	import { untrack } from 'svelte';
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import LiveStatus from '../LiveStatus.svelte';
	import { nodeFor } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import FeedExample from '../articles/FeedExample.svelte';
	import Articles from '../articles/Articles.svelte';
	import { normalizeFeedUrl } from './util.ts';

	type RssFeedItem = {
		title: string;
		date: string;
		description?: string;
		href: string;
		image?: string;
	};

	// Render stored entries (including an empty feed) before hydration. Only missing data
	// needs a browser read.
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const settings = $derived(data?.settings ?? {});
	const canEdit = () => editing || !!host.canEdit?.();

	const address = $derived(typeof settings.href === 'string' ? settings.href.trim() : '');
	const feedUrl = $derived(normalizeFeedUrl(address));
	const preloaded = $derived(data?.loaded as RssFeedItem[] | undefined);
	let live = $state<RssFeedItem[] | undefined>();
	const feed = $derived(preloaded ?? live);
	let pending = $state(true);

	$effect(() => {
		live = undefined;
		if (!feedUrl || preloaded) return;
		pending = true;
		let active = true;
		const read = async () => {
			const sources = host.liveSources?.();
			if (sources) return loads.rssFeed(nodeFor('rssFeed', settings, host.did), sources);
		};
		// Only changes of source or loaded data should restart a read, not presentation edits.
		void untrack(read)
			.catch(() => undefined)
			.then((items) => {
				if (!active) return;
				live = items;
				pending = false;
			});
		return () => {
			active = false;
		};
	});
</script>

<div class={['flex h-full flex-col', settings.label && 'pt-8']}>
	{#if editing && !address}
		<FeedExample kind="rss" look={settings.look} hint="Add an RSS or Atom URL" />
	{:else if !feedUrl}
		<div class="flex h-full items-center justify-center p-4 text-center text-sm opacity-75">
			{#if canEdit()}
				{address ? 'Invalid feed URL' : 'Add an RSS feed URL in Source settings.'}
			{:else}
				Feed unavailable
			{/if}
		</div>
	{:else if !feed}
		<LiveStatus {pending} loading="Loading feed…" unavailable="Feed unavailable" />
	{:else if feed.length > 0}
		{#if settings.title && (settings.look ?? 'auto') !== 'feature' && settings.look !== 'magazine'}
			<h3
				class="text-base-900 dark:text-base-50 shrink-0 truncate px-4.5 pt-4 text-lg font-semibold"
			>
				{settings.title}
			</h3>
		{/if}
		<div class="min-h-0 flex-1">
			<Articles
				entries={feed.slice(0, settings.itemCount ?? 5)}
				look={settings.look}
				name={settings.title ? String(settings.title) : undefined}
				summaries={settings.showDescription !== false}
			/>
		</div>
	{:else if editing}
		<FeedExample kind="rss" look={settings.look} hint="No posts in this feed" />
	{:else}
		<div class="m-auto grid gap-2 p-4 text-center text-sm">
			<span>No posts to show</span>
			{#if canEdit()}
				<span>Check the feed URL in Source settings.</span>
			{/if}
		</div>
	{/if}
</div>
