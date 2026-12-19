<script lang="ts">
	import { Button, Icon, Select } from '@atmo-dev/kit';
	import { RADII, SURFACES, fonts, type FontId } from '@atmo-dev/kit/page-theme';
	import { Moon, Sun } from '@sketchyicons/svelte';
	import { untrack } from 'svelte';
	import Switcher from '#lib/home/iterations/Switcher.svelte';
	import { homeDesigns } from '#lib/home/iterations/wobbly.ts';
	import { pickTheme, type Mix } from '#lib/home/iterations/preview-choice.ts';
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
		/** The fonts, corners and surface the site has now, as Customize starts from them. */
		stored: { [K in keyof Tweaks]-?: NonNullable<Tweaks[K]> };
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

	// Customize starts from the picked theme's own type and shapes, or the site's for its own.
	const base = $derived.by(() => {
		const d = picked.design;
		if (d === current.design) return stored;
		return {
			headingFont: d.heading,
			bodyFont: d.body,
			cardRadius: d.cardRadius,
			buttonRadius: d.buttonRadius,
			surface: d.surface
		};
	});
	const shown = $derived({ ...base, ...picked.tweaks });
	function tweak<K extends keyof Tweaks>(key: K, value: Tweaks[K]) {
		const tweaks = { ...picked.tweaks, [key]: value };
		if (value === base[key]) delete tweaks[key];
		pick({ ...picked, tweaks: Object.keys(tweaks).length ? tweaks : undefined });
	}
	const faces = Object.values(fonts);
	const radii = {
		none: 'Square',
		sm: 'Subtle',
		md: 'Soft',
		lg: 'Rounded',
		xl: 'Extra round',
		full: 'Pill'
	};
	const surfaces = { flat: 'Flat', bordered: 'Border', elevated: 'Shadow' };
	const fields = [
		['headingFont', 'Headings'],
		['bodyFont', 'Body text'],
		['cardRadius', 'Corners'],
		['surface', 'Cards']
	] as const;
	const options = (key: (typeof fields)[number][0]) =>
		key === 'surface'
			? SURFACES.map((value) => [value, surfaces[value]])
			: key === 'cardRadius'
				? RADII.map((value) => [value, radii[value]])
				: faces.map(({ id, family }) => [id, family]);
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
			<div class="fine" role="group" aria-label="Fonts and shapes">
				{#each fields as [key, label] (key)}
					<label>
						<span>{label}</span>
						<Select
							aria-label={label}
							value={shown[key]}
							onchange={(event) => {
								const value = event.currentTarget.value;
								if (key === 'cardRadius')
									tweak(
										'cardRadius',
										RADII.find((radius) => radius === value)
									);
								else if (key === 'surface')
									tweak(
										'surface',
										SURFACES.find((surface) => surface === value)
									);
								else tweak(key, faces.find(({ id }) => id === value)?.id as FontId);
							}}
						>
							{#each options(key) as [value, name] (value)}
								<option {value}>{name}</option>
							{/each}
						</Select>
					</label>
				{/each}
			</div>
		{/snippet}
	</Switcher>
</div>

<style>
	.fine {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 9rem));
		gap: 6px;
		padding: 8px;
		border-radius: 18px;
		background: #fff;
		box-shadow:
			0 0 0 0.5px #18181b80,
			0 4px 14px #09090b26;
		color: #18181b;
		font-size: 12px;
	}
	.fine label {
		display: grid;
		gap: 3px;
		min-width: 0;
	}
	.fine span {
		padding-inline: 4px;
		font-weight: 500;
	}
	@media (width < 560px) {
		.fine {
			grid-template-columns: repeat(2, minmax(0, 9rem));
		}
	}
</style>
