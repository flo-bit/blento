<script lang="ts">
	import { Button, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import type { LookChoice } from '#lib/page/look.ts';
	import LookGlyph from './LookGlyph.svelte';
	import ButtonLookPicker from './ButtonLookPicker.svelte';

	let {
		cardType,
		choices,
		value,
		inherit,
		onchange
	}: {
		cardType: string;
		choices: readonly LookChoice[];
		value: unknown;
		inherit?: string;
		onchange: (id?: string) => void;
	} = $props();
	const current = $derived(choices.find((choice) => choice.id === value)?.id ?? '');
	function choose(id: string) {
		if (id && id !== current && choices.some((choice) => choice.id === id)) onchange(id);
	}
</script>

<div class="grid min-w-0 gap-1.5">
	{#if inherit}
		<Button
			size="sm"
			variant={value === undefined ? 'secondary' : 'ghost'}
			aria-pressed={value === undefined}
			onclick={() => value !== undefined && onchange(undefined)}
		>
			{inherit}
		</Button>
	{/if}
	{#if cardType === 'button'}
		<ButtonLookPicker {choices} {current} onchange={choose} />
	{:else}
		<ToggleGroup
			aria-label="{cardType} look"
			class="grid w-full grid-cols-[repeat(auto-fit,minmax(4.25rem,1fr))] gap-0 p-1"
			bind:value={() => current, choose}
		>
			{#each choices as choice (choice.id)}
				<ToggleGroupItem
					value={choice.id}
					title={choice.name}
					class="flex h-13 min-w-0 flex-col items-center justify-center gap-1 px-0 text-[.6875rem] font-medium"
				>
					<LookGlyph glyph={choice.glyph} />
					<span class="max-w-full truncate px-1">{choice.name}</span>
				</ToggleGroupItem>
			{/each}
		</ToggleGroup>
	{/if}
</div>
