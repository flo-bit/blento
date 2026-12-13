<script lang="ts">
	import { ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import type { PageNode } from '@atmo-dev/kit/page';
	import { imageRatios, readFrame } from '#lib/page/image-frame.ts';
	import type { EditorState } from '../editor.svelte.ts';

	let { ed, node }: { ed: EditorState; node: PageNode } = $props();
	const ratios = [
		['original', 'Original', 'Original'],
		['square', 'Square', 'Square'],
		['landscape', 'Landscape', '16:9'],
		['portrait', 'Portrait', '4:5'],
		['banner', 'Banner', '3:1']
	] as const;
	const frame = $derived(readFrame(node.style));
	let natural = $state(1);
	$effect(() => {
		const image = document.querySelector<HTMLImageElement>(
			`[data-node="${CSS.escape(node.id)}"] img.object-cover`
		);
		if (!image) return;
		function measure() {
			if (image?.naturalHeight) natural = image.naturalWidth / image.naturalHeight;
		}
		measure();
		image.addEventListener('load', measure);
		return () => image.removeEventListener('load', measure);
	});
</script>

<ToggleGroup
	aria-label="Aspect ratio"
	class="grid w-full grid-cols-5 gap-0 p-1"
	bind:value={
		() => frame.ratio,
		(value) => {
			const choice = ratios.find(([id]) => id === value);
			if (choice && choice[0] !== frame.ratio)
				ed.setImageFrame(node, { ...frame, ratio: choice[0] });
		}
	}
>
	{#each ratios as [id, name, label] (id)}
		<ToggleGroupItem
			value={id}
			title={name}
			aria-label={name}
			class="flex h-12 min-w-0 flex-col gap-1 px-0 text-[.6875rem] font-medium"
		>
			<span class="grid h-4 place-items-center" aria-hidden="true">
				<span
					class={[
						'rounded-[3px] border-[1.5px] border-current',
						id === 'original' && 'border-dashed'
					]}
					style:width="{Math.min(23, 16 * (imageRatios[id] || natural))}px"
					style:aspect-ratio={imageRatios[id] || natural}
				></span>
			</span>
			{label}
		</ToggleGroupItem>
	{/each}
</ToggleGroup>
