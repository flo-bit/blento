<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { onMount } from 'svelte';
	import { getPageHost, type CardData } from '../../context.ts';
	import { safeHref, safeSrc } from '../../safe.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import { activeStatus, type BufoStatusData } from './status.ts';

	// `data.loaded`: the recent statuses `load` read; in the browser only when the render had none.
	let { data }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const did = host.did;
	const settings = $derived(data?.settings ?? {});
	const live = useLive(
		host,
		(sources) => loads.bufoStatus(nodeFor('bufoStatus', settings, did), sources),
		() => data?.loaded !== undefined
	);
	const statuses = $derived((data?.loaded ?? live.value) as BufoStatusData | undefined);
	// Which status is active is decided when the card is shown, not when the page was rendered:
	// until then it shows its loading state.
	let now = $state<number | undefined>(undefined);
	let loaded = $derived(statuses !== undefined && now !== undefined);
	const status = $derived(now === undefined ? null : activeStatus(statuses, now));

	onMount(() => {
		// eslint-disable-next-line no-restricted-properties -- after mount, in the browser
		now = Date.now();
	});

	const isCustom = $derived(status?.emoji?.startsWith('custom:') ?? false);
	const emojiName = $derived(isCustom ? status!.emoji.slice('custom:'.length) : null);
	const statusUrl = $derived(
		status ? `https://status.zzstoatzz.io/status/${did}/${status.rkey}` : null
	);

	function onImgError(e: Event) {
		const img = e.currentTarget as HTMLImageElement;
		if (!img.src.endsWith('.gif')) {
			img.src = `https://all-the.bufo.zone/${emojiName}.gif`;
		}
	}
</script>

<div class="relative flex h-full w-full flex-col items-center justify-center gap-2 p-3 text-center">
	<a
		href={statusUrl ? safeHref(statusUrl) : 'https://status.zzstoatzz.io'}
		target="_blank"
		rel="noopener noreferrer"
		class="flex flex-col items-center justify-center gap-2"
	>
		{#if status}
			{#if emojiName}
				<img
					src={safeSrc(`https://all-the.bufo.zone/${emojiName}.png`)}
					alt={emojiName}
					onerror={onImgError}
					class="max-h-16 w-auto object-contain"
				/>
			{:else}
				<span class="text-5xl leading-none">{status.emoji}</span>
			{/if}
			{#if status.text}
				<p class="line-clamp-2 text-sm font-medium opacity-80">{status.text}</p>
			{/if}
		{:else if loaded}
			<span class="text-sm opacity-40">No active status</span>
		{:else}
			<span class="text-sm opacity-40">Loading…</span>
		{/if}
	</a>
	<a
		href="https://status.zzstoatzz.io"
		target="_blank"
		rel="noopener noreferrer"
		class="absolute right-2 bottom-1.5 text-[10px] opacity-30 hover:opacity-60"
	>
		powered by status.zzstoatzz.io
	</a>
</div>
