<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { SectionLook } from '#lib/page/section-look.ts';
	import { cellStyle } from '#lib/page/safe.ts';
	let {
		look,
		editing = false,
		side = false,
		children
	}: { look?: SectionLook; editing?: boolean; side?: boolean; children: Snippet } = $props();
	const color = $derived(look?.color ?? '#f6dfbc');
	function foreground(hex: string) {
		const [r, g, b] = [1, 3, 5].map((i) => {
			const v = parseInt(hex.slice(i, i + 2), 16) / 255;
			return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
		});
		return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#161616' : '#ffffff';
	}
</script>

{#if look}
	<div
		class="section-frame"
		class:editing
		class:side
		data-width={look.width}
		data-space={look.space}
		data-surface={look.surface}
		data-corners={look.corners}
		style={cellStyle(
			look.surface === 'solid' ? { '--paper': color, '--ink': foreground(color) } : {}
		)}
	>
		{@render children()}
	</div>
{:else}
	{@render children()}
{/if}

<style>
	.section-frame {
		--frame-pad: 1.5rem;
		--frame-edge: clamp(1rem, 3cqw, 2.5rem);
		display: flow-root;
		min-width: 0;
		margin-inline: auto;
	}
	[data-width='narrow'] {
		max-width: 36rem;
	}
	.section-frame:not(.side):is([data-width='wide'], [data-width='full']) {
		width: var(--frame-width, 100cqw);
		margin-inline: calc((100% - var(--frame-width, 100cqw)) / 2);
	}
	[data-width='wide'] {
		--frame-width: min(80rem, 100cqw);
	}
	[data-width='full'] {
		--frame-edge: 0px;
	}
	[data-space='flush'] {
		--frame-pad: 0px;
	}
	[data-space='compact'] {
		--frame-pad: 0.625rem;
	}
	[data-space='airy'] {
		--frame-pad: clamp(2.5rem, 6cqw, 6rem);
	}
	.section-frame:not(.editing) > :global(div) {
		padding-block: var(--frame-pad);
		padding-inline: var(--frame-edge);
	}
	.section-frame.editing[data-width] > :global(section) {
		margin-inline: max(1rem, var(--frame-edge));
	}
	.section-frame:is([data-surface], [data-space]).editing > :global(section) {
		padding: var(--frame-pad) min(4%, 1.75rem);
	}
	.section-frame:not(.editing),
	.editing[data-surface] > :global(section) {
		background: var(--frame-bg, transparent);
		color: var(--frame-fg, inherit);
		border-radius: var(--frame-radius, 0);
	}
	[data-surface='plain'] {
		--frame-bg: var(--theme-card-bg, var(--color-base-100));
	}
	[data-surface='wash'] {
		--frame-bg: color-mix(in srgb, var(--color-accent-500) 16%, var(--theme-page-bg));
	}
	[data-surface='accent'] {
		--frame-bg: var(--theme-card-accent-bg);
		--frame-fg: var(--theme-card-accent-text);
	}
	[data-surface='gradient'] {
		--frame-bg: linear-gradient(
			130deg,
			color-mix(in srgb, var(--color-accent-500) 32%, var(--theme-page-bg)),
			var(--theme-page-bg) 85%
		);
	}
	[data-surface='solid'] {
		--frame-bg: var(--paper);
		--frame-fg: var(--ink);
	}
	[data-surface]:not([data-corners='square']):not([data-width='full']),
	[data-corners='round'] {
		--frame-radius: 1.6rem;
	}
	.section-frame:not(.editing)[data-surface]:not([data-width='full']) {
		margin-block: 1rem;
	}
	.section-frame:not(.editing)[data-surface][data-width='full'] > :global(div) {
		padding-inline: 0;
	}
</style>
