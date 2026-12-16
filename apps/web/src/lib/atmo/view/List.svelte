<script lang="ts">
	import { safeHttpUrl, safeLinkHref } from '@atmo-dev/kit/urls';
	import { BlueskyPost } from '#lib/components/bluesky-post/index.ts';
	import type { ListEntry } from '#lib/page/types.ts';

	let { entries, view }: { entries: ListEntry[]; view?: 'card' | 'compact' } = $props();

	const day = (value: string | undefined) => {
		const date = value ? new Date(value) : undefined;
		return date && !isNaN(date.getTime()) ? date : undefined;
	};
</script>

{#if entries.length === 0}
	<p class="text-base-500 dark:text-base-400 text-sm">Nothing here yet.</p>
{:else}
	<div class={['flex flex-col', view === 'compact' ? 'gap-4' : 'gap-8']}>
		{#each entries as entry, index (index)}
			{#if entry.kind === 'post'}
				<BlueskyPost showAvatar compact showLogo={entry.showLogo} feedViewPost={entry.post} />
			{:else}
				{@const date = day(entry.date)}
				<article
					class={[
						'group/article relative isolate flex flex-col',
						view === 'card' && 'bg-base-200/50 dark:bg-base-950/50 rounded-card px-5 py-4'
					]}
				>
					{#if date}
						<time
							datetime={date.toISOString()}
							class="text-base-500 accent:text-accent-950 text-xs"
						>
							{date.toLocaleDateString('en-us', {
								year: 'numeric',
								month: 'short',
								day: 'numeric'
							})}
						</time>
					{/if}
					<div
						class={[
							'text-base-900 dark:text-base-50 leading-6 font-semibold',
							view === 'compact' ? 'text-base' : 'text-lg',
							// As before for a list without a view hint: published pages stay as they are.
							view === 'compact' ? date && 'mt-0.5' : view === 'card' ? date && 'mt-2' : 'mt-2'
						]}
					>
						<a
							href={entry.internal ? safeLinkHref(entry.href) : safeHttpUrl(entry.href)}
							target={entry.internal ? undefined : '_blank'}
							rel={entry.internal ? undefined : 'noopener noreferrer'}
						>
							<span class="absolute inset-0"></span>
							{entry.title}
						</a>
						<div
							class="bg-base-200/30 accent:bg-accent-200/20 dark:bg-base-800/30 absolute -inset-2 -z-10 scale-95 rounded-2xl opacity-0 transition-all duration-150 group-hover/article:scale-100 group-hover/article:opacity-100"
						></div>
					</div>
					{#if entry.description}
						<p class="text-base-600 dark:text-base-400 accent:text-base-800 mt-2 text-sm leading-6">
							{entry.description}
						</p>
					{/if}
				</article>
			{/if}
		{/each}
	</div>
{/if}
