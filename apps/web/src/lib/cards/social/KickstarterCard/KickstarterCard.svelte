<script lang="ts">
	import { safeHttpUrl } from '@atmo-dev/kit/urls';
	import { safeEmbedSrc } from '#lib/helpers/embeds.ts';
	import type { ContentComponentProps } from '../../types';

	let { item, isEditing }: ContentComponentProps = $props();

	let isVideo = $derived(item.cardData.widgetType === 'video');
	let src = $derived(
		safeEmbedSrc(item.cardData.src, {
			hosts: ['www.kickstarter.com'],
			pathPrefix: /^\/projects\/[^/]+\/[^/]+\/widget\//
		})
	);
	let projectUrl = $derived((src ?? '').replace(/\/widget\/(card|video)\.html.*$/, ''));
</script>

{#if src}
	<iframe
		{src}
		title="Kickstarter widget"
		frameborder="0"
		scrolling="no"
		class={['absolute inset-0 h-full w-full', (!isVideo || isEditing) && 'pointer-events-none']}
	></iframe>
{/if}

{#if src && !isVideo && !isEditing}
	<a href={safeHttpUrl(projectUrl)} target="_blank" rel="noopener noreferrer">
		<div class="absolute inset-0 z-50"></div>
		<span class="sr-only">Open Kickstarter project</span>
	</a>
{/if}
