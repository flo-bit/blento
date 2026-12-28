<script lang="ts">
	import { Button, Input } from '@atmo-dev/kit';
	import { untrack } from 'svelte';
	import { elementOf } from '../registry.ts';
	import type { IntegrationChoice } from '../integrations.ts';
	import Skeleton from './Skeleton.svelte';

	let {
		owner,
		initial,
		onchoose
	}: {
		owner?: string;
		initial: string;
		onchoose: (choice: IntegrationChoice) => void;
	} = $props();
	const element = elementOf('sembleCollection')!;
	let input = $state(untrack(() => initial));
	let error = $state(false);
	let choices = $state.raw<{ name: string; key: string }[]>();
	let unavailable = $state(false);
	$effect(() => {
		const did = owner;
		choices = undefined;
		unavailable = false;
		if (!did) return;
		const request = new AbortController();
		void import('../live.ts')
			.then((live) => live.collections(did, request.signal))
			.then((items) => {
				if (!request.signal.aborted && owner === did) choices = items;
			})
			.catch(() => {
				if (!request.signal.aborted && owner === did) unavailable = true;
			});
		return () => request.abort();
	});
	function submit() {
		const url = input.trim();
		const settings = URL.canParse(url) && element.type.create?.fromUrl?.(new URL(url));
		if (!settings) error = true;
		else onchoose({ kind: 'card', element, settings: settings as Record<string, unknown> });
	}
</script>

<div class="flex min-w-0 items-center gap-2">
	<Input
		aria-label="Collection URL"
		placeholder="Paste a Semble collection link"
		type="text"
		inputmode="url"
		autocapitalize="off"
		autocomplete="off"
		spellcheck={false}
		data-autofocus
		class="min-w-0 flex-1 max-md:text-base"
		bind:value={input}
		oninput={() => (error = false)}
		onkeydown={(e) => {
			if (e.key === 'Enter' && !e.isComposing) {
				e.preventDefault();
				submit();
			}
		}}
	/>
	<Button
		type="button"
		onclick={submit}
		size="sm"
		variant="secondary"
		class="min-h-11"
		disabled={!input.trim()}
	>
		Add
	</Button>
</div>
{#if error}<p role="alert" class="px-2 text-sm">Enter a Semble collection link.</p>{/if}
{#if owner && !input.trim()}
	{#if unavailable}<p role="status" class="px-2 text-sm">Collections unavailable</p>
	{:else if !choices}<Skeleton rows={2} label="Loading collections" />
	{:else if !choices.length}<p role="status" class="px-2 text-sm">No collections yet</p>
	{:else}
		<div class="grid min-w-0 gap-0.5">
			<p class="text-base-500 px-2 text-xs">Your collections</p>
			{#each choices as item (item.key)}
				<Button
					type="button"
					class="min-h-11 min-w-0 justify-start"
					variant="ghost"
					onclick={() =>
						onchoose({
							kind: 'card',
							element,
							settings: {
								handle: owner,
								collectionRkey: item.key,
								href: `https://semble.so/profile/${owner}/collections/${item.key}`
							}
						})}
				>
					<span class="truncate">{item.name}</span>
				</Button>
			{/each}
		</div>
	{/if}
{/if}
