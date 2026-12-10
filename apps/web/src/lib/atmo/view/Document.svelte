<script lang="ts">
	import { safeHttpUrl, safeLinkHref } from '@atmo-dev/kit/urls';
	import Prose from '#lib/components/site/Prose.svelte';
	import type { DocumentData } from '#lib/page/types.ts';

	let { document }: { document: DocumentData | null } = $props();

	const date = $derived(document?.publishedAt ? new Date(document.publishedAt) : undefined);
	const source = $derived(safeHttpUrl(document?.sourceUrl));
</script>

{#if !document}
	<p class="text-base-500 dark:text-base-400 text-sm">Not found.</p>
{:else}
	{#if document.back}
		<a
			href={safeLinkHref(document.back.href)}
			class="text-base-500 hover:text-base-900 dark:text-base-400 dark:hover:text-base-50 mb-6 inline-block text-sm font-medium transition-colors"
		>
			← {document.back.label}
		</a>
	{/if}
	<article>
		{#if document.coverImage}
			<img
				src={document.coverImage}
				alt=""
				class="mb-8 aspect-video w-full rounded-2xl object-cover"
			/>
		{/if}
		<h1 class="text-base-900 dark:text-base-50 mb-3 text-3xl leading-tight font-bold">
			{document.title}
		</h1>
		{#if date && !isNaN(date.getTime())}
			<time datetime={date.toISOString()} class="text-base-500 dark:text-base-400 text-sm">
				{date.toLocaleDateString('en-us', { year: 'numeric', month: 'long', day: 'numeric' })}
			</time>
		{/if}
		{#if document.html}
			<!-- Sanitised on the server (view.server.ts). -->
			<Prose size="md" class="mt-8">{@html document.html}</Prose>
		{:else}
			{#if document.description}
				<p class="text-base-700 dark:text-base-300 mt-6 text-lg leading-relaxed">
					{document.description}
				</p>
			{/if}
			{#if source}
				<a
					href={source}
					target="_blank"
					rel="noopener noreferrer"
					class="text-accent-600 dark:text-accent-400 mt-6 inline-block text-sm font-medium"
				>
					Read on original page
				</a>
			{/if}
		{/if}
	</article>
{/if}
