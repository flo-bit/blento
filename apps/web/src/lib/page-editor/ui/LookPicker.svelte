<script lang="ts">
	import { tick } from 'svelte';
	import { Button, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import type { LookChoice } from '#lib/page/look.ts';
	import LookGlyph from './LookGlyph.svelte';
	import ButtonLookPicker from './ButtonLookPicker.svelte';

	let {
		cardType,
		choices,
		value,
		inherited,
		reset,
		promote,
		onchange
	}: {
		cardType: string;
		choices: readonly LookChoice[];
		/** The stored choice. Undefined follows `inherited`, which is drawn as the selection. */
		value: unknown;
		inherited?: string;
		/** Names the action that clears `value`. Without it there is nothing to go back to. */
		reset?: string;
		promote?: { label: string; run: () => void };
		onchange: (id?: string) => void;
	} = $props();
	let root = $state<HTMLElement>();
	const shown = $derived(choices.find((choice) => choice.id === (value ?? inherited))?.id ?? '');
	// Choosing the inherited look again pins it to this card: the group reports that as ''.
	function choose(picked: string) {
		const id = picked || shown;
		if (id && id !== value && choices.some((choice) => choice.id === id)) onchange(id);
	}
	// These buttons leave once used. Keep the keyboard on the picker instead of the page.
	async function leave(run: () => void) {
		run();
		await tick();
		root?.querySelector<HTMLElement>('[aria-expanded], [data-state=on], [role=radio]')?.focus();
	}
</script>

<div bind:this={root} class="grid min-w-0 gap-1.5">
	<div class="flex min-h-8.5 min-w-0 items-center gap-1">
		<span class="mr-auto text-sm font-medium">Look</span>
		{#if promote}
			<Button size="sm" variant="ghost" onclick={() => leave(promote.run)}>{promote.label}</Button>
		{/if}
		{#if reset && value !== undefined}
			<Button size="sm" variant="ghost" onclick={() => leave(() => onchange(undefined))}>
				{reset}
			</Button>
		{/if}
	</div>
	{#if cardType === 'button'}
		<ButtonLookPicker {choices} current={shown} onchange={choose} />
	{:else}
		<ToggleGroup
			aria-label="Look"
			class="grid w-full grid-cols-[repeat(auto-fit,minmax(4.25rem,1fr))] gap-0 p-1"
			bind:value={() => shown, choose}
		>
			{#each choices as choice (choice.id)}
				<ToggleGroupItem
					value={choice.id}
					class="flex min-h-13 min-w-0 flex-col items-center justify-center gap-1 px-0.5 py-1.5 text-[.6875rem] leading-tight font-medium"
				>
					<LookGlyph glyph={choice.glyph} />
					<span class="max-w-full text-center text-balance">{choice.name}</span>
				</ToggleGroupItem>
			{/each}
		</ToggleGroup>
	{/if}
</div>
