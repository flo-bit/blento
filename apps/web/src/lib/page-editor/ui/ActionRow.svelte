<script lang="ts">
	// One choice in a picker: a label, an optional line about it and a leading picture or date.
	// Selecting it adds it. Shared by the Content picker's family, app and source browsers.
	import type { Snippet } from 'svelte';
	import { Icon } from '@atmo-dev/kit';
	import { Plus } from '@sketchyicons/svelte';
	let {
		label,
		hint,
		onclick,
		leading,
		lines = 1
	}: {
		label: string;
		hint?: string;
		onclick: () => void;
		leading?: Snippet;
		/** Lines of the label before it is clamped. */
		lines?: 1 | 2 | 3;
	} = $props();
	// The label names the row; the hint describes it, so selectors and readers get the name alone.
	const id = $props.id();
</script>

<button
	type="button"
	data-action-row
	aria-labelledby="{id}-label"
	aria-describedby={hint ? `${id}-hint` : undefined}
	class="hover:bg-base-100 dark:hover:bg-base-800 focus-visible:ring-accent-500 flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-left outline-none focus-visible:ring-2"
	{onclick}
>
	{@render leading?.()}
	<span class="grid min-w-0 flex-1">
		<span
			id="{id}-label"
			class={[
				'text-sm font-medium wrap-anywhere',
				lines === 1 ? 'truncate' : lines === 2 ? 'line-clamp-2' : 'line-clamp-3'
			]}
		>
			{label}
		</span>
		{#if hint}<span
				id="{id}-hint"
				class="text-base-600 dark:text-base-400 line-clamp-2 text-xs wrap-anywhere"
			>
				{hint}
			</span>{/if}
	</span>
	<Icon img={Plus} size={16} class="text-base-500 shrink-0" />
</button>
