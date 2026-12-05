<script lang="ts" module>
	import { cn } from '#lib/cn.ts';

	const sizes = {
		xs: 'h-7 min-w-7 px-1.5 text-xs [&_svg]:size-3',
		sm: 'h-9 min-w-9 px-2.5 [&_svg]:size-3.5',
		md: 'h-10 min-w-10 px-3 [&_svg]:size-4'
	};

	/** The look of a toolbar toggle, for elements that cannot be a Toggle (menu triggers). */
	export function toggleClass(size: keyof typeof sizes = 'md') {
		return cn(
			'rounded-ui text-base-700 dark:text-base-300 hover:bg-base-200/70 dark:hover:bg-base-800/70 hover:text-base-950 dark:hover:text-base-50 inline-flex cursor-pointer items-center justify-center gap-2 text-sm font-medium transition-colors duration-(--atmo-duration)',
			'data-[state=on]:bg-accent-400/30 data-[state=on]:text-accent-950 dark:data-[state=on]:bg-accent-400/15 dark:data-[state=on]:text-accent-300',
			'focus-visible:outline-accent-700 dark:focus-visible:outline-accent-300 focus-visible:outline-2 focus-visible:outline-offset-2',
			'disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0',
			sizes[size]
		);
	}
</script>

<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';

	let {
		pressed = $bindable(false),
		size = 'md',
		class: className,
		onclick,
		children,
		...rest
	}: Omit<HTMLButtonAttributes, 'aria-pressed'> & {
		pressed?: boolean;
		size?: keyof typeof sizes;
	} = $props();
</script>

<button
	type="button"
	aria-pressed={pressed}
	data-state={pressed ? 'on' : 'off'}
	class={cn(toggleClass(size), className)}
	onclick={(event) => {
		pressed = !pressed;
		onclick?.(event);
	}}
	{...rest}
>
	{@render children?.()}
</button>
