<script lang="ts">
	import RelativeTime from '#lib/components/site/RelativeTime.svelte';
	import type { HomePost } from './post';

	// `eager`: the picture is above the fold (the page's largest element on a phone).
	let { post, eager = false }: { post: HomePost; eager?: boolean } = $props();
</script>

<div class="flex h-full flex-col gap-3 overflow-hidden p-4 pt-12">
	<div class="flex items-center gap-2.5">
		{#if post.avatar}
			<img
				src={post.avatar}
				alt=""
				width="36"
				height="36"
				loading="lazy"
				class="size-9 shrink-0 rounded-full object-cover"
			/>
		{/if}
		<div class="min-w-0 text-sm leading-tight">
			<div class="truncate font-semibold">{post.name}</div>
			<div class="text-base-600 dark:text-base-400 truncate">
				@{post.handle}{#if post.createdAt}
					· <RelativeTime date={new Date(post.createdAt)} locale="en" />
				{/if}
			</div>
		</div>
	</div>
	<p class="line-clamp-6 shrink-0 text-base leading-snug whitespace-pre-line">{post.text}</p>
	{#if post.image}
		<img
			src={post.image}
			alt={post.imageAlt}
			width="640"
			height="360"
			loading={eager ? 'eager' : 'lazy'}
			fetchpriority={eager ? 'high' : 'auto'}
			class="border-base-300 dark:border-base-800 min-h-0 w-full flex-1 rounded-2xl border object-cover"
		/>
	{/if}
	<a
		href={post.href}
		target="_blank"
		rel="noopener noreferrer"
		class="text-accent-700 dark:text-accent-400 focus-visible:outline-accent-700 dark:focus-visible:outline-accent-300 mt-auto w-fit shrink-0 rounded text-sm font-medium hover:underline focus-visible:outline-2 focus-visible:outline-offset-2"
	>
		♥ {post.likes} · Open on Bluesky
	</a>
</div>
