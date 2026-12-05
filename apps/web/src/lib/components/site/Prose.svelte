<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import { cn } from '#lib/cn.ts';

	const sizes = { default: 'prose-sm', md: 'prose-base', lg: 'prose-lg' };

	let {
		children,
		class: className,
		size = 'default',
		...rest
	}: HTMLAttributes<HTMLDivElement> & { size?: keyof typeof sizes } = $props();
</script>

<div
	class={cn(
		'prose-base-color prose dark:prose-invert prose-a:no-underline prose-a:text-accent-600 dark:prose-a:text-accent-400 w-full max-w-none',
		sizes[size],
		className
	)}
	{...rest}
>
	{@render children?.()}
</div>

<style>
	div :global(pre) {
		border-radius: 1rem !important;
	}

	div :global(:not(pre) > code) {
		border-radius: 0.75rem !important;
	}
</style>
