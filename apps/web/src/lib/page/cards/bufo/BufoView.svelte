<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { onMount } from 'svelte';
	import { getPageHost, type CardData } from '../../context.ts';
	import { safeHref, safeSrc } from '../../safe.ts';
	import { nodeFor, useLive } from '../live.svelte.ts';
	import * as loads from '../loads.ts';
	import AppExample from '../apps/AppExample.svelte';
	import { activeStatus, type BufoStatusData } from './status.ts';

	// `data.loaded`: the recent statuses `load` read; in the browser only when the render had none.
	let { data, editing }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const did = host.did;
	const guest = did === 'did:example:atmo-guest';
	const settings = $derived(data?.settings ?? {});
	const live = useLive(
		host,
		(sources) => loads.bufoStatus(nodeFor('bufoStatus', settings, did), sources),
		() => guest || data?.loaded !== undefined
	);
	const statuses = $derived((data?.loaded ?? live.value) as BufoStatusData | undefined);
	// Which status is active is decided when the card is shown, not when the page was rendered:
	// until then it shows its loading state.
	let now = $state<number | undefined>(undefined);
	const loaded = $derived((statuses !== undefined || guest) && now !== undefined);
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

<div class="bufo flex h-full w-full flex-col items-center text-center">
	{#if status}
		<a
			href={safeHref(statusUrl)}
			target="_blank"
			rel="noopener noreferrer"
			class="active flex min-h-0 w-full flex-1 flex-col items-center justify-center gap-1 px-2 pt-1 hover:underline focus-visible:-outline-offset-2"
		>
			{#if emojiName}
				<img
					src={safeSrc(`https://all-the.bufo.zone/${emojiName}.png`)}
					alt={emojiName}
					onerror={onImgError}
					class="min-h-0 max-w-full object-contain"
					style:max-height={status.text ? 'min(42cqh, 5rem)' : 'min(68cqh, 6rem)'}
				/>
			{:else}
				<span class="text-[min(42cqmin,4rem)] leading-none">{status.emoji}</span>
			{/if}
			{#if status.text}
				<p class="line-clamp-2 max-w-full text-sm font-medium wrap-anywhere">{status.text}</p>
			{/if}
		</a>
	{:else if editing && ((guest && !statuses) || loaded)}
		<div class="min-h-0 w-full flex-1">
			<AppExample hint="Set a Bufo status">
				<div class="absolute inset-0 grid place-items-center text-[min(48cqmin,5rem)] leading-none">
					🐸
				</div>
			</AppExample>
		</div>
	{:else}
		<span class="grid flex-1 place-items-center text-sm opacity-80" role="status">
			{loaded
				? 'No active status'
				: live.pending || now === undefined
					? 'Loading…'
					: 'Status unavailable'}
		</span>
	{/if}
	<a
		href="https://status.zzstoatzz.io"
		target="_blank"
		rel="noopener noreferrer"
		class="inline-flex min-h-6 max-w-full items-center px-1 text-[11px] opacity-75 hover:underline hover:opacity-100 focus-visible:-outline-offset-2"
		class:pointer-events-auto={editing && !status && loaded}
		onpointerdown={(event) => editing && event.stopPropagation()}
		onclick={(event) => editing && event.stopPropagation()}
	>
		<span class="truncate">status.zzstoatzz.io</span>
	</a>
</div>

<style>
	.bufo {
		container-type: size;
	}
	@container (height < 116px) {
		.active {
			flex-direction: row;
		}
		.active img {
			max-width: 40%;
		}
		.active p {
			font-size: 0.75rem;
		}
	}
</style>
