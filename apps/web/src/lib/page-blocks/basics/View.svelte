<script lang="ts">
	import type { ViewProps } from '../types.ts';
	import type { Snippet } from 'svelte';
	let { kind, items, options, field }: ViewProps & { field?: Snippet<[number, string, string]> } =
		$props();
	const text = (i: number) =>
		typeof items[i]?.item.cardData.text === 'string' ? (items[i].item.cardData.text as string) : '';
</script>

{#if kind === 'divider'}
	<div
		class={[
			'flex min-h-8 items-center justify-center',
			options.accent === true && 'text-accent-600 dark:text-accent-400'
		]}
	>
		{#if options.pattern === 'stars'}<span aria-hidden="true" class="text-xl tracking-[.6em]">
				✦ ✦ ✦
			</span>
		{:else if options.pattern === 'wave'}<svg
				aria-hidden="true"
				width="108"
				height="16"
				viewBox="0 0 108 16"
				fill="none"
			>
				<path
					d="M2 8q6.5-12 13 0t13 0t13 0t13 0t13 0t13 0t13 0t13 0"
					stroke="currentColor"
					stroke-linecap="round"
					stroke-width="2.5"
				/>
			</svg>
		{:else if options.pattern === 'space'}<div class="h-12"></div>
		{:else}<hr
				class={[
					'w-full border-current opacity-30',
					options.pattern === 'dots' && 'border-t-2 border-dotted'
				]}
			/>{/if}
	</div>
{:else if text(0) || field}
	<figure
		class={[
			'@container/quote mx-auto max-w-3xl px-3 py-5',
			options.align === 'left' ? 'text-left' : 'text-center'
		]}
	>
		{#if options.mark !== false}<div
				aria-hidden="true"
				class="text-accent-500 h-11 font-serif text-8xl leading-[.9]"
			>
				“
			</div>{/if}
		<blockquote
			class={[
				'text-[clamp(1.5rem,5.5cqw,2.625rem)] leading-[1.2] font-semibold tracking-tight wrap-anywhere whitespace-pre-wrap',
				options.font === 'serif' && 'font-serif italic'
			]}
		>
			{#if field}{@render field(0, text(0), 'Write a quote…')}{:else}{text(0)}{/if}
		</blockquote>
		{#if field || text(1)}<figcaption class="mt-4 text-sm font-medium wrap-anywhere opacity-70">
				{#if field}{@render field(1, text(1), 'Add an attribution')}{:else}{text(1)}{/if}
			</figcaption>{/if}
	</figure>
{/if}
