<script lang="ts">
	import { Select, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import { SettingsToggle } from '#lib/cards/_settings/index.ts';
	import type { SettingsProps } from '../types.ts';
	import { patchBlock } from '#lib/page/blocks.ts';
	import { sectionLook, withSectionLook } from '#lib/page/section-look.ts';
	import { preferences, layouts, shapes, sizes, speeds } from './media.ts';
	let { ed, section, kind, options }: SettingsProps = $props();
	let prefs = $derived(preferences(options));
	const corners = $derived(sectionLook(section).corners);
	let rail = $derived(kind === 'carousel' || ['Filmstrip', 'Slideshow'].includes(prefs.layout));
	function customValue(key: string) {
		if (kind !== 'gallery') return;
		if (key === 'gap') return prefs.gapPx;
		if (key === 'size') return prefs.stripHeight;
		if (key === 'shape') return prefs.frameHeight;
	}
	function set(key: string, value: unknown) {
		const patch: Record<string, unknown> = { [key]: value };
		if (key === 'gap') patch.gapPx = undefined;
		if (key === 'size') patch.stripHeight = undefined;
		if (key === 'shape') patch.frameHeight = undefined;
		ed.setBlock(section, patch);
	}
</script>

{#snippet select(key: keyof typeof prefs, label: string, values: readonly string[])}
	{@const custom = customValue(key)}
	<label class="grid gap-1.5 text-sm font-medium">
		{label}
		<Select
			value={custom === undefined ? String(prefs[key]) : 'custom'}
			onchange={(e) =>
				set(key, key === 'columns' ? Number(e.currentTarget.value) : e.currentTarget.value)}
		>
			{#if custom !== undefined}<option disabled value="custom">
					{custom}{key === 'shape' ? '%' : 'px'}
				</option>{/if}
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
	{@render select('layout', 'Gallery layout', layouts)}
	{#if !rail}{@render select('columns', 'Max columns', ['1', '2', '3', '4', '5', '6'])}{/if}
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
		{#if corners}
			<SettingsToggle
				label="Rounded corners"
				checked={corners === 'round'}
				onCheckedChange={(rounded) =>
					ed.replaceBlock(
						withSectionLook(patchBlock(section, { rounded }), {
							corners: rounded ? 'round' : 'square'
						})
					)}
			/>
		{:else}{@render toggle('rounded', 'Rounded corners')}{/if}
		{@render toggle('captions', 'Show captions')}
		{@render toggle('zoom', 'Open full screen')}
	{/if}
{/if}
