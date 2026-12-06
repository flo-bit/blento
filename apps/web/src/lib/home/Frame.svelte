<script lang="ts">
	import type { Snippet } from 'svelte';
	import { BRAND } from '#lib/brand.ts';
	import Head from '#lib/website/view/Head.svelte';

	// What every homepage concept shares: the link preview and the legal links.
	let { children, index = true }: { children: Snippet; index?: boolean } = $props();

	const link =
		'hover:text-base-950 dark:hover:text-base-50 focus-visible:outline-accent-600 dark:focus-visible:outline-accent-400 rounded transition-colors focus-visible:outline-2 focus-visible:outline-offset-2';
</script>

<Head
	favicon={null}
	title="{BRAND.name} · {BRAND.tagline}"
	description={BRAND.description}
	image="{BRAND.url}/og-home.png"
	accentColor="pink"
	baseColor="stone"
/>
<svelte:head>
	{#if index}
		<link rel="canonical" href="{BRAND.url}/" />
	{:else}
		<meta name="robots" content="noindex" />
	{/if}
	<meta property="og:type" content="website" />
	<meta property="og:url" content="{BRAND.url}/" />
	<meta property="og:site_name" content={BRAND.name} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
</svelte:head>

<div class="flex min-h-dvh flex-col">
	{@render children()}
	<footer
		class="text-base-500 dark:text-base-400 flex flex-wrap justify-center gap-x-5 gap-y-1 px-6 pt-6 pb-8 text-xs"
	>
		<a href="/imprint" class={link}>Imprint</a>
		<a href="/privacy" class={link}>Privacy</a>
		<a href="/terms" class={link}>Terms</a>
		<a href={BRAND.source} class={link}>GitHub</a>
	</footer>
</div>
