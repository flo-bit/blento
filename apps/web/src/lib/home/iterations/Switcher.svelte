<script lang="ts">
	import { Button } from '@atmo-dev/kit';
	import { contrast } from '@atmo-dev/kit/page-theme';
	import { onMount, tick, untrack, type Snippet } from 'svelte';
	import { EARLY_CLICK_SCRIPT } from '#lib/helpers/csp.ts';
	import {
		family,
		rgb,
		swatch,
		type Choice,
		type Design
	} from '#lib/page-editor/design/catalog.ts';
	import type { Mix } from './preview-choice.ts';
	import EditButton from './edit-button.svelte';
	import FanView, { fans, type Fan } from './SwitcherFan.svelte';
	import { layouts, type LayoutId } from './SwitcherLayouts.ts';

	// What there is to choose on the homepage, docked below it: a template and a theme, one fan at a
	// time. Beside them, Start editing a copy of exactly what is selected, from any state.
	let {
		layout,
		choice,
		onlayout,
		onpick,
		onchoice,
		ontry,
		initial,
		visible = true,
		resolve,
		only,
		styles,
		restyle,
		finish,
		extra,
		mix: started,
		customize
	}: {
		layout: LayoutId;
		choice: Choice;
		/** A fan open from the start: Templates on a first visit. */
		initial?: Fan;
		visible?: boolean;
		/** The style and colors a layout shows once selected, for its card. */
		resolve?: (layout: LayoutId) => Choice;
		onlayout: (layout: LayoutId) => void;
		onpick?: (layout: LayoutId, choice: Choice) => Promise<void>;
		onchoice: (choice: Choice) => void;
		/** Colors to show on the page while they are looked at; none when the fan closes. */
		ontry: (choice: Choice | undefined) => void;
		/** The fans offered, in order: Templates and Themes on the homepage. */
		only?: Fan[];
		styles?: Design[];
		restyle?: (choice: Choice, design: Design) => Choice;
		/** In the editor: the arrow is Done instead of opening a copy. */
		finish?: () => void;
		/** More controls at the end of the pill. */
		extra?: Snippet;
		/** Colors changed by hand before the dock opened, offered first among the palettes. */
		mix?: Mix;
		/** In the editor, Customize's fine edits under the colors. */
		customize?: Snippet;
	} = $props();
	let open = $state<Fan | undefined>(untrack(() => initial));
	const shown = $derived(fans.filter(({ id }) => (only ?? ['layout', 'theme']).includes(id)));
	// Keep Blank in creation pickers and explicit blank links, not the public showcase.
	// Keep the wheel's indices stable for the whole visit.
	const templates = untrack(() =>
		onpick || layout === 'blank' ? layouts : layouts.filter(({ id }) => id !== 'blank')
	);
	// On the homepage the arrow always starts editing. In the editor it is Done.
	const step = $derived(finish && { label: 'Done', go: finish });
	const showcase = $derived(!finish && !onpick);
	// Scrolling reveals the cards, but only opening them deliberately moves focus.
	let requested = $state(false);
	$effect(() => {
		if (!visible) requested = false;
	});
	let fan = $state<FanView>();
	let editing = $state(false);
	let dock = $state<HTMLDivElement>();
	let mix = $state.raw<Mix | undefined>(untrack(() => started));
	const colors = $derived(swatch(choice));
	// The dock is white in light and dark: its icons need the palette's dark color either way.
	// While Edit opens the dock is dark, and they need the light one.
	const icon = $derived.by(() => {
		const [paper, , text, accent, secondary = accent] = colors;
		const on = (a: string, b: string) => contrast(rgb(a), rgb(b));
		const [dark, light] = on(paper, 'ffffff') > on(text, 'ffffff') ? [paper, text] : [text, paper];
		const [bright, other] =
			on(accent, dark) >= 1.6 || on(accent, dark) >= on(secondary, dark)
				? [accent, secondary]
				: [secondary, accent];
		const [tile, letter] = editing ? [light, dark] : [dark, light];
		return { tile: '#' + tile, letter: '#' + letter, bright: '#' + bright, other: '#' + other };
	});
	const current = $derived(layouts.find(({ id }) => id === layout) ?? layouts[0]);
	const value = $derived({
		layout: current.name,
		theme:
			choice.design.name +
			(choice.overrides
				? ', Mix'
				: choice.palette !== choice.design.palette
					? `, ${choice.palette}`
					: ''),
		colors: choice.overrides ? 'Mix' : choice.palette
	});

	// In-page trial links use this same button, including its busy guard and error message.
	let editor: EditButton;
	export function edit() {
		return editor.edit();
	}
	/** Closes any open fan, so a dialog opened over the page takes the next click. */
	export function dismiss() {
		show(undefined);
	}
	/** Opens the templates, for a link on the page. */
	export function showTemplates() {
		show('layout');
		// The hero can still be on screen after scrolling far enough to reveal the wheel.
		if (visible)
			dock
				?.querySelector<HTMLElement>('#switcher-layout [data-raised]')
				?.focus({ preventScroll: true });
	}

	// A press made while the page was still loading is not lost: it happens once the dock can.
	onMount(() => {
		const early = window as { __dock?: boolean; __early?: string };
		early.__dock = true;
		const pressed = early.__early;
		delete early.__early;
		if (finish || !pressed) return;
		if (pressed === 'edit') void editor.edit();
		else if (shown.some(({ id }) => id === pressed))
			show(open === pressed ? undefined : (pressed as Fan));
	});

	function show(fan: Fan | undefined) {
		ontry(undefined);
		requested = !!fan;
		open = fan;
	}
	async function close() {
		const last = open;
		show(undefined);
		await tick();
		dock?.querySelector<HTMLElement>(`[data-fan="${last}"]`)?.focus({ preventScroll: true });
	}
	function keydown(event: KeyboardEvent) {
		if (!visible || !open || event.isComposing || event.key !== 'Escape') return;
		event.preventDefault();
		void close();
	}

	// Focus follows what was chosen, but its ring in the colors is for the keyboard only.
	let pointer = $state(false);
	function typed({ key }: KeyboardEvent) {
		if (!['Escape', 'Shift', 'Control', 'Alt', 'Meta'].includes(key)) pointer = false;
	}
	function hover(event: PointerEvent) {
		if (event.pointerType === 'mouse' && (event.movementX || event.movementY)) pointer = true;
	}

	// A tap outside closes the fan and does nothing else. A scroll, which the browser
	// takes over with pointercancel, leaves it open over the page being compared.
	let press: { x: number; y: number } | undefined;
	let spent = false;
	function down(event: PointerEvent) {
		pointer = true;
		spent = false;
		// Sign in stays one tap away while a fan is open.
		const through = (event.target as Element | null)?.closest?.('[data-dock-through]');
		const outside =
			visible && open && event.isPrimary && !through && !dock?.contains(event.target as Node);
		press = outside ? { x: event.clientX, y: event.clientY } : undefined;
	}
	function up(event: PointerEvent) {
		if (!press || !event.isPrimary) return;
		const tap = Math.hypot(event.clientX - press.x, event.clientY - press.y) < 8;
		press = undefined;
		if (!tap) return;
		spent = true;
		void close();
	}
	function click(event: MouseEvent) {
		if (!spent) return;
		spent = false;
		event.preventDefault();
		event.stopPropagation();
	}
