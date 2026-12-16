<script lang="ts">
	import { untrack } from 'svelte';
	import { Sticker } from '@atmo-dev/kit/stickers';
	import { getPageHost } from '#lib/page/context.ts';
	import { safeSrc, imageSrc } from '#lib/page/safe.ts';
	import type { Leaf } from '#lib/page/types.ts';
	import type { Pin, PinArt } from './records.ts';
	let {
		leaf,
		ref,
		editing = false,
		tilt = false
	}: { leaf: Leaf; ref?: Pin; editing?: boolean; tilt?: boolean } = $props();
	const host = getPageHost();
	const data = $derived(leaf.item.cardData ?? {});
	const local = $derived(
		leaf.body.kind === 'image' ? leaf.body.src : imageSrc(data.image?.fullsize ?? data.image, host)
	);
	const alt = $derived(
		ref?.alt || ref?.name || (leaf.body.kind === 'image' ? leaf.body.alt : data.alt) || ''
	);
	let resolved = $state<PinArt>();
	let failed = $state(false);
	// Editing a pose or another card rebuilds the leaf objects. Only verify the
	// record again when its identity changes, or on a fresh mount (e.g. Preview).
	const identity = $derived(
		ref && `${ref.uri}:${ref.cid}:${ref.rendition.cid}:${ref.rendition.mime}`
	);
	$effect(() => {
		const pinned = identity && untrack(() => ref);
		resolved = undefined;
		failed = false;
		if (!pinned || !host.stickerUrl) return;
		let active = true;
		void host
			.stickerUrl(pinned)
			.then((art) => {
				if (active) {
					resolved = art;
					failed = !art;
				}
			})
			.catch(() => {
				if (active) failed = true;
			});
		return () => {
			active = false;
		};
	});
	const src = $derived(safeSrc(ref ? resolved?.src : local));
</script>

{#if src && !failed}
	<!-- Matte without tilt stays a plain image, so uploads (which may be animated GIFs) are
	     never coated. Pinned originals come from the CDN as still frames and keep the material
	     their creator published. -->
	<Sticker
		{src}
		{alt}
		material={ref ? resolved?.material : undefined}
		tilt={tilt && !!ref}
		class="size-full"
		onerror={() => (failed = true)}
	/>
{:else if editing && failed}<span class="text-xs opacity-70">Unavailable</span>
{:else}<span class="sr-only">{alt}</span>{/if}
