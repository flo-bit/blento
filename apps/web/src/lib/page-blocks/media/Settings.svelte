<script lang="ts">
	import { Select, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import { SettingsToggle } from '#lib/cards/_settings/index.ts';
	import type { SettingsProps } from '../types.ts';
	import { preferences, layouts, shapes, sizes, speeds } from './media.ts';
	let { ed, section, kind, options }: SettingsProps = $props();
	let prefs = $derived(preferences(options));
	let rail = $derived(kind === 'carousel' || ['Filmstrip', 'Slideshow'].includes(prefs.layout));
	function set(key: string, value: unknown) {
		ed.setBlock(section, { [key]: value });
	}
</script>

{#snippet select(key: keyof typeof prefs, label: string, values: readonly string[])}
	<label class="grid gap-1.5 text-sm font-medium">
		{label}
		<Select
			value={String(prefs[key])}
			onchange={(e) =>
				set(key, key === 'columns' ? Number(e.currentTarget.value) : e.currentTarget.value)}
		>
			{#each values as value (value)}<option {value}>{value}</option>{/each}
		</Select>
	</label>
{/snippet}
{#snippet toggle(key: keyof typeof prefs, label: string)}
	<SettingsToggle
		{label}
		checked={prefs[key] === true}
		onCheckedChange={(value) => set(key, value)}
	/>
{/snippet}
{#if kind === 'gallery'}
	{@render select('layout', 'Layout', layouts)}
	{#if !rail}{@render select('columns', 'Columns', ['1', '2', '3', '4', '5', '6'])}{/if}
	{#if prefs.layout === 'Grid'}{@render select('shape', 'Frame', shapes)}{/if}
{/if}
{#if kind !== 'gallery' || prefs.layout === 'Filmstrip'}
	{@render select('size', kind === 'carousel' ? 'Card size' : 'Size', sizes)}
{/if}
{#if kind === 'marquee'}
	<ToggleGroup
		aria-label="Direction"
		class="grid grid-cols-2"
		bind:value={
			() => (prefs.right ? 'right' : 'left'),
			(value) => {
				if (value) set('right', value === 'right');
			}
		}
	>
		<ToggleGroupItem value="left">Left</ToggleGroupItem><ToggleGroupItem value="right">
			Right
		</ToggleGroupItem>
	</ToggleGroup>
	{@render select('speed', 'Speed', speeds)}
{:else}
	{#if kind === 'carousel' || prefs.layout !== 'Slideshow'}{@render select('gap', 'Spacing', [
			'None',
			'Small',
			'Medium',
			'Large'
		])}{/if}
	{#if rail}
		{@render toggle('arrows', 'Arrows')}
		{@render toggle('dots', 'Dots')}
	{/if}
	{#if kind === 'gallery'}
		{@render toggle('rounded', 'Rounded corners')}
		{@render toggle('captions', 'Show captions')}
		{@render toggle('zoom', 'Open full screen')}
	{/if}
{/if}
