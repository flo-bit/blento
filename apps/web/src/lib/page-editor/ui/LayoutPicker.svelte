<script lang="ts" module>
	import type { Presentation } from '../../page/feed.ts';
	export const layoutNames: Record<Presentation, string> = {
		stack: 'Feed',
		list: 'List',
		headlines: 'Titles',
		grid: 'Grid',
		featured: 'Featured',
		carousel: 'Carousel',
		gallery: 'Gallery'
	};
</script>

<script lang="ts">
	import { summarize } from '../../page/feed-entry.ts';
	import type { ListEntry } from '../../page/types.ts';
	// Small sketches of each layout, drawn from what the list already shows. Nothing is fetched
	// for them; without entries they fall back to neutral shapes.
	let {
		entries,
		options,
		current,
		onselect
	}: {
		entries?: ListEntry[];
		options: Presentation[];
		current: Presentation;
		onselect: (layout: Presentation) => void;
	} = $props();
	const items = $derived((entries ?? []).slice(0, 6).map(summarize));
	const pictures = $derived(items.flatMap((item) => (item.image ? [item.image] : [])));
	const line = (i: number) => {
		const title = items[i % Math.max(1, items.length)]?.title ?? '';
		return `${title ? 45 + ((title.length * 7) % 50) : 60 + ((i * 23) % 35)}%`;
	};
</script>

{#snippet photo(i: number, cls = '')}
	{@const src = pictures.length ? pictures[i % pictures.length] : undefined}
	{#if src}<img
			{src}
			alt=""
			loading="lazy"
			decoding="async"
			class={['block min-h-0 min-w-0 object-cover', cls]}
		/>{:else}<span class={['bg-accent-500/25 dark:bg-accent-400/25 block min-h-0 min-w-0', cls]}
		></span>{/if}
{/snippet}
{#snippet text(i: number, cls = '')}
	<span class={['block h-[3px] rounded-full bg-current opacity-35', cls]} style:width={line(i)}
	></span>
{/snippet}

<div role="group" aria-label="Layout" class="grid grid-cols-3 gap-1.5">
	{#each options as key (key)}
		<button
			type="button"
			aria-pressed={key === current}
			data-layout-choice={key}
			class="group focus-visible:outline-accent-500 aria-pressed:bg-accent-500/10 aria-pressed:text-accent-700 dark:aria-pressed:text-accent-300 grid min-w-0 cursor-pointer gap-1 rounded-xl p-1 text-xs font-medium hover:bg-current/5 focus-visible:outline-2"
			onclick={() => onselect(key)}
		>
			<span
				aria-hidden="true"
				class="border-base-200 dark:border-base-700 bg-base-50 dark:bg-base-950 text-base-500 dark:text-base-400 group-aria-pressed:border-accent-500 relative block aspect-[4/3] w-full overflow-hidden rounded-lg border p-1.5"
			>
				{#if key === 'stack'}
					<span class="grid h-full content-start gap-1">
						<span class="flex items-center gap-1">
							<span class="size-2 shrink-0 rounded-full bg-current opacity-40"></span>
							{@render text(0, 'w-1/2!')}
						</span>
						{@render text(0)}
						{@render photo(0, 'h-7 w-full rounded-sm')}
						<span class="flex items-center gap-1 pt-0.5">
							<span class="size-2 shrink-0 rounded-full bg-current opacity-40"></span>
							{@render text(1, 'w-1/3!')}
						</span>
					</span>
				{:else if key === 'list'}
					<span class="grid h-full content-start gap-1">
						{#each [0, 1, 2] as i (i)}
							<span class="flex items-center gap-1">
								<span class="grid min-w-0 flex-1 gap-0.5">
									{@render text(i)}{@render text(i + 3, 'opacity-20')}
								</span>
								{@render photo(i, 'size-3.5 shrink-0 rounded-[2px]')}
							</span>
						{/each}
					</span>
				{:else if key === 'headlines'}
					<span class="grid h-full content-start gap-1.5 pt-0.5">
						{#each [0, 1, 2, 3] as i (i)}{@render text(i, 'h-1!')}{/each}
					</span>
				{:else if key === 'grid'}
					<span class="grid h-full grid-cols-2 grid-rows-2 gap-1">
						{#each [0, 1, 2, 3] as i (i)}
							<span class="grid min-h-0 grid-rows-[1fr_auto] gap-0.5">
								{@render photo(i, 'h-full w-full rounded-sm')}{@render text(i)}
							</span>
						{/each}
					</span>
				{:else if key === 'featured'}
					<span class="grid h-full grid-rows-[1fr_auto] gap-1">
						{@render photo(0, 'h-full w-full rounded-sm')}
						<span class="grid grid-cols-3 gap-1">
							{#each [1, 2, 3] as i (i)}{@render photo(i, 'h-3 w-full rounded-[2px]')}{/each}
						</span>
					</span>
				{:else if key === 'carousel'}
					<span class="flex h-full gap-1">
						{#each [0, 1, 2] as i (i)}
							<span class="grid w-[45%] shrink-0 grid-rows-[1fr_auto] gap-0.5">
								{@render photo(i, 'h-full w-full rounded-sm')}{@render text(i)}
							</span>
						{/each}
					</span>
				{:else}
					<span class="grid h-full grid-cols-3 grid-rows-2 gap-0.5">
						{@render photo(0, 'col-span-2 row-span-2 h-full w-full rounded-sm')}
						{@render photo(1, 'h-full w-full rounded-sm')}
						{@render photo(2, 'h-full w-full rounded-sm')}
					</span>
				{/if}
			</span>
			<span class="truncate">{layoutNames[key]}</span>
		</button>
	{/each}
</div>
