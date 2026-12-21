<script lang="ts">
	import { Button } from '@atmo-dev/kit';
	import {
		layoutsFor,
		validateFeed,
		feedView,
		postCarousel,
		writingFeed,
		type Feed,
		type Presentation
	} from '../../page/feed.ts';
	import type { LiveResult } from '../live.ts';
	import List from '../../atmo/view/List.svelte';
	import LayoutPicker from './LayoutPicker.svelte';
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
	{#if onchange}<LayoutPicker
			entries={result?.entries}
			options={layoutsFor(feed.sources)}
			current={feed.presentation ?? 'stack'}
			onselect={onchange}
		/>{/if}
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
						writing={writingFeed(feed)}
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
