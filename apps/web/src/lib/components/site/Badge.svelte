<script lang="ts" module>
	const base =
		'inline-flex items-center justify-center whitespace-nowrap rounded-2xl text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 duration-300 active:duration-100 [&_svg]:pointer-events-none [&_svg]:shrink-0';

	const variants = {
		primary:
			'shadow-lg shadow-accent-500/5 dark:shadow-accent-500/2 inset-shadow-sm inset-shadow-accent-700/5 dark:inset-shadow-accent-500/2 border border-accent-500/15 dark:border-accent-500/15 bg-accent-200/50 dark:bg-accent-950/20 text-accent-900 dark:text-accent-400',
		secondary:
			'shadow-lg shadow-base-500/5 dark:shadow-base-500/2 inset-shadow-sm inset-shadow-base-700/2 dark:inset-shadow-base-500/2 bg-base-300/40 dark:bg-base-800/30 text-base-900 dark:text-base-50 border border-base-300/50 dark:border-base-700/30'
	};

	const sizes = {
		sm: 'px-2 text-xs py-0.5 [&_svg]:size-3 gap-1.5',
		md: 'px-3 py-1 [&_svg]:size-4 gap-2',
		lg: 'px-4 text-lg py-1.5 [&_svg]:size-5 gap-2.5'
	};
</script>

<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import { cn } from '#lib/cn.ts';

	let {
		class: className,
		variant = 'primary',
		size = 'sm',
		children,
		...rest
	}: HTMLAttributes<HTMLSpanElement> & {
		variant?: keyof typeof variants;
		size?: keyof typeof sizes;
	} = $props();
</script>

<span class={cn(base, variants[variant], sizes[size], className)} {...rest}>
	{@render children?.()}
</span>
