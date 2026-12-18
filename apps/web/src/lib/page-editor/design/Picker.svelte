<script lang="ts">
	import { Button, Icon } from '@atmo-dev/kit';
	import { Moon, Sun } from '@sketchyicons/svelte';
	import { untrack } from 'svelte';
	import Switcher from '#lib/home/iterations/Switcher.svelte';
	import { homeDesigns } from '#lib/home/iterations/wobbly.ts';
	import type { Mix } from '#lib/home/iterations/preview-choice.ts';
	import { withDesign, type Choice, type Design } from './catalog.ts';

	// The homepage's Style and Colors, docked over the page being designed. The arrow finishes;
	// Escape (handled by the editor) and Undo take changes back.
	let {
		choice = $bindable(),
		current,
		finish
	}: { choice: Choice; current: Choice; finish: (apply: boolean) => void } = $props();

	// What was picked; colors only looked at in a wheel show on the page without being picked.
	let picked = $state.raw(untrack(() => choice));
	const styles = $derived(
		homeDesigns.includes(current.design) ? homeDesigns : [current.design, ...homeDesigns]
	);
	// A style keeps colors that were chosen for the page; otherwise it brings its own.
	function restyle(from: Choice, design: Design) {
		if (design === current.design && !from.locked) return current;
		return withDesign(from, design);
	}
	function pick(next: Choice) {
		picked = choice = next;
	}
	const mix = untrack(() =>
		current.overrides
			? ({ palette: current.palette, overrides: current.overrides } as Mix)
			: undefined
	);
</script>

<div class="atmo zinc light" style="display: contents" role="dialog" aria-label="Design">
	<Switcher
		layout="blank"
		choice={picked}
		initial="theme"
		only={['theme', 'colors']}
		{styles}
		{restyle}
		{mix}
		onlayout={() => {}}
		onchoice={pick}
		ontry={(next) => (choice = next ?? picked)}
		finish={() => {
			choice = picked;
			finish(true);
		}}
	>
		{#snippet extra()}
			{@const dark = picked.scheme === 'dark'}
			<Button
				variant="ghost"
				size="lg"
				class="text-base-950 rounded-full"
				aria-label={dark ? 'Use light colors' : 'Use dark colors'}
				title={dark ? 'Use light colors' : 'Use dark colors'}
				onclick={() => pick({ ...picked, scheme: dark ? 'light' : 'dark', locked: true })}
			>
				<Icon img={dark ? Sun : Moon} size={18} />
			</Button>
		{/snippet}
	</Switcher>
</div>
