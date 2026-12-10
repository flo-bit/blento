<script lang="ts" module>
	import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
	import { cn } from '../cn.ts';

	// The soft tinted button of published sites (cards, profile, blog). Editor and dialog buttons
	// use Kit's Button instead.
	const base =
		'touch-manipulation hover:cursor-pointer hover:scale-101 focus-visible:scale-101 disabled:hover:scale-100 motion-safe:focus-visible:transition-transform focus-visible:outline-2 outline-offset-2 inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-2xl active:scale-98 text-sm font-medium motion-safe:transition-all disabled:pointer-events-none disabled:opacity-60 duration-800 active:duration-100 hover:duration-300 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0';

	const variants = {
		primary:
			'shadow-lg transform-all shadow-accent-500/5 dark:shadow-accent-500/2 disabled:shadow-md active:shadow-md  inset-shadow-sm inset-shadow-accent-700/5 dark:inset-shadow-accent-500/2 focus-visible:outline-accent-500 border border-accent-500/15 dark:border-accent-500/15 hover:bg-accent-200/60 dark:hover:bg-accent-950/25 bg-accent-200/50 dark:bg-accent-950/20 text-accent-950 dark:text-accent-400',
		secondary:
			'shadow-lg transform-all shadow-base-500/5 dark:shadow-base-500/2 active:shadow-md inset-shadow-sm inset-shadow-base-700/2 dark:inset-shadow-base-500/2 focus-visible:outline-base-800 dark:focus-visible:outline-base-200 bg-base-400/30 dark:bg-base-700/30 text-base-900 dark:text-base-50 hover:bg-base-400/40 dark:hover:bg-base-700/35 border border-base-400/50 dark:border-base-700/30',
		link: 'focus-visible:outline-base-900 dark:focus-visible:outline-base-50 text-base-800 dark:text-base-200 font-semibold hover:text-accent-600 dark:hover:text-accent-400 data-[current=true]:text-accent-600 dark:data-[current=true]:text-accent-400',
		ghost:
			'focus-visible:outline-base-900 dark:focus-visible:outline-base-50 text-base-800 dark:text-base-200 font-semibold hover:text-accent-600 hover:bg-accent-400/5 data-[current=true]:bg-accent-500/5 dark:hover:text-accent-400 dark:hover:bg-accent-700/5 data-[current=true]:text-accent-600 dark:data-[current=true]:text-accent-400 dark:data-[current=true]:bg-accent-500/5'
	};

	const sizes = {
		default: 'px-3 py-1.5',
		sm: 'px-2 text-xs py-1 font-base [&_svg]:size-3 gap-1.5',
		lg: 'px-4 gap-2.5 text-lg py-2 font-semibold [&_svg]:size-5 gap-2.5',
		icon: 'p-2',
		iconSm: 'p-1.5 [&_svg]:size-3',
		iconLg: 'p-3 [&_svg]:size-5'
	};

	export type ButtonVariant = keyof typeof variants;
	export type ButtonSize = keyof typeof sizes;

	export function buttonClass(options: { variant?: ButtonVariant; size?: ButtonSize } = {}) {
		return cn(base, variants[options.variant ?? 'primary'], sizes[options.size ?? 'default']);
	}

	export type ButtonProps = HTMLButtonAttributes &
		HTMLAnchorAttributes & {
			variant?: ButtonVariant;
			size?: ButtonSize;
			ref?: HTMLElement | null;
		};
</script>

<script lang="ts">
	let {
		class: className,
		variant = 'primary',
		size = 'default',
		ref = $bindable(null),
		href = undefined,
		type = 'button',
		children,
		...rest
	}: ButtonProps = $props();
</script>

{#if href}
	<!-- eslint-disable-next-line page/safe-attributes -- a passthrough: callers pass a safe href -->
	<a bind:this={ref} class={cn(buttonClass({ variant, size }), className)} {href} {...rest}>
		{@render children?.()}
	</a>
{:else}
	<button bind:this={ref} class={cn(buttonClass({ variant, size }), className)} {type} {...rest}>
		{@render children?.()}
	</button>
{/if}
