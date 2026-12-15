<script lang="ts">
	import { Icon } from '@atmo-dev/kit';
	import { ArrowUpRight } from '@sketchyicons/svelte';
	import { family, ink, type ColorRole, type Swatch } from './catalog.ts';
	import type { FontId } from '@atmo-dev/kit/page-theme';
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
		pick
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
	} = $props();
	const labels = { accent: 'Accent', base: 'Base', secondary: 'Secondary' };
	const ids = Object.keys(labels) as ColorRole[];
	const fills = $derived({
		accent: colors[3],
		base: baseSeed ?? colors[0],
		secondary: colors[4] ?? colors[3]
	});
	// The printed cuts are also the hit boundaries. Each layer covers the one below it.
	const cuts = {
		peak: '0 9px, 30% 0, 72% 11px, 100% 3px',
		slope: '0 0, 100% 12px',
		stairs: '0 10px, 32% 10px, 32% 5px, 67% 5px, 67% 0, 100% 0',
		swell: '0 10px, 10% 12px, 20% 12px, 30% 10px, 60% 2px, 70% 0, 80% 0, 90% 2px, 100% 6px',
		notch: '0 0, 40% 0, 50% 11px, 60% 0, 100% 0',
		arc: '0 12px, 10% 8px, 25% 3px, 40% 1px, 50% 0, 60% 1px, 75% 3px, 90% 8px, 100% 12px'
	};
	type Cut = keyof typeof cuts;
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
		Mix: ['geist', 700, 'peak', 'arc']
	};
	const design = $derived(print[name] ?? print.Mix);
	const under = $derived(fills.accent === fills.base ? ink(fills.accent) : fills.base);
</script>

<div
	class="swatch"
	class:small
	class:active
	aria-hidden={opacity <= 0}
	style:opacity={Math.max(0, opacity)}
	style:visibility={opacity <= 0 ? 'hidden' : 'visible'}
	style:transform
	style:z-index={z}
	style:background={'#' + (role ? fills.accent : fills.secondary)}
	style:--side={side}
>
	{#if role}
		<button
			class="single"
			{...controls}
			aria-label={`${name}, ${labels[role]} #${colors[0]}`}
			aria-pressed={active}
			tabindex={active ? 0 : -1}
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
			{#if active}<span class="hex">#{colors[0]}</span>{/if}
		</button>
	{:else}
		{#each ids as id, index (id)}
			{@const fill = fills[id]}
			<button
				class={id}
				data-role={id}
				{...controls}
				aria-hidden={!active}
				tabindex={active ? 0 : -1}
				aria-label={`Edit ${labels[id]} #${fill} in ${name}`}
				style:background={'#' + fill}
				style:color={'#' + ink(fill)}
				style:clip-path={index
					? `polygon(${cuts[design[index === 1 ? 2 : 3]]},100% 100%,0 100%)`
					: undefined}
				onclick={(event) => pick(event, id)}
			>
				{#if id === 'accent'}
					<span class="edition">{String(serial).padStart(2, '0')}</span>
					<svg
						class="mark"
						viewBox="0 0 52 36"
						aria-hidden="true"
						fill={'#' + under}
						style:--spot={'#' + fills.secondary}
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
						{:else}<circle cx="18" cy="18" r="15" /><circle
								cx="34"
								cy="18"
								r="15"
								fill="var(--spot)"
							/>{/if}
					</svg>
					<strong style:font-family={family(design[0])} style:font-weight={design[1]}>
						{name}
					</strong>
				{/if}
				<span class="region">{labels[id]}<Icon img={ArrowUpRight} size={13} /></span>
			</button>
		{/each}
		<button
			class="select"
			aria-hidden={active}
			{...controls}
			tabindex="-1"
			aria-label={`Select ${name}`}
			onclick={(e) => pick(e)}
		></button>
	{/if}
</div>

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
</style>
