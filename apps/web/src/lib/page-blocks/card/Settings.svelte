<script lang="ts">
	import { Button, Icon, Input, Select, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import { Replace } from '@sketchyicons/svelte';
	import type { SettingsProps } from '../types.ts';
	import { appearance, heights, MAX_HEIGHT, MIN_HEIGHT } from './model.ts';
	import { soloCard } from './solo.ts';

	let { ed, section, options }: SettingsProps = $props();
	const look = $derived(appearance(options));
	const count = $derived(section.children?.length ?? 0);
	const card = $derived(count === 1 ? section.children?.[0] : undefined);
	const boxed = $derived(card && soloCard(ed, card)?.boxed);
	function height(value: string) {
		if (value !== 'custom')
			return ed.setBlock(section, {
				height: value === 'auto' ? undefined : value,
				heightPx: undefined
			});
		// Start from what is on screen, so choosing Custom changes nothing yet.
		const shown = document.querySelector(
			`[data-section="${CSS.escape(section.id)}"] [data-solo]`
		)?.clientHeight;
		const heightPx = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, Math.round(shown || 480)));
		ed.setBlock(section, { height: undefined, heightPx });
	}
</script>

{#if count < 2}
	<Button
		variant="secondary"
		size="sm"
		class="min-w-0 justify-start gap-2"
		onclick={() => ed.pickCard?.(section)}
	>
		{card ? 'Replace item' : 'Choose content'}
		{#if card}<span class="ml-auto truncate font-normal opacity-75">{ed.nameOf(card)}</span>{/if}
		<Icon img={Replace} size={15} class={['shrink-0', !card && 'ml-auto']} />
	</Button>
{/if}
<div class="grid gap-1.5 text-sm font-medium">
	Style
	<ToggleGroup
		aria-label="Style"
		class="grid auto-cols-fr grid-flow-col"
		bind:value={
			() => look.frame,
			(value) => {
				if (value) ed.setBlock(section, { frame: value === 'card' ? undefined : value });
			}
		}
	>
		<ToggleGroupItem value="card" class="px-1 text-xs">Card</ToggleGroupItem>
		<ToggleGroupItem value="clear" class="px-1 text-xs">Transparent</ToggleGroupItem>
		<ToggleGroupItem value="bleed" class="px-1 text-xs">Full bleed</ToggleGroupItem>
	</ToggleGroup>
</div>
<label class="grid gap-1.5 text-sm font-medium">
	Height
	<Select value={look.height ?? 'auto'} onchange={(event) => height(event.currentTarget.value)}>
		<option value="auto">Automatic</option>
		{#each Object.entries(heights) as [value, name] (value)}
			<option {value}>{name}</option>
		{/each}
		<option value="custom">Custom</option>
	</Select>
</label>
{#if look.custom}
	<label class="grid gap-1.5 text-sm font-medium">
		Height in pixels
		<Input
			type="number"
			inputmode="numeric"
			min={MIN_HEIGHT}
			max={MAX_HEIGHT}
			step="10"
			value={look.custom}
			onchange={(event) => {
				const value = Math.round(Number(event.currentTarget.value));
				const heightPx = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, value || look.custom || 0));
				event.currentTarget.value = String(heightPx);
				ed.setBlock(section, { height: undefined, heightPx }, 'height');
			}}
		/>
	</label>
{/if}
{#if look.height && card && !boxed}
	<div class="grid gap-1.5 text-sm font-medium">
		Position
		<ToggleGroup
			aria-label="Position"
			class="grid auto-cols-fr grid-flow-col"
			bind:value={
				() => look.align,
				(value) => {
					if (value) ed.setBlock(section, { align: value === 'center' ? undefined : value });
				}
			}
		>
			<ToggleGroupItem value="start" class="px-1 text-xs">Top</ToggleGroupItem>
			<ToggleGroupItem value="center" class="px-1 text-xs">Middle</ToggleGroupItem>
			<ToggleGroupItem value="end" class="px-1 text-xs">Bottom</ToggleGroupItem>
		</ToggleGroup>
	</div>
{/if}
