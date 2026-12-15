<script lang="ts">
	import { Button, Icon, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import { ChevronDown } from '@sketchyicons/svelte';
	import type { LookChoice } from '#lib/page/look.ts';
	import { buttonLook } from '#lib/page/cards/button/looks.ts';
	import ButtonAction from '#lib/page/cards/button/ButtonAction.svelte';
	let {
		choices,
		current,
		onchange
	}: { choices: readonly LookChoice[]; current: string; onchange: (id: string) => void } = $props();
	let open = $state(false);
	const selected = $derived(choices.find((choice) => choice.id === current));
</script>

<!-- Every choice is drawn on the page's own background, so it reads in any theme. -->
{#snippet sample(choice: LookChoice)}
	{@const look = buttonLook(choice.id)}
	<span class="mini" data-card-palette aria-hidden="true">
		<span class="scale">
			{#if look}
				<ButtonAction {look} size="preview" label={choice.name} />
			{:else}
				<span class="legacy" data-legacy={choice.id}>{choice.name}</span>
			{/if}
		</span>
	</span>
{/snippet}
<div class="grid min-w-0 gap-2">
	<Button
		variant="secondary"
		class="h-12 w-full justify-between gap-2 py-1 pr-3 pl-1"
		aria-expanded={open}
		aria-label={`Look: ${selected?.name ?? 'None'}`}
		onclick={() => (open = !open)}
	>
		<span class="h-full min-w-0 flex-1">
			{#if selected}{@render sample(selected)}{/if}
		</span>
		<Icon img={ChevronDown} size={16} class={open ? 'rotate-180' : ''} />
	</Button>
	{#if open}
		<ToggleGroup
			aria-label="Look"
			class="grid w-full grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-1 p-1"
			bind:value={() => current, onchange}
		>
			{#each choices as choice (choice.id)}
				<ToggleGroupItem
					value={choice.id}
					aria-label={choice.name}
					title={choice.name}
					class="data-[state=on]:outline-accent-500 h-12 min-w-0 p-1 data-[state=on]:outline-2"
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
		width: 100%;
		height: 100%;
		overflow: hidden;
		border-radius: 0.5rem;
		background: var(--paper);
		color: var(--ink);
		pointer-events: none;
	}
	.scale {
		display: flex;
		zoom: 0.6;
	}
	/* Auto and the three styles older pages saved, drawn as ButtonLabel draws them. */
	.legacy {
		padding: 0.55em 0.9em;
		border-radius: var(--theme-button-radius, 1rem);
		font-family: var(--theme-font-heading, inherit);
		font-size: 1rem;
		font-weight: var(--theme-heading-weight, 600);
		line-height: 1.18;
		white-space: nowrap;
	}
	[data-legacy='auto'] {
		border: var(--theme-button-border-width, 0) solid var(--theme-button-border, transparent);
		background: var(--theme-button-bg);
		color: var(--theme-button-text);
	}
	[data-legacy='filled'] {
		background: var(--ink);
		color: var(--paper);
	}
	[data-legacy='outline'] {
		box-shadow: inset 0 0 0 1.5px currentColor;
	}
	[data-legacy='minimal'] {
		padding-inline: 0;
	}
</style>
