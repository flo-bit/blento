<script lang="ts" module>
	import { contrast } from '@atmo-dev/kit/page-theme';
	import { ink, rgb, type Swatch } from '#lib/page-editor/design/catalog.ts';
	import { cuts, type Cut } from '#lib/page-editor/design/paint-turn.ts';
	import Mark, { edges } from './SwitcherMark.svelte';
	import type { LayoutId } from './SwitcherLayouts.ts';

	const specimens: Record<string, [Cut, Cut]> = {
		Swiss: ['slope', 'stairs'],
		Wobbly: ['swell', 'swell'],
		Paperback: ['arc', 'swell'],
		Candy: ['swell', 'arc'],
		Terminal: ['stairs', 'notch'],
		Blueprint: ['peak', 'stairs'],
		Scrapbook: ['arc', 'slope'],
		Brutalist: ['notch', 'peak'],
		Museum: ['slope', 'arc'],
		Midnight: ['arc', 'peak'],
		Postcard: ['swell', 'slope']
	};
	const cut = (edge: Cut) => `polygon(${cuts[edge]},100% 100%,0 100%)`;

	// Keep the paper and accent as the two printing inks. If a custom mix loses the
	// silhouette, use contrasting ink; for one-color Phosphor use a tint for detail.
	export function printInks([paper, , text, accent, field = accent]: Swatch) {
		const primary = contrast(rgb(paper), rgb(field)) < 4.5 ? ink(field) : paper;
		const close = (other: string) => {
			const a = rgb(accent);
			const b = rgb(other);
			return Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b) < 70;
		};
		return {
			index: ink(accent),
			name: contrast(rgb(text), rgb(paper)) < 4.5 ? ink(paper) : text,
			primary,
			detail:
				close(field) || close(primary)
					? `color-mix(in srgb, #${primary} 55%, var(--spot))`
					: 'var(--pop)'
		};
	}
</script>

<script lang="ts">
	let {
		id,
		name,
		number,
		inks,
		lowercase,
		own = !id
	}: {
		id?: LayoutId;
		lowercase: boolean;
		name: string;
		number: number;
		inks: ReturnType<typeof printInks>;
		/** Set the name in the card's own type rather than the page's. */
		own?: boolean;
	} = $props();
	const [top, bottom] = $derived(id ? edges[id] : (specimens[name] ?? specimens.Swiss));
</script>

<span class="face" aria-hidden="true">
	<span class="index" style:color={'#' + inks.index}>{String(number).padStart(2, '0')}</span>
	<span class="field" style:clip-path={cut(top)}>
		<span class="mark" style:color={'#' + inks.primary} style:--detail={inks.detail}>
			{#if id}
				<Mark {id} />
			{:else}
				<span class="type" class:lowercase>Aa<span>.</span></span>
			{/if}
		</span>
	</span>
	<span class="paper" style:clip-path={cut(bottom)}>
		<span class="label" class:own style:color={'#' + inks.name} style:--letters={name.length}>
			{name}
		</span>
	</span>
</span>

<style>
	/* Match the cut positions, type, and rim of PaintSample's palette. The entire
	   sheet is a single button here; none of these cuts are separate hit areas. */
	.face {
		position: absolute;
		inset: 0;
		background: inherit;
		text-align: center;
		pointer-events: none;
		--start: 27px;
		--step: 54px;
		--type: 20px;
		--room: 120px;
		--mark: 41px;
	}
	.face::before {
		content: '';
		position: absolute;
		inset: 0 0 auto;
		height: calc(var(--start) + 10px);
		background: var(--pop);
	}
	.index {
		position: absolute;
		top: 8px;
		inset-inline: 0;
		font:
			550 11px/1 ui-monospace,
			monospace;
		letter-spacing: 0.04em;
		transition: opacity 160ms;
	}
	:global([data-raised]) .index {
		opacity: 0;
	}
	.field,
	.paper {
		position: absolute;
		inset-inline: -10px;
		bottom: 0;
	}
	.field {
		top: calc(var(--start) - 6px);
		background: var(--spot);
	}
	.mark {
		position: absolute;
		inset-inline: 0;
		top: 13px;
		height: var(--mark);
		display: flex;
		justify-content: center;
		align-items: center;
	}
	.type {
		font: var(--slant) var(--weight) calc(var(--mark) * 1.1)/1 var(--heading);
		text-transform: var(--case);
		letter-spacing: var(--tracking);
		text-box: trim-both cap alphabetic;
	}
	.type.lowercase {
		text-box: trim-both ex alphabetic;
	}
	.type span {
		color: var(--detail);
	}
	.paper {
		top: calc(var(--start) + var(--step) - 6px);
		background: inherit;
	}
	.label {
		position: absolute;
		top: 15px;
		inset-inline: 0;
		white-space: nowrap;
		font: var(--palette-slant) var(--palette-weight)
			min(var(--type), var(--room) / (var(--letters) * var(--palette-wide)))/1.15
			var(--palette-font);
		text-transform: var(--palette-case);
		letter-spacing: -0.04em;
	}
	/* A style's name is set in that style's own type, whatever is on the page. */
	.label.own {
		font: var(--slant) var(--weight)
			min(var(--type), var(--room) / (var(--letters) * var(--wide, 0.57)))/1.15 var(--heading);
		text-transform: var(--case);
		letter-spacing: var(--tracking);
	}
	:global(.small) .face {
		--start: 23px;
		--step: 43px;
		--type: 15.5px;
		--room: 82px;
		--mark: 32px;
	}
	:global(.small) .index {
		top: 7px;
		font-size: 10px;
	}
	:global(.small) .mark {
		top: 11px;
	}
	:global(.small) .label {
		top: 13px;
	}
	@media (prefers-reduced-motion: reduce) {
		.index {
			transition: none;
		}
	}
</style>
