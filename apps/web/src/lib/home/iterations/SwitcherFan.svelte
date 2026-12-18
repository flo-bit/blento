<script lang="ts" module>
	export type Fan = 'layout' | 'theme' | 'colors';
	export const fans: { id: Fan; label: string }[] = [
		{ id: 'layout', label: 'Layout' },
		{ id: 'theme', label: 'Style' },
		{ id: 'colors', label: 'Colors' }
	];
</script>

<script lang="ts">
	/** How long the cards wait for their fonts before showing in the fallback type. */
	const FONT_PATIENCE = 2500;
	import { onDestroy, onMount, untrack } from 'svelte';
	import { prefersReducedMotion } from 'svelte/motion';
	import { fade, fly } from 'svelte/transition';
	import Samples from '#lib/page-editor/design/Samples.svelte';
	import { family, swatch, type Choice, type Design } from '#lib/page-editor/design/catalog.ts';
	import { pickTheme, type Mix } from './preview-choice.ts';
	import Colors from './SwitcherColors.svelte';
	import Face, { printInks } from './SwitcherFace.svelte';
	import { layouts as allLayouts, pageLayouts, type LayoutId } from './SwitcherLayouts.ts';
	import { homeDesigns } from './wobbly.ts';

	// One of the dock's three fans, all on the editor's wheel. A layout or theme applies when it is
	// clicked or settled on, and stands above the others.
	let {
		fan,
		embedded = false,
		layout,
		choice,
		mix = $bindable(),
		onlayout,
		onchoice,
		ontry,
		resolve,
		styles = homeDesigns,
		restyle = pickTheme
	}: {
		fan: Fan;
		embedded?: boolean;
		layout: LayoutId;
		choice: Choice;
		mix: Mix | undefined;
		onlayout: (layout: LayoutId) => void;
		onchoice: (choice: Choice) => void;
		ontry: (choice: Choice | undefined) => void;
		/** What a layout looks like once selected: its own style and colors under what was picked. */
		resolve?: (layout: LayoutId) => Choice;
		/** The styles to show, and what picking one does to the colors: the editor's own rules. */
		styles?: Design[];
		restyle?: (choice: Choice, design: Design) => Choice;
	} = $props();

	const layouts = $derived(embedded ? pageLayouts : allLayouts);
	const type = $derived(choice.design);
	const colors = $derived(swatch(choice));
	const inks = $derived(printInks(colors));
	// Each layout card in the style and colors that selecting it shows; the current one in what is
	// on the page, including colors being tried.
	const items = $derived(
		fan === 'layout'
			? layouts.map(({ id, name }) => {
					const own =
						id === layout || !resolve ? choice : { ...resolve(id), scheme: choice.scheme };
					const ownColors = swatch(own);
					return { name, design: own.design, colors: ownColors, inks: printInks(ownColors) };
				})
			: styles.map((design) => {
					const own = swatch(restyle(choice, design));
					return { name: design.name, design, colors: own, inks: printInks(own) };
				})
	);
	let root: HTMLDivElement;
	let raised = $state(
		untrack(() =>
			fan === 'layout'
				? layouts.findIndex(({ id }) => id === layout)
				: styles.indexOf(choice.design)
		)
	);
	const motion = (duration: number) => (prefersReducedMotion.current ? 0 : duration);
	// Drawn on the server at a guessed size, in the device's light or dark only once hydrated, and
	// in fonts that may still be loading: the cards stay invisible (their room kept) until the
	// wheel has measured itself and the fonts they are set in have loaded or failed.
	let fonts = $state(false);
	onMount(() => {
		// Every face the cards set: each design's heading (in its slant) and its body.
		const faces = new Set(
			items.flatMap(({ design }) => [
				`${design.italic ? 'italic ' : ''}${design.weight} 16px ${family(design.heading)}`,
				`${design.weight} 16px ${family(design.body)}`
			])
		);
		// Opened again later: the fonts are there, and the cards show in the same frame.
		if ([...faces].every((face) => document.fonts.check(face))) return void (fonts = true);
		let live = true;
		const done = () => live && (fonts = true);
		void Promise.allSettled([...faces].map((face) => document.fonts.load(face))).then(done);
		// A stalled font must not keep the picker away: after this the fallback type shows.
		const stalled = setTimeout(done, FONT_PATIENCE);
		return () => {
			live = false;
			clearTimeout(stalled);
		};
	});
	let measured = $state(false);
	const ready = $derived(fonts && measured);
	// The wheel sizes its cards once it knows its width (Samples' `data-measured`).
	const measure = (node: HTMLElement) => {
		const wheel = node.querySelector('[data-picker]');
		if (!wheel) return;
		const check = () => (measured = wheel.hasAttribute('data-measured'));
		const observer = new MutationObserver(check);
		observer.observe(wheel, { attributeFilter: ['data-measured'] });
		check();
		return () => observer.disconnect();
	};
	// Focus goes to the raised card once it shows, unless it has gone somewhere else meanwhile:
	// only from the page itself (a first visit) or the dock (the button that opened the fan).
	$effect(() => {
		if (!ready) return;
		const now = document.activeElement;
		if (now && now !== document.body && !root.closest('.dock')?.contains(now)) return;
		root.querySelector<HTMLElement>('[data-picker] [tabindex="0"]')?.focus({ preventScroll: true });
	});

	// A layout draws the whole page again: let a held arrow key arrive before doing so.
	let arrival: ReturnType<typeof setTimeout> | undefined;
	function arrive() {
		clearTimeout(arrival);
		const { id } = layouts[raised];
		if (id !== layout) onlayout(id);
	}
	function arrange(index: number) {
		raised = index;
		clearTimeout(arrival);
		if (embedded) arrive();
		else arrival = setTimeout(arrive, 120);
	}
	onDestroy(() => {
		if (arrival && fan === 'layout') arrive();
	});
	function style(index: number) {
		raised = index;
		const design = styles[index];
		if (design !== choice.design) onchoice(restyle(choice, design));
	}
