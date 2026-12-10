<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import { cn } from '../../cn.ts';
	import { getPageHost, type CardData } from '../../context.ts';
	import { safeHref } from '../../safe.ts';

	let { data }: CardViewProps<CardData> = $props();
	const host = getPageHost();
	const settings = $derived(data?.settings ?? {});
</script>

{#snippet content()}
	<span
		class={cn(
			'button-label text-base-950 dark:text-base-50 line-clamp-1 inline-flex items-center justify-center px-4 text-2xl font-semibold',
			data?.color === 'transparent'
				? 'button-pill bg-accent-400 dark:bg-accent-500 hover:bg-accent-400 dark:text-base-950 rounded-2xl px-5 py-2.5 text-xl transition-colors duration-100'
				: ''
		)}
	>
		{settings.text || 'Click me'}
	</span>
{/snippet}

{#if settings.href === '#login'}
	<button
		onclick={() => host.login?.()}
		class={[
			'flex h-full w-full cursor-pointer flex-col items-center justify-center transition-colors duration-100',
			data?.color === 'transparent' ? 'hover:bg-transparent' : 'hover:bg-accent-100/20'
		]}
	>
		{@render content()}
	</button>
{:else}
	<a
		href={safeHref(settings.href || '#')}
		target="_blank"
		rel="noopener noreferrer"
		class={[
			'flex h-full w-full flex-col items-center justify-center transition-colors duration-100',
			data?.color === 'transparent' ? 'hover:bg-transparent' : 'hover:bg-accent-100/20'
		]}
	>
		{@render content()}
	</a>
{/if}
