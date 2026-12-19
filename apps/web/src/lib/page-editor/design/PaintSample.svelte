<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { ArrowUpRight, Check } from '@sketchyicons/svelte';
	import { family, ink, type ColorRole, type Swatch } from './catalog.ts';
	import type { FontId } from '@atmo-dev/kit/page-theme';
	import { untrack } from 'svelte';
	import { cuts, flood, polygon, type Cut, type Turn } from './paint-turn.ts';
	let {
		colors,
		name,
		role,
		serial,
		custom,
		baseSeed,
		controls,
		active,
		small,
		side,
		opacity,
		transform,
		z,
		pick,
		wheel = false,
		raised = false,
		apply,
		turn,
		tint
	}: {
		colors: Swatch;
		name: string;
		role?: ColorRole;
		serial?: number;
		custom?: boolean;
		baseSeed?: string;
		controls: Pick<
			import('svelte/elements').HTMLButtonAttributes,
			| 'onkeydown'
			| 'onpointerdown'
			| 'onpointermove'
			| 'onpointerup'
			| 'onpointercancel'
			| 'onwheel'
		>;
		active: boolean;
		small: boolean;
		side: number;
		opacity: number;
		transform: string;
		z: number;
		pick: (event: MouseEvent, id?: ColorRole) => void;
		/** A card of the homepage's wheel: 10% accent, 30% secondary, 60% base, and a long tail. */
		wheel?: boolean;
		/** On the wheel: held above the others, with a button to apply it. */
		raised?: boolean;
		apply?: (event: MouseEvent) => void;
		/** On the wheel: one color takes the whole card, or goes back to its part of it. */
		turn?: Turn;
		/** The color that fills the card in a turn. */
		tint?: string;
	} = $props();
	const labels = { accent: 'Accent', base: 'Base', secondary: 'Secondary' };
	const ids = Object.keys(labels) as ColorRole[];
	const wheelIds: ColorRole[] = ['accent', 'secondary', 'base'];
	const fills = $derived({
		accent: colors[3],
		base: baseSeed ?? colors[0],
		secondary: colors[4] ?? colors[3]
	});
	// The printed cuts are also the hit boundaries. Each layer covers the one below it.
	const print: Record<string, [FontId, number, Cut, Cut]> = {
		Signal: ['geist', 900, 'slope', 'stairs'],
		Ochre: ['source-serif-4', 600, 'arc', 'swell'],
		Bonbon: ['nunito', 900, 'swell', 'arc'],
		Phosphor: ['geist-mono', 600, 'stairs', 'notch'],
		Cobalt: ['geist', 800, 'peak', 'swell'],
		Apricot: ['source-serif-4', 800, 'arc', 'slope'],
		Voltage: ['geist', 900, 'notch', 'peak'],
		Marble: ['source-serif-4', 450, 'slope', 'arc'],
		Ultraviolet: ['nunito', 900, 'swell', 'swell'],
		Riviera: ['source-serif-4', 800, 'swell', 'peak'],
		Rainbow: ['nunito', 900, 'arc', 'swell'],
		Diazo: ['geist-mono', 550, 'peak', 'stairs'],
		Acid: ['geist', 900, 'notch', 'peak'],
		Dusk: ['geist', 550, 'arc', 'peak'],
		Mix: ['geist', 700, 'peak', 'arc']
	};
	const design = $derived(print[name] ?? print.Mix);
	const under = $derived(fills.accent === fills.base ? ink(fills.accent) : fills.base);
	const cut = (index: number) =>
		index ? `polygon(${cuts[design[index === 1 ? 2 : 3]]},100% 100%,0 100%)` : undefined;

	let card: HTMLDivElement;
	$effect(() => {
		if (!turn) return;
		const { to, role: id } = turn;
		const running = untrack(() => (role ? fade(to === 'color') : spread(id, to === 'color')));
		return () => running.forEach((animation) => animation.cancel());
	});
	// What is printed on a single color comes after the color, and goes before it.
	function fade(shown: boolean) {
		const frames = [{ opacity: 0, offset: shown ? 0 : 1 }];
		const timing = { id: 'turn', duration: shown ? 160 : 90, fill: 'both' as const };
		const parts = [...card.querySelectorAll('.single > *, .apply')];
		const texture = { ...timing, pseudoElement: '::after' };
		return [
			...parts.map((part) => part.animate(frames, timing)),
			card.querySelector('.single')!.animate(frames, texture)
		];
	}
	// The color grows out of its own part, from wherever the pointer had moved it.
	function spread(id: ColorRole, grows: boolean) {
		const parts = wheelIds.map((part) => {
			const node = card.querySelector<HTMLElement>(`.print.${part}`)!;
			const [x = 0, y = 0] = getComputedStyle(node).translate.split(' ').map(parseFloat);
			return { node, top: node.offsetTop, x: x || 0, y: y || 0 };
		});
		const at = wheelIds.indexOf(id);
		const { node, x, y } = parts[at];
		const { part, whole } = flood(at, parts, [design[2], design[3]], card.offsetHeight);
		const frame = (shape: typeof part, move: string, color: string) => ({
			clipPath: polygon(shape),
			translate: move,
			backgroundColor: '#' + color,
			// Paint around the part's own box: the clip above is what limits it.
			boxShadow: `0 0 0 600px #${color}`,
			zIndex: 1
		});
		const frames = [frame(part, `${x}px ${y}px`, fills[id]), frame(whole, '0px 0px', tint!)];
		const timing = { id: 'turn', duration: 400, fill: 'both' as const };
		return [
			node.animate(grows ? frames : frames.reverse(), {
				...timing,
				easing: 'cubic-bezier(0.45, 0, 0.3, 1)'
			}),
			...[...node.children].map((art) =>
				art.animate([{ opacity: 0, offset: grows ? 1 : 0 }], {
					...timing,
					duration: 160,
					delay: grows ? 0 : 240
				})
			)
		];
	}
