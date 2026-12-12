<script lang="ts">
	import { getPageHost } from '#lib/page/context.ts';
	import { safeSrc, imageSrc } from '#lib/page/safe.ts';
	import type { Leaf } from '#lib/page/types.ts';
	import type { Pin } from './records.ts';
	let { leaf, ref, editing = false }: { leaf: Leaf; ref?: Pin; editing?: boolean } = $props();
	const host = getPageHost();
	const data = $derived(leaf.item.cardData ?? {});
	const local = $derived(
		leaf.body.kind === 'image' ? leaf.body.src : imageSrc(data.image?.fullsize ?? data.image, host)
	);
	const alt = $derived(
		ref?.alt || ref?.name || (leaf.body.kind === 'image' ? leaf.body.alt : data.alt) || ''
	);
	let resolved = $state<string>();
	let failed = $state(false);
	$effect(() => {
		const pinned = ref;
		resolved = undefined;
		failed = false;
		if (!pinned || !host.stickerUrl) return;
		let active = true;
		void host
			.stickerUrl(pinned)
			.then((url) => {
				if (active) {
					resolved = url;
					failed = !url;
				}
			})
			.catch(() => {
				if (active) failed = true;
			});
		return () => {
			active = false;
		};
	});
</script>

{#if (ref ? resolved : local) && !failed}
	<img
		src={safeSrc(ref ? resolved : local)}
		{alt}
		loading="lazy"
		referrerpolicy="no-referrer"
		draggable="false"
		class="size-full object-contain"
		onerror={() => (failed = true)}
	/>
{:else if editing && failed}<span class="text-xs opacity-70">Unavailable</span>
{:else}<span class="sr-only">{alt}</span>{/if}
