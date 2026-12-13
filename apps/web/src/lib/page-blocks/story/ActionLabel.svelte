<script lang="ts">
	import { detectPlatform, platformsData } from '#lib/page/platforms.ts';
	import type { Leaf } from '#lib/page/types.ts';
	import { href, text } from './story.ts';
	let {
		link,
		timeline,
		children
	}: { link: Leaf; timeline: boolean; children?: import('svelte').Snippet } = $props();
	const icon = $derived.by(() => {
		if (timeline) return;
		let url: URL;
		try {
			url = new URL(href(link));
		} catch {
			return;
		}
		if (!['https:', 'http:'].includes(url.protocol)) return;
		const platform = detectPlatform(url.hostname);
		return platform ? platformsData[platform]?.path : undefined;
	});
</script>

{#if icon}<svg
		aria-hidden="true"
		viewBox="0 0 24 24"
		fill="currentColor"
		class="mr-2 inline-block size-[1.1em] align-[-.15em]"
	>
		<path d={icon} />
	</svg>{/if}{#if children}{@render children()}{:else}{text(link) ||
		href(link)}{/if}{#if timeline}<span class="ml-1" aria-hidden="true"> ↗ </span>{/if}