</script>

<div
	class="swatch"
	bind:this={card}
	class:turning={!!turn}
	class:small
	class:active
	class:wheel
	class:raised
	class:palette={wheel && !role}
	aria-hidden={opacity <= 0}
	style:opacity={Math.max(0, opacity)}
	style:visibility={opacity <= 0 ? 'hidden' : 'visible'}
	style:transform
	style:z-index={z}
	style:background={'#' + (role ? fills.accent : wheel ? fills.base : fills.secondary)}
	style:--side={side}
>
	{#if role}
		<button
			type="button"
			class="single"
			{...controls}
			aria-label={`${name}, ${labels[role]} #${colors[0]}`}
			aria-pressed={active}
			tabindex={active && (!apply || custom) ? 0 : -1}
			onclick={(e) => pick(e)}
			style:color={'#' + colors[2]}
		>
			<span class="kind">{active ? labels[role] : String(serial).padStart(2, '0')}</span>
			<strong>{name}</strong>
			{#if custom}<span class="rainbow">+</span>{:else}
				<svg class="rings" viewBox="0 0 90 84" fill="none" stroke="currentColor" aria-hidden="true">
					{#each [0, 1, 2, 3, 4, 5, 6, 7] as n (n)}<ellipse
							cx="45"
							cy="42"
							rx={36 - n * 2}
							ry="35"
							transform={`rotate(${n * 15} 45 42)`}
						/>{/each}
				</svg>
			{/if}
			{#if active}<span class="hex">{wheel && custom ? 'Edit' : '#' + colors[0]}</span>{/if}
		</button>
	{:else if wheel}
		<!-- The print moves under the pointer; the buttons over it, cut alike, stay where they are. -->
		{#each wheelIds as id, index (id)}
			<div
				class="print {id}"
				aria-hidden="true"
				style:background={'#' + fills[id]}
				style:clip-path={cut(index)}
			>
				{#if id === 'accent'}
					<span class="index" style:color={'#' + ink(fills.accent)}>
						{String(serial).padStart(2, '0')}
					</span>
				{:else if id === 'secondary'}
					{@render mark(
						fills.secondary === fills.base ? ink(fills.secondary) : fills.base,
						fills.accent === fills.secondary ? ink(fills.secondary) : fills.accent
					)}
				{:else if id === 'base'}
					<span class="name" style:color={'#' + ink(fills.base)} style:--letters={name.length}>
						{name}
					</span>
				{/if}
			</div>
		{/each}
		{#each wheelIds as id, index (id)}
			<button
				type="button"
				class={id}
				data-role={id}
				{...controls}
				aria-hidden={!active}
				tabindex={active ? 0 : -1}
				aria-label={`Edit ${labels[id]} #${fills[id]} in ${name}`}
				style:color={'#' + ink(fills[id])}
				style:clip-path={cut(index)}
				onclick={(event) => pick(event, id)}
			></button>
		{/each}
		{@render select()}
	{:else}
		{#each ids as id, index (id)}
			{@const fill = fills[id]}
			<button
				type="button"
				class={id}
				data-role={id}
				{...controls}
				aria-hidden={!active}
				tabindex={active ? 0 : -1}
				aria-label={`Edit ${labels[id]} #${fill} in ${name}`}
				style:background={'#' + fill}
				style:color={'#' + ink(fill)}
				style:clip-path={cut(index)}
				onclick={(event) => pick(event, id)}
			>
				{#if id === 'accent'}
					<span class="edition">{String(serial).padStart(2, '0')}</span>
					{@render mark(under, fills.secondary)}
					<strong style:font-family={family(design[0])} style:font-weight={design[1]}>
						{name}
					</strong>
				{/if}
				<span class="region">{labels[id]}<Icon img={ArrowUpRight} size={13} /></span>
			</button>
		{/each}
		{@render select()}
	{/if}
	{#if apply && active}
		<button
			type="button"
			class="apply"
			data-role="apply"
			tabindex="0"
			{...controls}
			aria-label="Apply color"
			title="Apply color"
			onclick={apply}
		>
			<Icon img={Check} size={22} />
		</button>
	{/if}
</div>

{#snippet select()}
	<button
		type="button"
		class="select"
		aria-hidden={active}
		{...controls}
		tabindex="-1"
		aria-label={`Select ${name}`}
		onclick={(e) => pick(e)}
	></button>
{/snippet}

{#snippet mark(fill: string, spot: string)}
	<svg
		class="mark"
		viewBox="0 0 52 36"
		aria-hidden="true"
		fill={'#' + fill}
		style:--spot={'#' + spot}
	>
		{#if name === 'Signal'}<path d="M2 32 21 3h12L14 32zm17 0L38 3h12L31 32z" /><circle
				cx="43"
				cy="26"
				r="6"
				fill="var(--spot)"
			/>
		{:else if name === 'Ochre'}<circle cx="26" cy="17" r="16" /><path
				fill="var(--spot)"
				d="M1 29Q24 4 51 29v4H1z"
			/>
		{:else if name === 'Bonbon'}{#each [0, 1, 2, 3, 4, 5] as n (n)}<circle
					cx="26"
					cy="8"
					r="7.6"
					transform={`rotate(${n * 60} 26 18)`}
				/>{/each}<circle cx="26" cy="18" r="6" fill="var(--spot)" />
		{:else if name === 'Phosphor'}{#each [12, 22, 32, 14, 26, 17, 9] as h, i (i)}<rect
					x={4 + i * 6.5}
					y={18 - h / 2}
					width="4"
					height={h}
				/>{/each}
		{:else if name === 'Cobalt'}<path d="M1 32 18 2l9 15 8-11 16 26Z" /><circle
				cx="36"
				cy="11"
				r="8"
				fill="var(--spot)"
			/><path d="M14 32 31 16l18 16Z" />
		{:else if name === 'Apricot'}<circle cx="23" cy="21" r="14" /><path
				fill="var(--spot)"
				d="M24 10Q27 -4 45 3Q36 14 24 10"
			/>
		{:else if name === 'Voltage'}<path d="M21 1h21L26 14h13L9 36l10-17H8z" />
		{:else if name === 'Marble'}<path
				d="M7 32V20a19 19 0 0 1 38 0v12H35V20a9 9 0 0 0-18 0v12Z"
			/><circle cx="26" cy="25" r="6" fill="var(--spot)" />
		{:else if name === 'Ultraviolet'}<path
				d="M20 0Q20 18 39 18Q20 18 20 36Q20 18 1 18Q20 18 20 0"
			/><path fill="var(--spot)" d="M41 1Q41 10 51 10Q41 10 41 20Q41 10 31 10Q41 10 41 1" />
		{:else if name === 'Riviera'}<circle cx="25" cy="14" r="12" fill="var(--spot)" /><path
				d="M1 19Q13 11 26 19T51 19v6Q39 33 26 25T1 25zm0 10Q13 21 26 29T51 29v4H1z"
			/>
		{:else if name === 'Rainbow'}<path d="M1 34a25 25 0 0 1 50 0h-8a17 17 0 0 0-34 0Z" /><path
				fill="var(--spot)"
				d="M13 34a13 13 0 0 1 26 0h-7a6 6 0 0 0-12 0Z"
			/>
		{:else if name === 'Diazo'}<path fill-rule="evenodd" d="M3 33 46 2v31Zm17-6h20V13Z" />
		{:else if name === 'Acid'}<path d="M2 32 16 4h9L11 32zm14 0L30 4h9L25 32z" /><path
				fill="var(--spot)"
				d="M30 32 44 4h8L38 32Z"
			/>
		{:else if name === 'Dusk'}<path d="M37 29A16 16 0 1 1 19 2a16 16 0 0 0 18 27" /><circle
				cx="37"
				cy="11"
				r="6"
				fill="var(--spot)"
			/>
		{:else}<circle cx="18" cy="18" r="15" /><circle
				cx="34"
				cy="18"
				r="15"
				fill="var(--spot)"
			/>{/if}
	</svg>
{/snippet}

<style>
	.swatch {
		position: absolute;
		left: 50%;
		bottom: -94px;
		translate: -50%;
		width: 140px;
		height: 312px;
		transform-origin: 50% calc(100% - 25px);
		isolation: isolate;
		border-radius: 9px;
		overflow: hidden;
		box-shadow:
			0 2px 6px #0005,
			0 8px 25px #0002;
		--step: 57px;
		--start: 110px;
	}
	.small {
		width: 114px;
		height: 278px;
		bottom: -88px;
		--step: 50px;
		--start: 97px;
	}
	button {
		position: absolute;
		inset: 0;
		width: 100%;
		text-align: center;
		pointer-events: auto;
		touch-action: pan-y pinch-zoom;
		-webkit-tap-highlight-color: transparent;
		padding: 0;
		display: block;
		font:
			550 13px/1.1 system-ui,
			sans-serif;
		cursor: grab !important;
	}
	.active button:not(.single) {
		cursor: pointer !important;
	}
	button:active {
		cursor: grabbing !important;
	}
	.swatch:after {
		content: '';
		position: absolute;
		inset: 0;
		pointer-events: none;
		border-radius: inherit;
		box-shadow:
			inset 0 0 0 1px #0002,
			inset 0 1px 2px #fff6;
		background:
			linear-gradient(112deg, #ffffff12, transparent 58%, #0001),
			repeating-linear-gradient(35deg, #00000008 0 1px, transparent 1px 3px);
	}
	.select {
		background: transparent;
	}
	.active .select {
		pointer-events: none;
	}
	.accent {
		height: calc(var(--start) + 12px);
	}
	.base {
		height: calc(var(--step) + 12px);
		top: var(--start);
	}
	.secondary {
		height: calc(var(--step) + 16px);
		top: calc(var(--start) + var(--step));
	}
	.edition {
		position: absolute;
		left: 10px;
		top: 11px;
		font:
			550 11px/1 ui-monospace,
			monospace;
		font-variant-numeric: tabular-nums;
	}
	.mark {
		position: absolute;
		top: 9px;
		left: 50%;
		translate: -50% 0;
		height: 36px;
	}
	strong {
		position: absolute;
		top: 50px;
		left: 0;
		right: 0;
		font: 800 21px/1.1 system-ui;
		letter-spacing: -0.04em;
		text-transform: capitalize;
	}
	.region {
		position: absolute;
		top: calc(var(--step) / 2 + 3px);
		translate: 0 -50%;
		width: 100%;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		opacity: 0;
	}
	.active .region {
		opacity: 1;
	}
	.accent .region {
		top: calc(var(--start) - 17px);
	}
	.small .mark {
		height: 30px;
	}
	.small strong {
		top: 43px;
		font-size: 18px;
	}
	.swatch:not(.active) strong {
		transform: translateX(calc(var(--side) * 17%)) scale(0.83);
	}
	.small:not(.active) strong {
		transform: translateX(calc(var(--side) * 21%)) scale(0.76);
	}
	.small .region {
		font-size: 12px;
		gap: 3px;
	}
	.active button:focus-visible .region,
	.active button:hover .region {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	button:focus-visible {
		outline: none;
	}
	.active button:focus-visible .region {
		outline: 2px solid currentColor;
		outline-offset: 5px;
		width: fit-content;
		left: 50%;
		translate: -50% -50%;
		border-radius: 1px;
	}
	.single {
		background: transparent;
	}
	.kind,
	.hex {
		position: absolute;
		left: 0;
		right: 0;
		top: 19px;
		font:
			550 12px/1.1 ui-monospace,
			monospace;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}
	.hex {
		top: calc(var(--start) + var(--step) + 18px);
		font-size: 14px;
	}
	.rings,
	.rainbow {
		position: absolute;
		top: calc(var(--start) - 24px);
		width: 76px;
		height: 76px;
		left: 50%;
		translate: -50% 0;
	}
	.single:not([aria-pressed='true']) .kind {
		left: auto;
		right: auto;
		translate: -50%;
		margin-left: calc(var(--side) * 8px);
	}
	.rings {
		opacity: 0.68;
	}
	.rainbow {
		background: conic-gradient(#ff6685, #ffdb77, #56de94, #5296ff, #e977ff, #ff6685);
		border-radius: 50%;
		box-shadow: 0 1px 3px #0003;
		display: grid;
		place-items: center;
		font-size: 32px;
		font-weight: 600;
		color: #18181b;
	}
	.single:focus-visible strong {
		text-decoration: underline;
		text-underline-offset: 4px;
	}
	/* The homepage's wheel, with the same card and pivot as the design samples in Samples.svelte. */
	.wheel {
		--tail: 160px;
		--start: 27px;
		--step: 54px;
		width: 136px;
		height: calc(220px + var(--tail));
		bottom: calc(-103px - var(--tail));
		transform-origin: 50% 1040px;
		border-radius: 10px;
		transition: translate 260ms cubic-bezier(0.3, 1.35, 0.5, 1);
	}
	.wheel.raised {
		translate: -50% calc(-1 * var(--raise, 56px));
		box-shadow:
			0 2px 5px #0003,
			0 18px 40px #0006;
	}
	/* A palette: its colors, their cuts, its mark, and its name in the type the wheel's owner sets
	 * (`--palette-*`). No stripes, just the card's edge. */
	.palette {
		--type: 20px;
		--room: 120px;
	}
	.name {
		position: absolute;
		top: 15px;
		left: 0;
		right: 0;
		text-align: center;
		white-space: nowrap;
		font-family: var(--palette-font, system-ui);
		font-weight: var(--palette-weight, 700);
		font-style: var(--palette-slant, normal);
		text-transform: var(--palette-case, none);
		letter-spacing: -0.04em;
		line-height: 1.15;
		/* Long names get smaller rather than cut: `--palette-wide` is a letter's width in ems. */
		font-size: min(var(--type), var(--room) / (var(--letters) * var(--palette-wide, 0.6)));
	}
	/* Like the numbers on single colors, and like those gone from the raised card. */
	.index {
		position: absolute;
		top: 8px;
		inset-inline: 0;
		font:
			550 11px/1 ui-monospace,
			monospace;
		letter-spacing: 0.04em;
		text-align: center;
		transition: opacity 160ms;
	}
	.raised .index {
		opacity: 0;
	}
	/* Over a color that fills the card. The stripes belong to what is printed on single colors. */
	.wheel:after {
		z-index: 2;
		background: none;
	}
	.wheel .single::after {
		content: '';
		position: absolute;
		inset: 0;
		background:
			linear-gradient(112deg, #ffffff12, transparent 58%, #0001),
			repeating-linear-gradient(35deg, #00000008 0 1px, transparent 1px 3px);
	}
	.palette .accent {
		height: calc(var(--start) + 14px);
	}
	.palette .secondary {
		top: calc(var(--start) - 6px);
		height: calc(var(--step) + 26px);
	}
	.palette .base {
		top: calc(var(--start) + var(--step) - 6px);
		height: auto;
		bottom: 0;
	}
	/* Wider than the card, so a cut can also move sideways. */
	.palette :is(.print, button):not(.select) {
		inset-inline: -10px;
		width: auto;
	}
	.print {
		position: absolute;
		pointer-events: none;
	}
	.print,
	.palette button,
	.palette .mark {
		transition:
			translate 320ms cubic-bezier(0.3, 1.4, 0.5, 1),
			filter 160ms,
			scale 320ms cubic-bezier(0.3, 1.4, 0.5, 1),
			rotate 320ms cubic-bezier(0.3, 1.4, 0.5, 1);
	}
	.palette .mark {
		translate: -50% 0;
		top: 13px;
		height: 41px;
	}
	/* Only the raised card answers the pointer. A color grows toward its neighbors, and its button
	 * with it, so the pointer never falls out of it. */
	@media (hover: hover) {
		.palette.raised:not(.turning) {
			&:has(button.accent:hover) .secondary {
				translate: 5px 7px;
			}
			&:has(button.secondary:hover) {
				.secondary {
					translate: -3px -3px;
				}
				.base {
					translate: 5px 6px;
				}
				.secondary .mark {
					scale: 1.12;
					rotate: -6deg;
				}
			}
			&:has(button.base:hover) {
				.base {
					translate: -5px -6px;
				}
			}
		}
	}
	/* For the keyboard, a ring inside the color. */
	.palette button:focus-visible::after {
		content: '';
		position: absolute;
		inset: 15px 15px 17px;
		border: 2px solid currentColor;
		border-radius: 7px;
	}
	.palette button.accent:focus-visible::after {
		inset-block: 4px 21px;
		border-radius: 8px 8px 3px 3px;
	}
	.palette button.base:focus-visible::after {
		top: 12px;
		bottom: auto;
		height: 91px;
	}
	/* The owner of the wheel marks itself while a pointer is in use: focus that a script moves
	 * shows no ring then. */
	:global([data-pointer]) .wheel button:focus-visible {
		outline: none;
	}
	:global([data-pointer]) .palette button:focus-visible::after {
		content: none;
	}
	/* Pressed: the color gives way a little. */
	.palette.raised:not(.turning):has(button.accent:active) .print.accent,
	.palette.raised:not(.turning):has(button.secondary:active) .print.secondary,
	.palette.raised:not(.turning):has(button.base:active) .print.base {
		filter: brightness(0.94);
	}
	.palette.raised:not(.turning):has(button.secondary:active) .secondary .mark {
		scale: 0.94;
		rotate: none;
		transition-duration: 90ms;
	}
	.apply {
		inset: auto;
		top: 130px;
		left: 50%;
		translate: -50% 0;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		opacity: 0;
		border-radius: 50%;
		color: #fff;
		background: #18181b;
		box-shadow:
			0 0 0 2px #fff,
			0 3px 10px #0006;
		cursor: pointer !important;
		transition: opacity 120ms;
	}
	.raised .apply {
		opacity: 1;
	}
	.apply:hover {
		background: #3f3f46;
	}
	.apply:focus-visible {
		outline: 2px solid #2563eb;
		outline-offset: 2.5px;
	}
	.wheel .kind,
	.wheel .single:not([aria-pressed='true']) .kind {
		inset-inline: 0;
		top: 12px;
		margin: 0;
		translate: none;
		font-size: 11px;
	}
	.wheel .single strong {
		top: 28px;
	}
	/* Every name stands over its own rings. */
	.wheel:not(.active) .single strong {
		transform: scale(0.83);
	}
	.wheel :is(.rings, .rainbow) {
		top: 55px;
		width: 52px;
		height: 52px;
	}
	.wheel .hex {
		top: 110px;
		font-size: 12px;
	}
	.wheel.small {
		--start: 23px;
		--step: 43px;
		width: 93px;
		height: calc(180px + var(--tail));
		bottom: calc(-85px - var(--tail));
		transform-origin: 50% 570px;
	}
	.palette.small {
		--type: 15.5px;
		--room: 82px;
	}
	.palette.small .index {
		top: 7px;
		font-size: 10px;
	}
	.palette.small .name {
		top: 13px;
	}
	.palette.small .mark {
		height: 32px;
	}
	.palette.small button.base:focus-visible::after {
		top: 11px;
		height: 66px;
	}
	.wheel.small strong {
		font-size: 15px;
	}
	.wheel.small .apply {
		top: 102px;
	}
	.wheel.small .kind,
	.wheel.small .single:not([aria-pressed='true']) .kind {
		top: 9px;
		font-size: 10px;
	}
	.wheel.small .single strong {
		top: 23px;
	}
	.wheel.small :is(.rings, .rainbow) {
		top: 43px;
		width: 40px;
		height: 40px;
	}
	.wheel.small .hex {
		top: 87px;
		font-size: 11px;
	}
	@media (prefers-reduced-motion: reduce) {
		.wheel,
		.print,
		.palette button,
		.palette .mark,
		.index,
		.apply {
			transition: none;
		}
		.palette.raised :is(.print, button) {
			translate: none !important;
		}
		.palette .print .mark {
			scale: none !important;
			rotate: none !important;
		}
	}
</style>
