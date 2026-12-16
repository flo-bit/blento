<script lang="ts">
	import { accentNames, baseNames, seedOf, type ThemeColor } from '@atmo-dev/kit/page-theme';
	import { onDestroy, tick, untrack } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import Custom from '#lib/page-editor/design/Custom.svelte';
	import Samples from '#lib/page-editor/design/Samples.svelte';
	import {
		family,
		hex,
		ink,
		rgb,
		swatch,
		type Choice,
		type ColorRole,
		type Swatch
	} from '#lib/page-editor/design/catalog.ts';
	import { paletteNames, pickColor, pickMix, pickPalette, type Mix } from './preview-choice.ts';

	// The editor's paint samples on the homepage's wheel. A palette applies when it is raised, like a
	// theme. Its three paints each open a wheel of single colors, which are only shown on the page
	// until the raised one's check applies it and comes back to the palettes. On the way there the
	// paint fills its card, and on the way back it returns to its part. The raised Custom sample
	// opens the color picker, with the same check.
	let {
		choice,
		mix = $bindable(),
		onchoice,
		ontry
	}: {
		choice: Choice;
		mix: Mix | undefined;
		onchoice: (choice: Choice) => void;
		ontry: (choice: Choice | undefined) => void;
	} = $props();

	// Palette names are set like the theme's headings.
	const type = $derived(choice.design);
	const labels = { accent: 'Accent', secondary: 'Secondary', base: 'Base' };
	let root: HTMLDivElement;
	let role = $state<ColorRole>();
	let picking = $state(false);
	let turn = $state.raw<{
		to: 'color' | 'palette';
		role: ColorRole;
		tint: (offset: number) => string;
	}>();
	// Nothing can be chosen while the cards change, except to go back.
	const busy = $derived(!!turn && !(turn.to === 'color' && role));

	const palettes = $derived([
		...(mix ? [{ name: 'Mix', choice: pickMix(choice, mix) }] : []),
		...paletteNames.map((name) => ({ name: name as string, choice: pickPalette(choice, name) }))
	]);
	const place = ({ palette, overrides }: Choice) =>
		palettes.findIndex(({ name }) => name === (overrides ? 'Mix' : palette));
	let at = $state(untrack(() => place(choice)));
	const looking = $derived(palettes[at].choice);

	function look(index: number) {
		// The wheel coming back to the palette in use is not a choice.
		if (index === place(choice)) return void (at = index);
		at = index;
		onchoice(palettes[index].choice);
	}
	function keep(next: Choice) {
		if (next.overrides) mix = { palette: next.palette, overrides: next.overrides };
		// The mix was changed back to its palette's own colors.
		else if (looking.overrides) mix = undefined;
		onchoice(next);
	}

	// The base as it was picked: the paper is a tint of it.
	const fill = ({ overrides, ...rest }: Choice, id: ColorRole) => {
		const [paper, , , accent, secondary = accent] = swatch({ ...rest, overrides });
		if (id === 'base') return overrides?.base ? hex(overrides.base) : paper;
		return id === 'accent' ? accent : secondary;
	};
	const namesOf = (id?: ColorRole) => (id === 'base' ? baseNames : accentNames);
	const names = $derived(namesOf(role));
	let color = $state(0);
	let custom = $state.raw<ThemeColor>(rgb('000000'));
	const paintsOf = (role: ColorRole) =>
		[
			{ name: 'Default', fill: fill({ ...looking, overrides: undefined }, role) },
			{ name: 'Custom', fill: hex(custom) },
			...namesOf(role).map((name) => ({ name: name as string, fill: hex(seedOf(name)) }))
		].map(({ name, fill }, serial) => ({
			name,
			serial,
			role,
			custom: name === 'Custom',
			colors: [fill, fill, ink(fill), fill] as Swatch
		}));
	const paints = $derived(role ? paintsOf(role) : []);
	function painted(index: number) {
		if (index === 1) return pickColor(looking, role!, custom);
		const name = names[index - 2];
		return pickColor(looking, role!, name && { ...seedOf(name), name });
	}
	function brush(index: number) {
		// The wheel may still come to rest on its way out.
		if (busy) return;
		color = index;
		ontry(painted(index));
	}
	function mixing(value: string) {
		custom = rgb(value.slice(1));
		if (role) ontry(painted(1));
	}
	function apply() {
		if (!role || busy) return;
		const next = painted(color);
		const tint = tints(role);
		keep(color === 1 ? { ...next, custom: { ...choice.custom, [role]: custom } } : next);
		at = place(next);
		void leave(tint);
	}

	// Every card takes the color that stands in its place on the other wheel.
	function tints(id: ColorRole) {
		const fills = paintsOf(id).map(({ colors }) => colors[0]);
		const middle = color;
		return (offset: number) => fills.at((middle + offset) % fills.length)!;
	}
	const turning = () =>
		root?.getAnimations({ subtree: true }).filter(({ id }) => id === 'turn') ?? [];
	// Only the last turn goes on when its animations end.
	let latest = 0;
	let undoing = false;
	onDestroy(() => latest++);
	async function turned() {
		const mine = ++latest;
		await tick();
		await Promise.allSettled(turning().map(({ finished }) => finished));
		return mine === latest;
	}

	async function enter(id: ColorRole) {
		if (busy) return;
		const used = looking.overrides?.[id];
		custom = choice.custom?.[id] ?? rgb(fill(looking, id));
		if (used && !used.name) custom = used;
		const named = namesOf(id).findIndex((name) => name === used?.name);
		color = !used ? 0 : used.name ? named + 2 : 1;
		if (!prefersReducedMotion.current) {
			turn = { to: 'color', role: id, tint: tints(id) };
			if (!(await turned())) return;
		}
		role = id;
		void focus();
		if (turn && (await turned())) turn = undefined;
	}
	async function leave(tint: (offset: number) => string) {
		const last = role!;
		turn = prefersReducedMotion.current ? undefined : { to: 'palette', role: last, tint };
		if (!(await turned())) return;
		role = undefined;
		picking = false;
		void focus(last);
		if (turn && (await turned())) turn = undefined;
	}
	// Changed their mind while the color was still growing: it shrinks again.
	async function undo() {
		undoing = true;
		turning().forEach((animation) => animation.reverse());
		if (await turned()) turn = undefined;
		undoing = false;
	}
	async function focus(last?: ColorRole) {
		await tick();
		const part = last ? `[data-role="${last}"][tabindex="0"]` : '[data-role="apply"]';
		const target = picking ? '[role="slider"]' : part;
		root?.querySelector<HTMLElement>(target)?.focus({ preventScroll: true });
	}
	function escape(event: KeyboardEvent) {
		if (event.key !== 'Escape' || event.isComposing) return;
		const growing = turn?.to === 'color' && !role && !undoing;
		// Already on the way back: this one closes the fan.
		if (!growing && (!role || busy)) return;
		// One level: back to the palettes without the color, with the fan still open.
		event.preventDefault();
		event.stopPropagation();
		if (growing) return void undo();
		void leave(tints(role!));
		ontry(undefined);
	}
	function hold(event: Event) {
		if (!busy) return;
		if (event instanceof KeyboardEvent) {
			if (['Tab', 'Escape'].includes(event.key) || event.ctrlKey || event.metaKey || event.altKey)
				return;
			event.preventDefault();
		}
		event.stopPropagation();
	}
