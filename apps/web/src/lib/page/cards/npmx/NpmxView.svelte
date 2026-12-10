<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { getPageHost, type CardData } from '../../context.ts';
	import { safeHref, safeSrc } from '../../safe.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import RelativeTime from '../../components/RelativeTime.svelte';

	// `data.loaded`: what `load` read; in the browser only when the render had none.
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const did = host.did;
	const settings = $derived(data?.settings ?? {});
	const live = useLive(
		host,
		(sources) => loads.recordList(nodeFor('npmxLikes', settings, did), sources),
		() => !!data?.loaded
	);
	interface NpmxLike {
		uri: string;
		value: {
			subjectRef: string;
			createdAt: string;
		};
	}

	const feed = $derived((data?.loaded ?? live.value) as NpmxLike[] | undefined);

	function getPackageName(like: NpmxLike): string {
		return like.value.subjectRef.split('/package/')[1] ?? like.value.subjectRef;
	}
</script>

{#snippet likeItem(like: NpmxLike)}
	<div class="flex w-full items-center gap-3">
		<div
			class="text-accent-500 accent:text-accent-950 flex size-8 shrink-0 items-center justify-center"
		>
			<svg
				xmlns="http://www.w3.org/2000/svg"
				fill="none"
				viewBox="0 0 24 24"
				stroke-width="1.5"
				stroke="currentColor"
				class="size-5"
			>
				<path
					stroke-linecap="round"
					stroke-linejoin="round"
					d="m21 7.5-9-5.25L3 7.5m18 0-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9"
				/>
			</svg>
		</div>
		<div class="min-w-0 flex-1">
			<div class="inline-flex w-full max-w-full items-baseline justify-between gap-2">
				<div
					class="text-accent-500 accent:text-accent-950 min-w-0 flex-1 shrink truncate text-sm font-semibold"
				>
					{getPackageName(like)}
				</div>
				{#if like.value.createdAt}
					<div class="text-base-500 dark:text-base-400 accent:text-white/60 shrink-0 text-xs">
						<RelativeTime date={new Date(like.value.createdAt)} locale="en-US" /> ago
					</div>
				{/if}
			</div>
		</div>
	</div>
{/snippet}

<div class="z-10 flex h-full w-full flex-col gap-3 overflow-y-scroll p-4">
	{#if feed && feed.length > 0}
		{#each feed as like (like.uri)}
			<a
				href={safeHref(`https://npmx.dev/package/${getPackageName(like)}`)}
				target="_blank"
				rel="noopener noreferrer"
				class="w-full"
			>
				{@render likeItem(like)}
			</a>
		{/each}
	{:else if feed}
		<div
			class="text-base-500 dark:text-base-400 accent:text-white/60 flex h-full items-center justify-center text-center text-sm"
		>
			No liked packages found.
		</div>
	{:else}
		<div
			class="text-base-500 dark:text-base-400 accent:text-white/60 flex h-full items-center justify-center text-center text-sm"
		>
			Loading likes...
		</div>
	{/if}
</div>
