<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Icon } from '@atmo-dev/kit';
	import Info from '@sketchyicons/svelte/icons/info';
	import TriangleAlert from '@sketchyicons/svelte/icons/triangle-alert';
	import { cn } from '#lib/cn.ts';

	let {
		type = 'error',
		title,
		class: className,
		children
	}: {
		type?: 'error' | 'info';
		title?: string;
		class?: string;
		children?: Snippet;
	} = $props();
</script>

<!-- The colour class swaps the accent ramp for this element only, as Kit's own error lines do. -->
<div
	role={type === 'error' ? 'alert' : 'status'}
	class={cn(
		type === 'error' ? 'red' : 'sky',
		'text-accent-700 dark:text-accent-300 flex items-start gap-2 text-xs leading-relaxed',
		className
	)}
>
	<Icon img={type === 'error' ? TriangleAlert : Info} size={16} class="mt-0.5 shrink-0" />
	<div class="min-w-0">
		{#if title}<p class="font-medium">{title}</p>{/if}
		{@render children?.()}
	</div>
</div>
