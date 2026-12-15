<script lang="ts">
	import type { Snippet } from 'svelte';
	import { buttonLooks, type ButtonLook } from './looks.ts';
	import { safeHref } from '../../safe.ts';
	let {
		look: id,
		label,
		description,
		icon = false,
		size = 'auto',
		onclick,
		ariaLabel,
		href,
		rowId,
		children
	}: {
		look: ButtonLook;
		label: string;
		description?: string;
		icon?: boolean;
		size?: 'auto' | 'wide' | 'big' | 'grid' | 'preview';
		onclick?: () => void;
		ariaLabel?: string;
		href?: string;
		rowId?: string;
		children?: Snippet;
	} = $props();
	const look = $derived(buttonLooks[id]);
	const external = $derived(/^https?:/i.test(safeHref(href) ?? ''));
</script>

<!-- Only the native button gets a handler. The editor and picker use a plain span. -->
<!-- svelte-ignore a11y_no_static_element_interactions (onclick always selects the button tag) -->
<svelte:element
	this={onclick ? 'button' : href !== undefined ? 'a' : 'span'}
	type={onclick ? 'button' : undefined}
	id={rowId}
	href={safeHref(href)}
	target={external ? '_blank' : undefined}
	rel={external ? 'noopener noreferrer' : undefined}
	class="action"
	data-look={look}
	data-action={id}
	class:long={label.length > 15 || icon || !!description}
	class:detail={!!description}
	class:verbose={label.length > 28}
	data-size={size}
	aria-label={ariaLabel}
	{onclick}
