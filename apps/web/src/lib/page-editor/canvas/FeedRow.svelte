<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { Rss } from '@sketchyicons/svelte';
	import type { Feed } from '../../page/feed.ts';
	let { feed, edit }: { feed: Feed; edit: () => void } = $props();
	const labels = { events: 'Events', posts: 'Bluesky posts', blog: 'Blog posts', rss: 'RSS' };
	const names = $derived(feed.sources.map((s) => labels[s.kind]));
</script>

<button
	type="button"
	class="group/feed flex w-full cursor-pointer items-center gap-4 rounded-2xl border border-dashed border-current/25 bg-current/[.025] p-5 text-left transition-colors hover:bg-current/5"
	onclick={(event) => {
		event.stopPropagation();
		edit();
	}}
>
	<span
		class="bg-accent-100 text-accent-700 dark:bg-accent-950 dark:text-accent-300 grid size-11 shrink-0 place-items-center rounded-xl"
	>
		<Icon img={Rss} size={22} />
	</span>
	<span class="grid gap-1">
		<span class="font-semibold">{[...new Set(names)].join(' · ')}</span>
		<span class="text-sm opacity-70">
			{names.length > 1
				? `${names.length} sources · ${feed.count} newest`
				: 'Updates automatically after publishing.'}
		</span>
		<span class="mt-1 text-sm font-medium group-hover/feed:underline">Edit feed</span>
	</span>
</button>
