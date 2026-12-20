<script lang="ts">
	import CardExample from '../CardExample.svelte';
	import type { FeedSource } from '../../feed.ts';

	let { kind, look, hint }: { kind: FeedSource['kind'] | 'media'; look?: string; hint?: string } =
		$props();
	const cover = $derived(
		['featured', 'feature', 'magazine', 'media', 'poster', 'split'].includes(look ?? '')
	);
	const gallery = $derived(look === 'gallery' || look === 'carousel' || look === 'grid');
</script>

<span
	data-feed-example={kind}
	class="relative flex h-full w-full items-center justify-center overflow-hidden"
>
	<span class="absolute inset-0">
		<CardExample>
			{#if kind === 'media'}
				<img alt="" class="h-full w-full object-cover" src="/home/lisbon.webp" />
			{:else if hint && kind === 'posts'}
				<span class="flex h-full flex-col gap-3 p-4">
					<span class="flex items-center gap-3">
						<span class="size-10 shrink-0 rounded-full bg-current/50"></span>
						<span class="grid flex-1 gap-2">
							<span class="h-2.5 w-2/3 rounded-full bg-current/70"></span><span
								class="h-1.5 w-1/2 rounded-full bg-current/30"
							></span>
						</span>
					</span>
					{#if !cover}<span class="grid gap-2 pt-2">
							<span class="h-2 rounded-full bg-current/40"></span><span
								class="h-2 w-5/6 rounded-full bg-current/40"
							></span>
						</span>{/if}
					{#if look !== 'quote'}<img
							alt=""
							class="min-h-0 flex-1 rounded-lg object-cover"
							src="/home/lisbon.webp"
						/>{/if}
				</span>
			{:else if gallery}
				<span class="flex h-full gap-1">
					<img alt="" class="min-w-0 flex-1 object-cover" src="/home/lisbon.webp" />
					<img alt="" class="min-w-0 flex-1 object-cover" src="/home/corgi.webp" />
					<img alt="" class="min-w-0 flex-1 object-cover" src="/home/leo.webp" />
				</span>
			{:else}
				<span class="flex h-full flex-col gap-5 p-4">
					{#if cover}<img
							alt=""
							class="h-1/2 min-h-10 rounded-lg object-cover"
							src="/home/lisbon.webp"
						/>{/if}
					{#each ['w-2/3', 'w-1/2', 'w-3/4', 'w-3/5'] as width, i (width)}
						<span class="flex items-center gap-3">
							{#if kind === 'posts'}<span class="size-9 shrink-0 rounded-full bg-current/50"></span>
							{:else if kind === 'events'}<span
									class="grid size-10 shrink-0 place-items-center rounded-lg border-t-8 border-current/50 bg-current/10 font-semibold"
								>
									{12 + i * 4}
								</span>{/if}
							<span class="grid flex-1 gap-2">
								<span class={['h-2.5 rounded-full bg-current/70', width]}></span>
								{#if look !== 'headlines'}<span class="h-1.5 w-11/12 rounded-full bg-current/30"
									></span>{/if}
								{#if kind === 'posts' && look !== 'list'}<span
										class="h-1.5 w-3/4 rounded-full bg-current/30"
									></span>{/if}
							</span>
						</span>
					{/each}
				</span>
			{/if}
		</CardExample>
	</span>
	{#if hint}<span
			class="bg-base-50 dark:bg-base-900 text-base-900 dark:text-base-50 relative mx-2 rounded-xl px-3 py-2 text-center text-sm font-medium wrap-anywhere"
		>
			{hint}
		</span>{/if}
</span>
