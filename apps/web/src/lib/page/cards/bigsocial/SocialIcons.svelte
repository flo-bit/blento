<script lang="ts">
	import type { Snippet } from 'svelte';
	import { getPageHost, noAction } from '../../context.ts';
	import { safeHref, cellStyle, imageSrc } from '../../safe.ts';
	import type { SocialGroup } from '../../social.ts';
	import { brand, markColor, foreground, linkName } from './marks.ts';
	import SocialMark from './SocialMark.svelte';
	let {
		group,
		row = false,
		active,
		actions,
		onpick
	}: {
		group: SocialGroup;
		row?: boolean;
		active?: number;
		actions?: Snippet<[index: number, title: string, size: number]>;
		onpick?: (index: number, anchor: HTMLButtonElement) => void;
	} = $props();
	const host = getPageHost();
	const qr = host.qr ?? noAction;
	let dialog = $state<HTMLDialogElement>();
	// Keep fractional grid measurements: rounding 143.7px up would promise a
	// third 44px target and let flex wrap it into an invisible extra row.
	let bounds = $state<DOMRectReadOnly>();
	const links = $derived(group.links);
	const look = $derived(group.look ?? 'solid-circle');
	const capacity = $derived(
		bounds
			? Math.max(1, Math.floor((bounds.width + 6) / 50) * Math.floor((bounds.height + 6) / 50))
			: links.length
	);
	// The server can't know the grid size. Keep every real address in its HTML.
	const count = $derived(!row && links.length > capacity ? capacity - 1 : links.length);
	const overflow = $derived(count < links.length);
	// Grow sparse grids without wrapping an extra line or hiding another destination.
	// A list row has no fixed height; keep its targets independent of its own measurements.
	const size = $derived.by(() => {
		if (row || !bounds || overflow || !count) return 44;
		const cols = Math.max(1, Math.min(count, Math.floor((bounds.width + 6) / 50)));
		const rows = Math.ceil(count / cols);
		const pitch = Math.min((bounds.width + 6) / cols, (bounds.height + 6) / rows);
		return Math.max(44, Math.min(88, Math.floor(pitch) - 6));
	});
</script>

