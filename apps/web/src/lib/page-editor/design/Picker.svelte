<script lang="ts">
	import { Button, Icon } from '@atmo-dev/kit';
	import { Moon, Sun } from '@sketchyicons/svelte';
	import { untrack } from 'svelte';
	import Switcher from '#lib/home/iterations/Switcher.svelte';
	import { homeDesigns } from '#lib/home/iterations/wobbly.ts';
	import { pickTheme, type Mix } from '#lib/home/iterations/preview-choice.ts';
	import ThemeDetails from '../ui/ThemeDetails.svelte';
	import type { Choice, Design, Tweaks } from './catalog.ts';

	// The homepage's Themes, docked over the page being designed, with Customize for fine edits.
	// Done applies everything as one change; Escape (handled by the editor) takes it all back.
	let {
		choice = $bindable(),
		current,
		finish,
		stored
	}: {
		choice: Choice;
		current: Choice;
		finish: (apply: boolean) => void;
		stored: Tweaks;
	} = $props();

	// What was picked; colors only looked at in a wheel show on the page without being picked.
	let picked = $state.raw(untrack(() => choice));
	const styles = $derived(
		homeDesigns.includes(current.design) ? homeDesigns : [current.design, ...homeDesigns]
	);
	// The site's own theme comes back as it is; any other brings its own colors.
	function restyle(from: Choice, design: Design) {
		if (design === current.design) return current;
		return pickTheme(from, design);
	}
	function pick(next: Choice) {
		picked = choice = next;
	}
	const mix = untrack(() =>
		current.overrides
			? ({ palette: current.palette, overrides: current.overrides } as Mix)
			: undefined
	);

	// A new design supplies its own spacing and shapes, but keeps text width and button style.
	const base = $derived.by(() => {
		const d = picked.design;
		if (d === current.design) return stored;
		return {
			...stored,
			headingFont: d.heading,
			bodyFont: d.body,
			headingTracking: d.headingTracking,
			bodyLeading: d.bodyLeading,
			cardRadius: d.cardRadius,
			buttonRadius: d.buttonRadius,
			surface: d.surface
		};
	});
	const shown = $derived({ ...base, ...picked.tweaks });
	function tweak<K extends keyof Tweaks>(key: K, value: Tweaks[K]) {
		if (!value) return;
		const tweaks = { ...picked.tweaks, [key]: value };
		if (value === (base[key] ?? 'auto')) delete tweaks[key];
		pick({ ...picked, tweaks: Object.keys(tweaks).length ? tweaks : undefined });
	}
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
		{#snippet customize()}
			<ThemeDetails {shown} {tweak} />
		{/snippet}
	</Switcher>
</div>