</script>

<svelte:window onkeydowncapture={escape} />

<div
	class="colors"
	bind:this={root}
	onkeydowncapture={hold}
	onpointerdowncapture={hold}
	onclickcapture={hold}
	onwheelcapture={hold}
	style:--palette-font={family(type.heading)}
	style:--palette-weight={type.weight}
	style:--palette-slant={type.italic ? 'italic' : 'normal'}
	style:--palette-case={type.casing ?? 'none'}
	style:--palette-wide={type.casing === 'uppercase' && type.heading !== 'geist-mono' ? 0.7 : 0.57}
>
	{#if role && picking}
		<Custom
			initial={'#' + hex(untrack(() => custom))}
			label={labels[role]}
			change={mixing}
			commit={apply}
		/>
	{:else if role}
		{#key role}
			<Samples
				items={paints}
				initial={untrack(() => color)}
				raised={color}
				onactivate={brush}
				oncustom={() => {
					picking = true;
					void focus();
				}}
				onapply={apply}
				{turn}
			/>
		{/key}
	{:else}
		<Samples
			items={palettes.map(({ name, choice }) => ({
				name,
				serial: name === 'Mix' ? 0 : paletteNames.findIndex((id) => id === name) + 1,
				baseSeed: choice.overrides?.base && hex(choice.overrides.base),
				colors: swatch(choice)
			}))}
			initial={untrack(() => at)}
			raised={at}
			onactivate={look}
			onedit={enter}
			{turn}
		/>
	{/if}
</div>

<style>
	.colors {
		display: flex;
		flex-direction: column;
		align-items: center;
		pointer-events: none;
	}
</style>
