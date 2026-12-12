<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { SectionPhoto } from '#lib/page/section-photo.ts';
	import { getPageHost } from '#lib/page/context.ts';
	import { cellStyle, imageSrc, safeSrc } from '#lib/page/safe.ts';
	import { frameStyle, readFrame } from '#lib/page/image-frame.ts';
	let { photo, children }: { photo: SectionPhoto; children?: Snippet } = $props();
	const host = getPageHost();
	const data = $derived(photo.leaf.item.cardData);
	const src = $derived(
		photo.leaf.body.kind === 'image' ? photo.leaf.body.src : imageSrc(data?.image, host)
	);
	const crop = $derived(frameStyle(readFrame(data)));
</script>

<span data-section-photo style={cellStyle({ '--shade': photo.shade / 100 })}>
	<span class="paper">
		{#if src}<img
				class={['object-cover', crop && 'atmo-framed-image']}
				style={cellStyle(crop ?? {})}
				src={safeSrc(src)}
				alt=""
				draggable="false"
			/>{/if}
	</span>
	{#if src}{@render children?.()}{/if}
</span>

<style>
	[data-section-photo],
	.paper,
	.paper::after {
		position: absolute;
		inset: 0;
		pointer-events: none;
		border-radius: inherit;
	}
	.paper {
		z-index: -1;
		overflow: hidden;
		background: var(--backdrop);
	}
	img {
		width: 100%;
		height: 100%;
		display: block;
	}
	.paper::after {
		content: '';
		background:
			var(--frame-texture, none),
			color-mix(in srgb, var(--backdrop) calc(var(--shade) * 100%), transparent);
	}
	[data-section-photo] :global(.crop-toggle) {
		pointer-events: auto;
		top: -0.8rem;
		right: 0.25rem;
	}
	[data-section-photo]:has(:global(.reposition)) {
		z-index: 25;
	}
	[data-section-photo]:has(:global(.reposition)) .paper::after {
		opacity: 0;
	}
</style>
