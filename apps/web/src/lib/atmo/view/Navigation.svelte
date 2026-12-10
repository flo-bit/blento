<script lang="ts">
	import { safeLinkHref } from '@atmo-dev/kit/urls';
	import Avatar from '#lib/components/site/Avatar.svelte';
	import type { AtmoView } from '#lib/page/types.ts';

	let { view, home }: { view: AtmoView; home: string } = $props();

	const name = $derived(view.title.split(' · ').pop());
</script>

<nav
	class="mx-auto flex max-w-lg flex-wrap items-center gap-x-6 gap-y-2 px-8 pt-6 @5xl/wrapper:max-w-4xl @5xl/wrapper:px-12"
>
	<a
		href={safeLinkHref(home)}
		class="text-base-900 dark:text-base-50 flex items-center gap-2 font-semibold"
	>
		<Avatar src={view.icon} class="size-7" />
		{name}
	</a>
	<div class="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm font-medium">
		{#each view.navigation as item (item.href + item.label)}
			<a
				href={safeLinkHref(item.href)}
				aria-current={item.current ? 'page' : undefined}
				target={item.external ? '_blank' : undefined}
				rel={item.external ? 'noopener noreferrer' : undefined}
				class={[
					'transition-colors',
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
