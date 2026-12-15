<script lang="ts">
	import { prefersReducedMotion } from 'svelte/motion';
	import type { Item } from '#lib/types.ts';
	import { getAdditionalUserData } from '#lib/website/data/context.ts';
	import { emojiToNotoAnimatedWebp } from '.';

	let { item }: { item: Item } = $props();

	const data = getAdditionalUserData();
	// svelte-ignore state_referenced_locally
	let record = $state(data[item.cardType] as any);

	let mode = $derived(item.cardData?.mode ?? 'emoji');
	// Emoji mode: use cardData. Statusphere mode: use latest record from PDS.
	let emoji = $derived(mode === 'statusphere' ? record?.value?.status : item.cardData?.emoji);
	let animated = $derived(typeof emoji === 'string' ? emojiToNotoAnimatedWebp(emoji) : undefined);
	let failed = $state<string>();
</script>

<div class="flex h-full w-full items-center justify-center p-4">
	{#if animated && failed !== animated && !prefersReducedMotion.current}
		<img
			src={animated}
			onerror={() => (failed = animated)}
			alt={emoji}
			class="h-full max-h-40 w-full object-contain"
		/>
	{:else if emoji}
		<div class="text-9xl">
			{emoji}
		</div>
	{:else}
		No status yet
	{/if}
</div>
