<script lang="ts">
	import { Button, Icon, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import { ChevronDown } from '@sketchyicons/svelte';
	import type { LookChoice } from '#lib/page/look.ts';
	import { buttonLook } from '#lib/page/cards/button/looks.ts';
	import ButtonAction from '#lib/page/cards/button/ButtonAction.svelte';
	import LookGlyph from './LookGlyph.svelte';
	let {
		choices,
		current,
		onchange
	}: { choices: readonly LookChoice[]; current: string; onchange: (id: string) => void } = $props();
	let open = $state(false);
	const selected = $derived(choices.find((choice) => choice.id === current));
</script>

{#snippet sample(choice: LookChoice)}
	{@const look = buttonLook(choice.id)}
	{#if look}
		<span class="mini" data-card-palette aria-hidden="true">
			<ButtonAction {look} size="preview" label={choice.name} />
		</span>
	{:else}
		<span class="flex min-w-0 flex-col items-center text-xs">
			<LookGlyph glyph={choice.glyph} />{choice.name}
		</span>
	{/if}
{/snippet}
<div class="grid min-w-0 gap-2">
	<Button
		variant="secondary"
		class="h-12 w-full justify-between"
		aria-expanded={open}
		aria-label={`Look: ${selected?.name ?? 'Inherited'}`}
		onclick={() => (open = !open)}
	>
		Look
		{#if selected}<span class="w-28">{@render sample(selected)}</span>{:else}<span class="text-xs">
				Inherited
			</span>{/if}
		<Icon img={ChevronDown} size={16} class={open ? 'rotate-180' : ''} />
	</Button>
	{#if open}
		<ToggleGroup
			aria-label="Look"
			class="grid w-full grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-1 p-1"
			bind:value={
				() => current,
				(value) => {
					if (value && current !== value) onchange(value);
				}
			}
		>
			{#each choices as choice (choice.id)}
				<ToggleGroupItem
					value={choice.id}
					aria-label={choice.name}
					title={choice.name}
					class="h-12 min-w-0 px-1"
				>
					{@render sample(choice)}
				</ToggleGroupItem>
			{/each}
		</ToggleGroup>
	{/if}
</div>

<style>
	.mini {
		--ink: var(--theme-text);
		--paper: var(--theme-page-bg);
		--pop: var(--theme-card-accent-bg);
		--on: var(--theme-card-accent-text);
		--tone: var(--theme-card-link);
		display: flex;
		align-items: center;
		justify-content: center;
		zoom: 0.6;
		width: 100%;
		height: 100%;
		pointer-events: none;
	}
</style>