</script>

<div
	class={['fan', fan, { embedded }]}
	id="switcher-{fan}"
	role={embedded ? 'group' : 'dialog'}
	aria-label={fans.find(({ id }) => id === fan)?.label}
	bind:this={root}
	{@attach measure}
	data-ready={ready ? '' : undefined}
	style:--palette-font={family(type.heading)}
	style:--palette-weight={type.weight}
	style:--palette-slant={type.italic ? 'italic' : 'normal'}
	style:--palette-case={type.casing ?? 'none'}
	style:--palette-wide={type.casing === 'uppercase' && type.heading !== 'geist-mono' ? 0.7 : 0.57}
	in:fly={{ y: 48, duration: motion(200) }}
	out:fade={{ duration: motion(90) }}
>
	<!-- Until ready the cards keep their room but neither paint nor take focus or pointers: unlike
	     visibility, a card cannot override its wrapper's opacity or inert. -->
	<div class="cards" inert={!ready}>
		{#if fan === 'colors'}
			<Colors {choice} bind:mix {onchoice} {ontry} />
		{:else}
			<Samples {items} initial={raised} {raised} onactivate={fan === 'layout' ? arrange : style}>
				{#snippet card(index)}
					<Face
						id={fan === 'layout' ? layouts[index].id : undefined}
						name={items[index].name}
						lowercase={items[index].design.casing === 'lowercase'}
						number={index + 1}
						inks={items[index].inks}
						own
					/>
				{/snippet}
			</Samples>
		{/if}
	</div>
</div>

<style>
	/* Without scripting the server's cards are all there is: they show (but cannot be chosen). */
	@media (scripting: enabled) {
		.fan:not([data-ready]) > .cards {
			opacity: 0;
		}
	}
	/* Once ready, the cards deal in from the raised one outward. Only the faces move, so the
	 * fan's own rotation and lift stay as they are; it plays once, when the fan opens. */
	@media (prefers-reduced-motion: no-preference) {
		.fan[data-ready] :global(.design-sample) {
			animation: deal 260ms cubic-bezier(0.2, 0.9, 0.3, 1.15) backwards;
			animation-delay: calc(var(--away, 0) * 35ms);
		}
		/* Lift a little toward the pointer; press it down. Hover only where hovering exists. */
		.fan :global(.design-sample:not([data-raised])) {
			transition:
				translate 160ms cubic-bezier(0.3, 1.4, 0.5, 1),
				box-shadow 160ms;
		}
		@media (hover: hover) {
			.fan :global(.design-sample:not([data-raised]):hover) {
				translate: -50% -8px;
			}
		}
		.fan :global(.design-sample:not([data-raised]):focus-visible) {
			translate: -50% -8px;
		}
		.fan :global(.design-sample:active) {
			scale: 0.97;
			transition: scale 70ms;
		}
	}
	@keyframes deal {
		from {
			opacity: 0;
			margin-bottom: -18px;
		}
	}
	.fan {
		--raise: 60px;
		position: absolute;
		bottom: calc(100% + 8px);
		left: 50%;
		translate: -50% 0;
		pointer-events: none;
	}
	.fan.embedded {
		position: relative;
		inset: auto;
		translate: none;
		overflow: clip;
		padding-block: 34px 16px;
		--raise: 38px;
	}
	.embedded :global([data-picker]) {
		width: 100%;
	}
	.fan.embedded :global([data-picker].lifts) {
		--tail: -60px;
	}
	/* Use the palette wheel's printed rim instead of the editor's diagonal screen. */
	.fan :global(.design-sample:not([data-raised])) {
		box-shadow:
			0 2px 6px #0005,
			0 8px 25px #0002;
	}
	.fan :global(.design-sample)::after {
		background: none;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 1px #0002,
			inset 0 1px 2px #fff6;
	}
	.fan :global(.design-sample[data-texture='grain']) {
		background-image: none;
	}
	.fan :global(.design-sample[data-texture='grid']) {
		--faint: color-mix(in srgb, var(--spot) 10%, transparent);
	}
	.fan :global(.design-sample[data-texture='lines']) {
		--faint: color-mix(in srgb, var(--ink) 5%, transparent);
	}
	.fan :global(.design-sample[data-texture='dots']) {
		--faint: color-mix(in srgb, var(--ink) 9%, transparent);
	}
	.fan :global(.design-sample[data-texture='glow']) {
		background-image:
			radial-gradient(
				ellipse at 70% 8%,
				color-mix(in srgb, var(--pop) 9%, transparent),
				transparent 40%
			),
			radial-gradient(
				ellipse at 0% 50%,
				color-mix(in srgb, var(--spot) 9%, transparent),
				transparent 45%
			);
	}
	@media (width < 560px) {
		.fan {
			--raise: 46px;
		}
	}
</style>
