<script lang="ts">
	import ThemeScript from './ThemeScript.svelte';

	let {
		favicon,
		title,
		image,
		description,
		accentColor,
		baseColor,
		tokens,
		url
	}: {
		favicon: string | null;
		title: string | null;
		image?: string;
		description?: string;
		accentColor?: string;
		baseColor?: string;
		tokens?: Record<string, string>;
		/** The site's one public address (custom domain, subdomain or canonical path). */
		url?: string;
	} = $props();
</script>

<ThemeScript {accentColor} {baseColor} {tokens} />

<svelte:head>
	{#if url}
		<link rel="canonical" href={url} />
		<meta property="og:url" content={url} />
	{/if}

	{#if favicon}
		<link rel="icon" href={favicon} />
	{/if}

	{#if title}
		<title>{title}</title>
		<meta property="og:title" content={title} />
		<meta name="twitter:title" content={title} />
	{/if}

	{#if image}
		<meta property="og:image" content={image} />
		<meta name="twitter:image" content={image} />
		<meta name="twitter:card" content="summary_large_image" />
	{/if}

	{#if description}
		<meta name="description" content={description} />
		<meta property="og:description" content={description} />
		<meta name="twitter:description" content={description} />
	{/if}
</svelte:head>
