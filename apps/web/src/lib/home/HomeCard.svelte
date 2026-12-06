<script lang="ts">
	import { COLUMNS, margin, mobileMargin } from '#lib';
	import type { Item } from '#lib/types.ts';
	import type { Snippet } from 'svelte';

	// The published card shell (cards/_base/BaseCard), without the card registry behind it:
	// importing that would put every card type's code on the homepage.
	let { item, label, children }: { item: Item; label?: string; children: Snippet } = $props();

	const colors: Record<string, string> = {
		base: 'bg-base-200/50 dark:bg-base-950/50',
		accent: 'bg-accent-400 dark:bg-accent-500 accent',
		transparent: ''
	};
</script>

<div
	class="grid-card absolute motion-safe:transition-all motion-safe:duration-300"
	style={`--mx:${item.mobileX};--my:${item.mobileY};--mw:${item.mobileW};--mh:${item.mobileH};--mm:${mobileMargin}px;--dx:${item.x};--dy:${item.y};--dw:${item.w};--dh:${item.h};--dm:${margin}px;--columns:${COLUMNS}`}
>
	<div
		id={item.id}
		class={[
			'card group/card selection:bg-accent-600/50 rounded-card @container/card relative isolate z-0 h-full w-full',
			colors[item.color ?? 'base']
		]}
	>
		<div
			class={[
				'text-base-900 dark:text-base-50 rounded-card relative isolate h-full w-full overflow-hidden',
				item.color === 'accent' && 'light'
			]}
		>
			{@render children()}
			{#if label}
				<div
					class="text-base-900 dark:text-base-50 bg-base-200/50 dark:bg-base-900/50 pointer-events-none absolute top-2 left-2 z-30 max-w-[calc(100%-1rem)] rounded-xl p-1 px-2 text-base font-semibold backdrop-blur-md"
				>
					{label}
				</div>
			{/if}
		</div>
	</div>
</div>

<style>
	.grid-card {
		container-name: card;
		container-type: size;
		translate: calc((var(--mx) / var(--columns)) * 100cqw + var(--mm))
			calc((var(--my) / var(--columns)) * 100cqw + var(--mm));
		width: calc((var(--mw) / var(--columns)) * 100cqw - (var(--mm) * 2));
		height: calc((var(--mh) / var(--columns)) * 100cqw - (var(--mm) * 2));
	}

	@container grid (width >= 42rem) {
		.grid-card {
			translate: calc((var(--dx) / var(--columns)) * 100cqw + var(--dm))
				calc((var(--dy) / var(--columns)) * 100cqw + var(--dm));
			width: calc((var(--dw) / var(--columns)) * 100cqw - (var(--dm) * 2));
			height: calc((var(--dh) / var(--columns)) * 100cqw - (var(--dm) * 2));
		}
	}
</style>
