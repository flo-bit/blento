<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { CalendarDays, Images, Newspaper, Rss } from '@sketchyicons/svelte';
	import { siBluesky } from 'simple-icons';
	import type { FeedSource } from '../../page/feed.ts';
	// An app's mark. Several overlap, like avatars, for a list that mixes apps.
	let { kinds, size = 14 }: { kinds: (FeedSource['kind'] | 'grain')[]; size?: number } = $props();
	const icons = { blog: Newspaper, events: CalendarDays, rss: Rss, grain: Images };
	const shown = $derived(kinds.slice(0, 3));
</script>

<span aria-hidden="true" class="flex shrink-0 items-center">
	{#each shown as kind, i (kind)}
		<span
			class={[
				'grid shrink-0 place-items-center rounded-full',
				shown.length > 1 &&
					'bg-base-50 dark:bg-base-900 ring-base-50 dark:ring-base-900 p-0.5 ring-1 not-first:-ml-1.5',
				i > 0 && 'relative'
			]}
			style:z-index={shown.length - i}
		>
			{#if kind === 'posts'}<svg
					viewBox="0 0 24 24"
					width={size}
					height={size}
					class="fill-[#1185fe]"
				>
					<path d={siBluesky.path} />
				</svg>
			{:else}<Icon img={icons[kind]} {size} />{/if}
		</span>
	{/each}
</span>