</script>

<svelte:head>
	{#if !finish}{@html `<script>${EARLY_CLICK_SCRIPT}</` + 'script>'}{/if}
</svelte:head>

<svelte:window
	onkeydown={keydown}
	onkeydowncapture={typed}
	onpointerdowncapture={down}
	onpointerupcapture={up}
	onpointercancelcapture={() => (press = undefined)}
	onclickcapture={click}
/>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	class="dock atmo-theme zinc light"
	data-pointer={pointer ? '' : undefined}
	onpointermove={hover}
	bind:this={dock}
>
	<div class={['bar', { editing }]} style:display={visible ? undefined : 'none'}>
		<div class="pill" role="group" aria-label="Templates and themes" inert={editing}>
			{#each shown as { id, label } (id)}
				<Button
					variant="ghost"
					size="lg"
					class="text-base-950 aria-expanded:bg-base-200 rounded-full"
					data-fan={id}
					data-early={id}
					aria-haspopup="dialog"
					aria-expanded={open === id}
					aria-controls={open === id ? `switcher-${id}` : undefined}
					aria-label="{label}: {value[id]}"
					onclick={() => {
						if (open === id) void close();
						else show(id);
					}}
				>
					<span class={['icon', id]} aria-hidden="true">
						{#if id === 'layout'}<svg viewBox="0 0 24 22">
								<rect x="1" y="1" width="9.5" height="20" rx="3" fill={icon.tile} />
								<rect x="12.5" y="1" width="10.5" height="12" rx="3" fill={icon.bright} />
								<rect x="12.5" y="15" width="10.5" height="6" rx="2.5" fill={icon.other} />
							</svg>
						{:else if id === 'theme'}<svg viewBox="0 0 24 22">
								<rect
									x="9"
									y="2.5"
									width="12"
									height="16"
									rx="2.5"
									fill={icon.bright}
									transform="rotate(14 15 10.5)"
								/>
								<g transform="rotate(-7 9 11.5)">
									<rect x="2" y="3" width="14" height="17.5" rx="2.5" fill={icon.tile} />
									<text
										x="9"
										y="17"
										text-anchor="middle"
										fill={icon.letter}
										font-size="15"
										font-weight={Math.max(600, choice.design.weight)}
										font-style={choice.design.italic ? 'italic' : 'normal'}
										style:font-family={family(choice.design.heading)}
									>
										A
									</text>
								</g>
							</svg>
						{:else}<svg viewBox="0 0 24 22">
								{#each [[7.5, 14, colors[0]], [16.5, 14, colors[4]], [12, 7, colors[3]]] as [cx, cy, fill] (cx)}
									<circle {cx} {cy} r="6" fill={'#' + fill} />
								{/each}
							</svg>{/if}
					</span>
					{label}
				</Button>
			{/each}
			{@render extra?.()}
		</div>
		<EditButton
			bind:this={editor}
			{onpick}
			onask={() => show(undefined)}
			{layout}
			{choice}
			{step}
			settle={() => fan?.settle()}
			bind:busy={
				() => editing,
				(busy) => {
					editing = busy;
					if (busy) show(undefined);
				}
			}
		/>
	</div>
	{#key open}
		{#if visible && open}
			<FanView
				bind:this={fan}
				{showcase}
				focusOnOpen={!showcase || requested}
				layouts={templates}
				fan={open}
				{layout}
				{choice}
				bind:mix
				{onlayout}
				{onchoice}
				{resolve}
				{styles}
				{restyle}
				{customize}
				ontry={(next) => {
					// A wheel may come to rest while its fan is already closing.
					if (open === 'colors') ontry(next);
				}}
			/>
		{/if}
	{/key}
</div>

<style>
	.dock {
		position: fixed;
		z-index: 40;
		bottom: max(12px, env(safe-area-inset-bottom));
		inset-inline: 0;
		display: flex;
		justify-content: center;
		pointer-events: none;
		color: #18181b;
		color-scheme: light;
	}
	/* In front of the fan, whose cards stand behind the dock. Both pieces cast one shadow. */
	.bar {
		position: relative;
		z-index: 1;
		display: flex;
		filter: drop-shadow(0 0 0.5px #18181b80) drop-shadow(0 1px 2px #09090b1f)
			drop-shadow(0 6px 12px #09090b26);
	}
	.pill {
		position: relative;
		z-index: 1;
		display: flex;
		gap: 2px;
		padding: 5px;
		border-radius: 99px;
		background: #fff;
		pointer-events: auto;
	}
	.pill :global(button) {
		gap: 7px;
		padding-inline: 11px 14px;
	}
	/* Edit was pressed: the two pieces trade light for dark until the editor is there. The line
	 * keeps the dark one apart from a dark page. */
	.pill,
	.pill :global(button),
	.icon :is(circle, rect, text) {
		transition: 250ms ease-in-out;
		transition-property: color, background-color, box-shadow, fill, stroke;
	}
	.editing .pill {
		background: #18181b;
		box-shadow: inset 0 0 0 1px #ffffff2e;
	}
	.editing .pill :global(button) {
		color: #fafafa;
		background: transparent;
	}
	.editing .icon :is(circle, rect) {
		stroke: #ffffff8c;
	}
	/* A press you can feel, on the three choices. */
	@media (prefers-reduced-motion: no-preference) {
		.pill :global(button) {
			transition-property: color, background-color, box-shadow, scale;
		}
		.pill :global(button:active) {
			scale: 0.96;
			transition-duration: 70ms;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.pill,
		.pill :global(button),
		.icon :is(circle, rect, text) {
			transition: none;
		}
	}
	/* One family: bold shapes of 24 × 22, each with its own edge so pale colors show on the dock. */
	.icon {
		display: flex;
		width: 24px;
		height: 22px;
	}
	.icon svg {
		width: 100%;
	}
	.icon :is(circle, rect) {
		stroke: #18181b59;
		stroke-width: 1;
	}
	@media (width < 420px) {
		.pill {
			gap: 0;
		}
		.pill :global(button) {
			gap: 5px;
			padding-inline: 8px 9px;
			font-size: 14px;
		}
	}
	@media (width < 380px) {
		.pill {
			padding-inline: 3px;
		}
		.pill :global(button) {
			gap: 4px;
			padding-inline: 4px 5px;
			font-size: 13px;
		}
		.icon {
			width: 20px;
			height: 19px;
		}
	}
</style>
