<script lang="ts">
	import { tick, untrack, type Snippet } from 'svelte';
	import { Button, Icon } from '@atmo-dev/kit';
	import { Moon, Sun, RotateCcw } from '@sketchyicons/svelte';
	import { accentNames, baseNames, seedOf, type ThemeColor } from '@atmo-dev/kit/page-theme';
	import {
		hex,
		rgb,
		ink,
		swatch,
		palettes,
		suggested,
		type ColorRole,
		type Choice,
		type Palette,
		type Swatch
	} from './catalog.ts';
	import Samples from './Samples.svelte';
	import Custom from './Custom.svelte';
	let { choice = $bindable(), dock }: { choice: Choice; dock: Snippet<[Snippet?, Snippet?]> } =
		$props();
	const names = Object.keys(palettes) as Palette[];
	const roles = { accent: 'Accent', base: 'Base', secondary: 'Secondary' };
	const roleIds = Object.keys(roles) as ColorRole[];
	let role = $state<ColorRole>();
	let editing = $state(false);
	let root: HTMLDivElement;
	let version = $state(0);
	let startColor = $state('');
	// Retain a place in the palette fan for the handmade mix while auditioning presets.
	let mix = $state.raw(untrack(() => choice.overrides));
	let mixPalette = $state(untrack(() => choice.palette));
	const options = $derived(mix ? ['Mix', ...names] : names);
	const samples = $derived(
		options.map((name) => ({
			name,
			serial: name === 'Mix' ? 0 : names.indexOf(name as Palette) + 1,
			baseSeed: name === 'Mix' && mix?.base ? hex(mix.base) : undefined,
			colors: swatch(
				name === 'Mix'
					? { ...choice, palette: mixPalette, overrides: mix }
					: { ...choice, palette: name as Palette, overrides: undefined }
			)
		}))
	);
	const defaults = $derived(swatch({ ...choice, overrides: undefined }));
	const seed = $derived({
		accent: defaults[3],
		base: defaults[0],
		secondary: defaults[4] ?? defaults[3]
	});
	const chips = $derived.by(() => {
		const result = { ...seed };
		for (const id of roleIds) {
			const value = choice.overrides?.[id];
			if (value) result[id] = hex(value);
		}
		return result;
	});
	const all = $derived(role === 'base' ? baseNames : accentNames);
	const active = $derived(role && choice.overrides?.[role]);
	const saved = $derived(role ? (choice.custom?.[role] ?? rgb(startColor)) : undefined);
	const paints = $derived.by(() => {
		if (!role || !saved) return [];
		const samples = [
			{ name: 'Default', fill: seed[role] },
			{ name: 'Custom', fill: hex(saved) },
			...all.map((name) => ({ name, fill: hex(seedOf(name)) }))
		];
		return samples.map(({ name, fill }, serial) => ({
			serial,
			name,
			colors: [fill, fill, ink(fill), fill] as Swatch,
			role,
			custom: name === 'Custom'
		}));
	});
	function palette(index: number) {
		const name = options[index];
		if (name === 'Mix') choice = { ...choice, palette: mixPalette, overrides: mix, locked: true };
		else choice = { ...choice, palette: name as Palette, overrides: undefined, locked: true };
	}
	function paint(color?: ThemeColor, remember = false) {
		if (!role) return;
		const overrides = { ...choice.overrides };
		if (color) overrides[role] = color;
		else delete overrides[role];
		choice = {
			...choice,
			overrides: Object.keys(overrides).length ? overrides : undefined,
			custom: remember ? { ...choice.custom, [role]: color } : choice.custom,
			locked: true
		};
	}
	function select(index: number) {
		if (index === 0) return paint();
		if (index === 1) return paint(saved);
		const name = all[index - 2];
		paint({ ...seedOf(name), name });
	}
	async function show(next?: ColorRole, custom = false) {
		if (!next) {
			mix = choice.overrides;
			mixPalette = choice.palette;
		}
		if (next && next !== role) startColor = chips[next];
		const previous = role;
		role = next;
		editing = custom;
		await tick();
		const target = !next && previous ? `[tabindex="0"][data-role="${previous}"]` : '[tabindex="0"]';
		root.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
	}
	function reset() {
		choice = { ...suggested(choice.design), custom: choice.custom };
		mix = undefined;
		version++;
	}
</script>

<div class="colors" bind:this={root}>
	{#if role && editing}
		<Custom
			initial={'#' + chips[role]}
			label={roles[role]}
			change={(value) => paint(rgb(value.slice(1)), true)}
			back={() => show(role)}
		/>
		{@render dock()}
	{:else}
		{#key role ?? version}
			{#if role}
				<Samples
					items={paints}
					initial={!active
						? 0
						: active.name
							? all.findIndex((name) => name === active.name) + 2
							: 1}
					onselect={select}
					oncustom={() => {
						paint(saved, true);
						show(role, true);
					}}
				/>
			{:else}
				<Samples
					items={samples}
					initial={choice.overrides ? 0 : options.indexOf(choice.palette)}
					onselect={palette}
					onedit={(id) => show(id)}
				/>
			{/if}
		{/key}
		{@render dock(context, scheme)}
		{#snippet context()}
			{#if role}
				<Button
					size="sm"
					variant="ghost"
					aria-label="Back to palettes"
					title="Back to palettes"
					onclick={() => show()}
				>
					Back
				</Button>
			{:else}
				<Button
					size="sm"
					variant="ghost"
					aria-label="Reset to suggested colors"
					title="Reset to suggested colors"
					onclick={reset}
				>
					<Icon img={RotateCcw} size={15} />
				</Button>
			{/if}
		{/snippet}
		{#snippet scheme()}
			<Button
				size="sm"
				variant="ghost"
				title={choice.scheme === 'dark' ? 'Use light colors' : 'Use dark colors'}
				aria-label={choice.scheme === 'dark' ? 'Use light colors' : 'Use dark colors'}
				onclick={() =>
					(choice = {
						...choice,
						scheme: choice.scheme === 'dark' ? 'light' : 'dark',
						locked: true
					})}
			>
				<Icon img={choice.scheme === 'dark' ? Sun : Moon} size={16} />
			</Button>
		{/snippet}
	{/if}
</div>

<style>
	.colors {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		pointer-events: none;
	}
</style>