<div data-social-icons class:bounded={!row} class:flow={row}>
	<div
		class="marks"
		class:start={group.align === 'start'}
		class:end={group.align === 'end'}
		class:top={group.verticalAlign === 'top'}
		class:bottom={group.verticalAlign === 'bottom'}
		bind:contentRect={bounds}
	>
		{#each links.slice(0, count) as link, i (i)}
			{@const platform = brand(link.platform)}
			{@const title = platform?.title || link.href}
			{@const hex = markColor(link.platform, link.color)}
			{@const style = cellStyle({
				'--social-brand': `#${hex}`,
				'--social-icon': foreground(hex),
				'--social-size': size > 44 ? `${size}px` : undefined
			})}
			{@const classes = ['target', imageSrc(link.image, host) ? 'custom' : look]}
			{#snippet glyph()}<span class="glyph">
					<SocialMark platform={link.platform} image={link.image} />
				</span>{/snippet}
			{#if onpick}
				<div class="relative shrink-0">
					<button
						type="button"
						data-icon-index={i}
						class={classes}
						aria-haspopup="dialog"
						aria-expanded={i === active}
						aria-label="Edit icon {i + 1}: {title}"
						title={linkName(link)}
						{style}
						onclick={(event) => {
							event.stopPropagation();
							onpick?.(i, event.currentTarget);
						}}
					>
						{@render glyph()}
					</button>
					{@render actions?.(i, title, size)}
				</div>
			{:else}
				<a
					aria-label={linkName(link)}
					title={linkName(link)}
					href={safeHref(link.href)}
					target="_blank"
					rel="noopener noreferrer"
					class={classes}
					{style}
					use:qr={{ context: { title, icon: platform?.svg, iconColor: platform?.hex } }}
				>
					{@render glyph()}
				</a>
			{/if}
		{/each}
		{#if overflow}
			{#if onpick}
				<button
					type="button"
					class="target more"
					aria-label="Edit all {links.length} links"
					aria-haspopup="dialog"
					onclick={(event) => {
						event.stopPropagation();
						onpick?.(count, event.currentTarget);
					}}
				>
					+{links.length - count}
				</button>
			{:else}
				<button
					type="button"
					class="target more"
					onclick={() => dialog?.showModal()}
					aria-haspopup="dialog"
					aria-label="Show all {links.length} links, {links.length - count} more"
				>
					+{links.length - count}
				</button>
			{/if}
		{/if}
	</div>
	{#if overflow && !onpick}
		<dialog bind:this={dialog} closedby="any" aria-label="Social links" class="destinations">
			<div class="heading">
				<strong>Social links</strong><button
					type="button"
					onclick={() => dialog?.close()}
					aria-label="Close social links"
				>
					×
				</button>
			</div>
			{#each links as link, i (i)}
				{@const platform = brand(link.platform)}
				<a
					class="detail"
					href={safeHref(link.href)}
					target="_blank"
					rel="noopener noreferrer"
					use:qr={{
						context: {
							title: platform?.title || link.href,
							icon: platform?.svg,
							iconColor: platform?.hex
						}
					}}
				>
					<span class="glyph"><SocialMark platform={link.platform} image={link.image} /></span>
					<span>{linkName(link)}</span>
				</a>
			{/each}
		</dialog>
	{/if}
</div>

<style>
	.bounded {
		height: 100%;
		width: 100%;
		padding: clamp(0px, min(50cqw - 22px, 50cqh - 22px, 5cqmin), 10px);
	}
	:global(.card-inner:has(.card-label)) .bounded {
		padding-top: clamp(0px, 100cqh - 48px, 48px);
	}
	.flow {
		padding-block: 6px;
		min-height: 56px;
	}
	.marks {
		width: 100%;
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		justify-content: center;
		align-content: center;
	}
	.bounded .marks {
		height: 100%;
	}
	.start {
		justify-content: flex-start;
	}
	.end {
		justify-content: flex-end;
	}
	.top {
		align-content: flex-start;
	}
	.bottom {
		align-content: flex-end;
	}
	.target,
	.heading button {
		display: grid;
		place-items: center;
		cursor: pointer;
		width: var(--social-size, 44px);
		height: var(--social-size, 44px);
		flex: none;
		border-radius: 50%;
		color: inherit;
	}
	.target:focus-visible,
	.detail:focus-visible,
	.heading button:focus-visible,
	.target[aria-expanded='true'] {
		outline: 2px solid currentColor;
		outline-offset: 2px;
		box-shadow:
			0 0 0 2px white,
			0 0 0 4px #18181b;
	}
	.glyph {
		display: block;
		width: calc(var(--social-size, 44px) * 24 / 44);
		aspect-ratio: 1;
		flex: none;
	}
	.custom .glyph {
		width: calc(var(--social-size, 44px) * 38 / 44);
	}
	.solid-circle,
	.solid-square {
		background: var(--social-brand);
		color: var(--social-icon);
		box-shadow: inset 0 0 0 1px #8883;
	}
	:is(.soft-circle, .soft-square, .solid-circle, .solid-square) .glyph {
		width: calc(var(--social-size, 44px) * 21 / 44);
	}
	.soft-circle,
	.soft-square,
	.more,
	.detail:hover {
		background: color-mix(in srgb, currentColor 9%, transparent);
	}
	.soft-square,
	.solid-square {
		border-radius: 29%;
	}
	.more {
		font-size: 14px;
		font-weight: 600;
		letter-spacing: -0.03em;
	}
	/* Tint toward the site's ink: black brands stay legible on dark cards, yellow on light ones. */
	.colour .glyph {
		/* Mix in rectangular coordinates so a warm grey theme cannot turn blue logos purple. */
		color: color-mix(in oklab, var(--social-brand) 45%, currentColor);
		color: oklch(from color-mix(in oklab, var(--social-brand) 45%, currentColor) l calc(c * 2) h);
	}
	:global([data-card-surface='accent']) .colour .glyph {
		color: color-mix(in oklab, var(--social-brand) 20%, currentColor);
	}
	.colour .glyph:has(:global([data-mark='snapchat']), :global([data-mark='buymeacoffee'])) {
		color: inherit;
	}
	:global([data-card-surface='transparent']) .marks {
		color: var(--theme-text, inherit);
	}
	.destinations {
		position: fixed;
		inset: 0;
		margin: auto;
		width: min(92vw, 26rem);
		max-height: 80dvh;
		overflow: auto;
		overscroll-behavior: contain;
		border-radius: var(--theme-card-radius, 20px);
		padding: 0 16px 16px;
		background: var(--theme-page-bg, white);
		color: var(--theme-text, #18181b);
		font: inherit;
		box-shadow: 0 15px 70px #0004;
	}
	.destinations::backdrop {
		background: #09090b66;
	}
	.heading {
		position: sticky;
		top: 0;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 8px;
		background: inherit;
		z-index: 1;
	}
	.heading button {
		font-size: 24px;
	}
	.detail {
		display: flex;
		gap: 14px;
		align-items: center;
		min-height: 48px;
		overflow-wrap: anywhere;
		padding: 10px;
		border-radius: 12px;
		font-size: 14px;
	}
	@media (hover: hover) {
		.target:hover {
			box-shadow: 0 0 0 1px currentColor;
		}
	}
	@media (hover: hover) and (prefers-reduced-motion: no-preference) {
		.target {
			transition: transform 0.16s ease;
		}
		.target:hover {
			transform: translateY(-2px);
		}
	}
</style>
