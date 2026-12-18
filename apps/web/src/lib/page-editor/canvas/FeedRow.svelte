<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { CalendarDays, MessageCircle, Newspaper, Rss } from '@sketchyicons/svelte';
	import { feedTitle, type Feed } from '../../page/feed.ts';
	let {
		feed,
		edit,
		guest,
		message,
		grid = false
	}: { feed: Feed; edit: () => void; guest: boolean; message?: string; grid?: boolean } = $props();
	const icons = { blog: Newspaper, events: CalendarDays, posts: MessageCircle, rss: Rss };
</script>

<button
	type="button"
	data-draggable
	class={[
		'group/feed flex w-full cursor-pointer items-center gap-3 rounded-2xl p-4 transition-colors hover:bg-current/5 motion-reduce:transition-none',
		grid
			? 'h-full flex-col justify-center overflow-hidden text-center'
			: 'border border-dashed border-current/25 bg-current/[.025] text-left'
	]}
	onclick={(event) => {
		event.stopPropagation();
		edit();
	}}
>
	<span
		class={[
			'grid size-10 shrink-0 place-items-center rounded-xl bg-current/5',
			grid && '[@container(height<10rem)]:hidden'
		]}
	>
		<Icon img={icons[feed.sources[0].kind]} size={20} />
	</span>
	<span class="grid min-w-0 gap-1">
		<span class="sr-only">Edit source:</span>
		<span class="line-clamp-2 font-semibold">{feedTitle(feed)}</span>
		<span class={['text-sm opacity-70', grid && '[@container(height<8rem)]:hidden']}>
			{message ?? (guest ? 'Your content appears after sign-in.' : 'No entries to show yet.')}
		</span>
		<span class="mt-1 text-sm font-medium group-hover/feed:underline">
			{guest &&
			feed.sources.length === 1 &&
			!feed.sources[0].authorDid &&
			!feed.sources[0].publication &&
			['blog', 'posts'].includes(feed.sources[0].kind)
				? 'Choose account'
				: 'Edit sources'}
		</span>
	</span>
</button>
