<script lang="ts">
	import { safeLinkHref } from '@atmo-dev/kit/urls';
	import type { AtmoView } from '#lib/page/types.ts';

	let { view }: { view: AtmoView } = $props();
</script>

<nav
	aria-label="Pages"
	class={view.header
		? undefined
		: 'mx-auto flex max-w-lg flex-wrap items-center gap-x-6 gap-y-2 px-8 pt-6 @5xl/wrapper:max-w-4xl @5xl/wrapper:px-12'}
>
	<div
		class={view.header
			? 'contents'
			: 'flex flex-wrap items-center gap-x-5 gap-y-1 text-sm font-medium'}
	>
		{#each view.navigation as item, i (i)}
			<a
				href={safeLinkHref(item.href)}
				aria-current={item.current ? 'page' : undefined}
				target={item.external ? '_blank' : undefined}
				rel={item.external ? 'noopener noreferrer' : undefined}
				class={view.header
					? undefined
					: [
							'wrap-anywhere transition-colors pointer-coarse:min-h-11 pointer-coarse:content-center',
							item.current
								? 'text-accent-600 dark:text-accent-400'
								: 'text-base-600 hover:text-base-900 dark:text-base-400 dark:hover:text-base-50'
						]}
			>
				{item.label}
			</a>
		{/each}
	</div>
</nav>
