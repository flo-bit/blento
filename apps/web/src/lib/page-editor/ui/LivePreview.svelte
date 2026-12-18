<script lang="ts">
	import { Button } from '@atmo-dev/kit';
	import {
		gallerySources,
		validateFeed,
		feedView,
		postCarousel,
		type Feed,
		type Presentation
	} from '../../page/feed.ts';
	import type { LiveResult } from '../live.ts';
	import List from '../../atmo/view/List.svelte';
	let {
		feed,
		binding,
		owner,
		onchange
	}: {
		feed: Feed;
		binding?: 'card' | 'compact';
		owner?: string;
		onchange?: (layout: Presentation) => void;
	} = $props();
	const options = [
		{ key: 'stack', name: 'List' },
		{ key: 'headlines', name: 'Titles' },
		{ key: 'grid', name: 'Grid' },
		{ key: 'gallery', name: 'Gallery' },
		{ key: 'carousel', name: 'Carousel' }
	] as const;
	let result = $state.raw<LiveResult>();
	let retry = $state(0);
	const request = $derived.by(() => {
		try {
			const { sources, count } = validateFeed(feed);
			return JSON.stringify({ sources, count });
		} catch {
			return '';
		}
	});
	$effect(() => {
		const key = request,
			did = owner,
			compact = binding === 'compact';
		void retry;
		result = undefined;
		if (!key) return;
		const controller = new AbortController();
		const timer = setTimeout(async () => {
			try {
				const { preview } = await import('../live.ts');
				const next = await preview(JSON.parse(key), did, controller.signal, compact);
				if (!controller.signal.aborted) result = next;
			} catch {
				if (!controller.signal.aborted) result = { entries: [], state: 'failed' };
			}
		}, 400);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	});
	const kind = $derived(feed.sources[0].kind);
	const carousel = $derived(postCarousel(feed, owner));
</script>

<div class="grid min-w-0 gap-3 md:sticky md:top-0">
	{#if onchange}<div class="flex gap-1" role="group" aria-label="Layout">
			{#each options.filter((option) => (option.key !== 'headlines' || !feed.sources.some((s) => s.kind === 'posts')) && (option.key !== 'gallery' || gallerySources(feed.sources))) as option (option.key)}
				<Button
					type="button"
					class="aria-pressed:ring-accent-500 h-auto min-w-0 flex-1 flex-col gap-1 px-1 py-2 text-xs aria-pressed:ring-1"
					variant={(feed.presentation ?? 'stack') === option.key ? 'secondary' : 'ghost'}
					aria-pressed={(feed.presentation ?? 'stack') === option.key}
					onclick={() => onchange?.(option.key)}
				>
					<svg
						aria-hidden="true"
						viewBox="0 0 64 34"
						class="h-8 w-full max-w-16"
						fill="currentColor"
					>
						{#if option.key === 'stack'}{#each [1, 13, 25] as y (y)}<rect
									x="3"
									{y}
									width="10"
									height="8"
									rx="2"
									class="fill-accent-500"
								/><rect x="17" {y} width="40" height="3" rx="1" opacity=".7" /><rect
									x="17"
									y={y + 5}
									width="24"
									height="2.5"
									rx="1"
									opacity=".3"
								/>{/each}
						{:else if option.key === 'headlines'}{#each [1, 10, 19, 28] as y, i (y)}<rect
									x="3"
									{y}
									width={i % 2 ? 40 : 55}
									height="4"
									rx="2"
									opacity=".65"
								/>{/each}
						{:else if option.key === 'grid' || option.key === 'gallery'}{#each [0, 1, 2, 3] as i (i)}<rect
									x={3 + (i % 2) * 31}
									y={1 + Math.floor(i / 2) * 18}
									width="27"
									height="14"
									rx="3"
									class={i === 0 ? 'fill-accent-500' : 'opacity-25'}
								/>{/each}
						{:else}{#each [0, 1, 2] as i (i)}<rect
									x={3 + i * 26}
									y="2"
									width="22"
									height="30"
									rx="3"
									class={i === 0 ? 'fill-accent-500' : 'opacity-25'}
								/>{/each}{/if}
					</svg>{option.name}
				</Button>
			{/each}
		</div>{/if}
	<div
		class={[
			'bg-base-100 dark:bg-base-950 relative grid max-h-[34dvh] min-h-32 min-w-0 items-center overflow-auto rounded-xl md:max-h-[48dvh] md:min-h-56',
			carousel && result?.entries.length ? 'h-[min(34dvh,18rem)] md:h-[min(48dvh,21rem)]' : 'p-4'
		]}
		aria-label="Preview"
		role="region"
	>
		{#if result?.entries.length}
			{#key feed.presentation}<div
					class={['min-w-0', carousel && 'h-full min-h-0']}
					{@attach (root) => {
						if (carousel) return;
						root.querySelectorAll<HTMLElement>('a,button').forEach((el) => (el.inert = true));
					}}
				>
					<List
						entries={result.entries}
						view={feedView(feed.presentation, binding)}
						{carousel}
						fill
					/>
				</div>{/key}
		{:else}
			<div
				class="text-base-600 dark:text-base-400 grid justify-items-center gap-1 text-center text-sm"
				role="status"
			>
				{#if !request}Complete the source to see a preview.
				{:else if !result}Loading preview…
				{:else if result.state === 'owner'}{kind === 'events'
						? 'Your public events appear after sign-in.'
						: 'Choose an account to preview, or sign in to show your own.'}
				{:else if result.state === 'failed'}Preview unavailable.<Button
						size="sm"
						variant="ghost"
						type="button"
						onclick={() => retry++}
					>
						Retry
					</Button>
				{:else if kind === 'events'}No upcoming events.
				{:else if kind === 'blog'}No published articles found.
				{:else}No entries found.{/if}
			</div>
		{/if}
	</div>
	{#if result?.entries.length && result.state !== 'ready'}<p role="status" class="text-sm">
			{result.state === 'partial'
				? 'Your own content appears after sign-in.'
				: 'Some sources are unavailable.'}
		</p>{/if}
</div>