>
	{#if look === 'Brackets'}<i aria-hidden="true">[</i>{/if}
	{#if look === 'Index'}<span class="rule" aria-hidden="true"></span>{/if}
	{#if icon}<svg class="star" aria-hidden="true" viewBox="0 0 24 24" fill="currentColor">
			<path
				d="M12 0C13.5 9 15 10.5 24 12C15 13.5 13.5 15 12 24C10.5 15 9 13.5 0 12C9 10.5 10.5 9 12 0Z"
			/>
		</svg>{/if}
	<span class="word">
		{#if children}{@render children()}{:else}{label}{/if}{#if description}<span class="description">
				{description}
			</span>{/if}
	</span>
	{#if look === 'Brackets'}<i aria-hidden="true">]</i>{/if}
	{#if ['Arrow row', 'Split', 'Billboard', 'Index'].includes(look)}
		<span class="end" aria-hidden="true">
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">
				<path d="M2 12h19M12 3l9 9-9 9" />
			</svg>
		</span>
	{/if}
</svelte:element>

<style>
	.action {
		--t: 220ms cubic-bezier(0.2, 0.7, 0.25, 1);
		display: inline-flex;
		position: relative;
		align-items: center;
		justify-content: center;
		gap: 0.55em;
		max-width: 100%;
		width: fit-content;
		min-height: 46px;
		padding: 0.78em 1.45em;
		color: var(--ink);
		font: 600 16px/1.2 var(--theme-font-body, system-ui);
		letter-spacing: -0.025em;
		text-align: center;
		text-decoration: none;
		white-space: normal;
	}
	:is(a, button).action {
		cursor: pointer;
		touch-action: manipulation;
		-webkit-tap-highlight-color: transparent;
		transition:
			transform var(--t),
			background-color var(--t),
			color var(--t),
			box-shadow var(--t),
			filter var(--t);
		scroll-margin-block: 150px;
	}
	.word {
		min-width: 0;
		overflow-wrap: anywhere;
		text-wrap: balance;
		transition: transform var(--t);
	}
	.star,
	.end,
	i {
		flex: none;
	}
	.star {
		width: 1em;
	}
	.end {
		display: grid;
		place-items: center;
	}
	.end svg {
		width: 1.45em;
		transition: transform var(--t);
	}
	.action:focus-visible {
		outline: 3px solid var(--focus);
		outline-offset: 6px;
	}
	.action[data-size='wide']:not(
			:is(
				[data-look='Underline'],
				[data-look='Editorial'],
				[data-look='Marker'],
				[data-look='Brackets'],
				[data-look='Orbit']
			)
		) {
		width: 100%;
		min-height: 56px;
	}
	[data-size='big'] {
		font-size: clamp(20px, 3vw, 34px);
		padding: 1em;
		min-height: 80px;
	}
	[data-size='big']:not(
		:is(
			[data-look='Underline'],
			[data-look='Editorial'],
			[data-look='Marker'],
			[data-look='Brackets'],
			[data-look='Orbit']
		)
	) {
		width: 100%;
		align-self: stretch;
	}
	[data-look='Classic'] {
		background: var(--ink);
		color: var(--paper);
		border-radius: 0.58em;
	}
	[data-look='Pill'] {
		background: var(--pop);
		color: var(--on);
		border-radius: 100vmax;
		padding-inline: 1.8em;
	}
	[data-look='Hairline'] {
		border: 1px solid;
		border-radius: 0.2em;
		font-weight: 500;
		letter-spacing: 0;
	}
	[data-look='Soft'] {
		background: color-mix(in srgb, var(--tone) 12%, transparent);
		color: var(--tone);
		border-radius: 1em;
	}
	[data-look='Underline'],
	[data-look='Marker'],
	[data-look='Editorial'] {
		padding: 0.35em 0;
		font-size: 1.25rem;
	}
	[data-look='Underline'] .word {
		background: linear-gradient(currentColor 0 0) 0 100%/100% 2px no-repeat;
		padding-block: 0.15em;
		transition: background-size var(--t);
	}
	[data-look='Editorial'] {
		font:
			italic 400 clamp(30px, 3.8vw, 48px)/1 Georgia,
			serif;
		letter-spacing: -0.055em;
		padding-inline: 0.1em;
	}
	[data-look='Editorial'][data-size='big'] {
		font-size: clamp(44px, 6vw, 78px);
	}
	[data-look='Marker'] .word {
		background: linear-gradient(color-mix(in srgb, var(--pop) 50%, transparent) 0 0) 0 95%/100% 42%
			no-repeat;
		transition: background-size var(--t);
		padding-inline: 0.2em;
		transform: rotate(-2deg);
		font-weight: 800;
		letter-spacing: -0.05em;
	}
	[data-look='Brackets'] {
		padding: 0.45em;
		font: 500 14px/1.3 var(--theme-font-mono, monospace);
		text-transform: uppercase;
		letter-spacing: 0.06em;
		gap: 1em;
	}
	i {
		font: inherit;
		font-size: 1.5em;
		color: var(--tone);
		transition: transform var(--t);
	}
	[data-look='Arrow row'],
	[data-look='Index'],
	[data-look='Billboard'],
	[data-look='Split'] {
		width: 100%;
		text-align: left;
	}
	[data-look='Index'] {
		padding-inline: 0;
		font:
			normal 1.27rem/1.2 Georgia,
			serif;
		letter-spacing: -0.03em;
	}
	.rule {
		order: 1;
		flex: 1 0 1em;
		border-bottom: 2px dotted;
		opacity: 0.5;
		align-self: center;
		transform: translateY(0.32em);
	}
	[data-look='Index'] .end {
		margin-right: 0.4em;
		order: 2;
		font-size: 0.62em;
		transform: rotate(-45deg);
	}
	[data-look='Arrow row'] {
		border-bottom: 1px solid;
		padding-inline: 0;
		font-size: 1.14rem;
	}
	[data-look='Arrow row'] .end,
	[data-look='Split'] .end,
	[data-look='Billboard'] .end {
		margin-left: auto;
	}
	[data-look='Split'] {
		border-radius: 100vmax;
		background: var(--ink);
		color: var(--paper);
		padding: 0 0 0 1.4em;
		gap: 0.8em;
	}
	[data-look='Split'] .word {
		padding-block: 0.8em;
	}
	[data-look='Split'] .end {
		width: 3.3em;
		min-height: 3.3em;
		align-self: stretch;
		border-left: 1px solid color-mix(in srgb, currentColor 35%, transparent);
	}
	[data-look='Billboard'] {
		background: var(--pop);
		color: var(--on);
		font-size: clamp(20px, 2vw, 27px);
		line-height: 1;
		font-weight: 800;
		letter-spacing: -0.055em;
		align-items: flex-end;
		min-height: 3.5em;
		padding: 0.65em;
		border-radius: 0.38em;
	}
	[data-look='Billboard'] .end {
		align-self: flex-start;
		transform: rotate(-45deg);
	}
	[data-look='Billboard'][data-size='big'] {
		font-size: clamp(28px, 4vw, 50px);
	}
	[data-look='Keycap'] {
		--edge: color-mix(in srgb, var(--ink) 44%, var(--paper));
		background: linear-gradient(
			var(--key, var(--paper)),
			color-mix(in srgb, var(--key, var(--paper)), var(--ink) 10%)
		);
		color: var(--key-ink, var(--ink));
		border: 1px solid var(--edge);
		border-radius: 0.75em;
		box-shadow:
			inset 0 2px #fff5,
			0 4px color-mix(in srgb, var(--ink) 28%, var(--paper)),
			0 5px var(--edge),
			0 8px 8px #0002;
	}
	[data-look='Sticker'] {
		background: var(--pop);
		color: var(--on);
		border: 2px solid var(--ink);
		border-radius: 0.6em;
		box-shadow: 4px 4px var(--ink);
		font-weight: 800;
		transform: rotate(-3deg);
	}
	[data-look='Ticket'] {
		background: var(--ink);
		color: var(--paper);
		font: 600 14px/1.25 var(--theme-font-mono, monospace);
		letter-spacing: 0.035em;
		text-transform: uppercase;
		padding: 1.2em 2.2em;
		border-radius: 4px;
		mask:
			radial-gradient(circle at 0 50%, transparent 6px, black 6.5px) left/51% 100% no-repeat,
			radial-gradient(circle at 100% 50%, transparent 6px, black 6.5px) right/51% 100% no-repeat;
	}
	[data-look='Ticket']::before,
	[data-look='Ticket']::after {
		content: '';
		position: absolute;
		inset: 0 auto 0 1.2em;
		border-left: 1px dashed;
		opacity: 0.5;
	}
	[data-look='Ticket']::after {
		left: auto;
		right: 1.2em;
	}
	[data-look='Ticket']:focus-visible {
		outline-offset: -4px;
		outline-color: currentColor;
	}
	[data-look='Satin'] {
		background: linear-gradient(170deg, #ffffff8a, transparent 46%, #0001 74%, #fff5), var(--pop);
		color: var(--on);
		box-shadow:
			inset 0 0 0 1px #0002,
			inset 0 2px 3px #fff9,
			inset 0 -3px 4px #0002,
			0 4px 11px color-mix(in srgb, var(--pop) 30%, transparent);
		border-radius: 100vmax;
	}
	[data-look='Orbit'] {
		font:
			italic 1.5rem/1.1 Georgia,
			serif;
		padding: 0.7em 1.2em;
		color: var(--tone);
	}
	[data-look='Orbit']::before,
	[data-look='Orbit']::after {
		content: '';
		position: absolute;
		inset: 0;
		border: 1.5px solid;
		border-radius: 50%;
		transform: rotate(-6deg);
		transition: transform var(--t);
		pointer-events: none;
	}
	[data-look='Orbit']::after {
		transform: rotate(-10deg) scale(1.02, 0.92);
	}
	[data-look='Orbit'].long::before,
	[data-look='Orbit'].long::after {
		border-radius: 40% / 32%;
		transform: rotate(-2deg);
	}
	[data-look='Orbit'].long::after {
		transform: rotate(-4deg) scale(1, 0.95);
	}
	[data-look='Stamp'] {
		font:
			900 1.1rem/1.1 'Arial Black',
			system-ui,
			sans-serif;
		letter-spacing: -0.035em;
		text-transform: uppercase;
		border: 4px double;
		padding: 0.55em 1em;
		color: var(--tone);
		transform: rotate(2deg);
	}
	.description {
		display: block;
		font: 400 clamp(12px, 0.72em, 16px)/1.2 var(--theme-font-body, system-ui);
		letter-spacing: normal;
		text-transform: none;
		margin-top: 0.22em;
		opacity: 0.85;
	}
	/* A row grows with its content. A grid cell cannot grow, so scale with both axes
    and cap the lines instead of making a nested scroll area. */
	.action[data-size='grid'] {
		--scale: clamp(13px, min(9cqw, 26cqh), 23px);
		font-size: var(--scale);
		min-height: min(46px, 100%);
		max-height: 100%;
		padding-block: min(0.75em, 8cqh);
		padding-inline: min(1.35em, 7cqw);
	}
	[data-size='grid'].long {
		--scale: clamp(12px, min(7.5cqw, 19cqh), 18px);
	}
	[data-size='grid'] .word {
		min-height: 0;
		max-height: 100%;
		overflow: clip;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: var(--lines, 2);
		line-clamp: var(--lines, 2);
	}
	[data-size='grid'].detail .word {
		--lines: 3;
	}
	[data-size='grid']:is(
		[data-look='Marker'],
		[data-look='Underline'],
		[data-look='Arrow row'],
		[data-look='Index']
	) {
		padding-inline: 0;
		font-size: calc(var(--scale) * 1.1);
	}
	[data-size='grid'][data-look='Editorial'] {
		padding-inline: 0.1em;
		font-size: clamp(19px, min(14cqw, 52cqh), 58px);
	}
	[data-size='grid'][data-look='Editorial'].long {
		font-size: clamp(16px, min(10cqw, 30cqh), 36px);
	}
	[data-size='grid'][data-look='Billboard'] {
		height: 100%;
		font-size: clamp(16px, min(11cqw, 36cqh), 50px);
		padding: min(0.65em, 6cqw, 14cqh);
	}
	[data-size='grid'][data-look='Billboard'].long {
		font-size: clamp(13px, min(9cqw, 22cqh), 34px);
	}
	[data-size='grid'][data-look='Billboard'].verbose,
	[data-size='grid'][data-look='Editorial'].verbose {
		font-size: clamp(13px, min(7cqw, 17cqh), 32px);
	}
	[data-size='grid'][data-look='Split'] {
		padding-right: 0;
		padding-block: 0;
		gap: 0.45em;
	}
	[data-size='grid'][data-look='Split'] .end {
		min-height: min(3.3em, 96cqh);
		width: min(3.3em, 25cqw);
	}
	[data-size='grid'][data-look='Split'] .word {
		padding-block: min(0.65em, 6cqh);
	}
	[data-size='grid'][data-look='Ticket'] {
		padding-inline: 1.75em;
		font-size: calc(var(--scale) * 0.85);
	}
	[data-size='grid'][data-look='Orbit'] {
		font-size: calc(var(--scale) * 1.22);
		padding: 0.6em 1em;
		max-width: 96%;
	}
	[data-size='grid'][data-look='Brackets'] {
		padding-inline: 0;
		gap: 0.55em;
		font-size: calc(var(--scale) * 0.85);
	}
	[data-size='grid'][data-look='Sticker'],
	[data-size='grid'][data-look='Stamp'] {
		max-width: 94%;
		max-height: 90%;
		min-height: min(44px, 90%);
	}
	@container (height >= 120px) {
		[data-size='grid'].long .word {
			--lines: 4;
		}
	}
	@container (68px <= height < 120px) {
		[data-size='grid'][data-look='Billboard'].verbose.detail {
			padding-block: 6cqh;
			font-size: clamp(13px, min(7cqw, 16cqh), 19px);
		}
		[data-size='grid'][data-look='Billboard'].verbose.detail .word {
			--lines: 4;
		}
	}
	@container (height < 68px) {
		.action[data-size='grid'].detail {
			font-size: 13px;
			padding-block: 2px;
		}
		.action[data-size='grid'].detail:is([data-look='Ticket'], [data-look='Brackets']) {
			font-size: 11px;
		}
		[data-size='grid'].detail .word {
			--lines: 2;
		}
		[data-size='grid'].detail .description {
			margin-top: 0;
		}
	}
	@container (height < 38px) {
		[data-size='grid'] .word {
			--lines: 1 !important;
		}
		[data-size='grid'] .description {
			display: none;
		}
	}
	.action[data-size='preview'] {
		font-size: 19px;
		pointer-events: none;
		min-height: 46px;
		padding-inline: 1em;
	}
	[data-size='preview'][data-look='Editorial'] {
		font-size: 31px;
		padding-inline: 0;
	}
	[data-size='preview'][data-look='Brackets'] {
		font-size: 16px;
		gap: 0.22em;
		padding-inline: 0;
		letter-spacing: 0;
	}
	[data-size='preview'][data-look='Ticket'] {
		font-size: 16px;
		padding: 0.95em 1.65em;
	}
	[data-size='preview'][data-look='Split'] {
		padding: 0 0 0 0.75em;
		gap: 0.45em;
	}
	[data-size='preview'][data-look='Split'] .end {
		width: 2.55em;
		min-height: 2.8em;
	}
	[data-size='preview']:is([data-look='Arrow row'], [data-look='Index']) {
		padding-inline: 0;
		gap: 0.25em;
	}
	[data-size='preview'][data-look='Billboard'] {
		min-height: 62px;
		font-size: 18px;
		gap: 0.2em;
		padding: 0.5em;
	}

	@media (hover: hover) {
		.action:hover {
			transform: translateY(-2px);
			filter: brightness(1.07);
		}
		[data-look='Hairline']:hover,
		[data-look='Stamp']:hover {
			background: var(--ink);
			color: var(--paper);
			border-color: var(--ink);
		}
		[data-look='Soft']:hover {
			background: color-mix(in srgb, var(--tone) 21%, transparent);
		}
		[data-look='Underline']:hover .word {
			background-size: 0 2px;
			background-position: right bottom;
		}
		[data-look='Marker']:hover .word {
			background-size: 100% 100%;
		}
		[data-look='Editorial']:hover,
		[data-look='Index']:hover,
		[data-look='Arrow row']:hover {
			color: var(--tone);
		}
		.action:hover .end svg {
			transform: translateX(0.24em);
		}
		.action:hover i:first-child {
			transform: translateX(0.35em);
		}
		.action:hover i:last-child {
			transform: translateX(-0.35em);
		}
		[data-look='Orbit']:hover::after {
			transform: rotate(5deg);
		}
		[data-look='Sticker']:hover {
			box-shadow: 6px 6px var(--ink);
		}
	}
	.action:active {
		transform: scale(0.96);
		filter: brightness(0.91);
		transition-duration: 60ms;
	}
	[data-look='Keycap']:active {
		transform: translateY(4px);
		box-shadow: 0 1px var(--edge);
	}
	[data-look='Sticker']:active {
		transform: translate(3px, 3px);
		box-shadow: 1px 1px var(--ink);
	}
	@media (prefers-reduced-motion: reduce) {
		.action,
		.action *,
		.action::before,
		.action::after {
			transition: none !important;
		}
		.action:is(:hover, :active) {
			transform: none;
		}
	}
</style>
