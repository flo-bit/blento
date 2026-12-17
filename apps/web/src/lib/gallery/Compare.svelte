<script lang="ts">
	// Every size the editor offers, by every Look the card has, at real size and labelled.
	import { looksOf, sizesOf, type Entry } from './catalog.ts';
	import type { Example } from './examples.ts';
	import { cardBox } from './measure.ts';
	import Preview from './Preview.svelte';

	let {
		entry,
		example,
		phone = false,
		color,
		live = false
	}: { entry: Entry; example: Example; phone?: boolean; color?: string; live?: boolean } = $props();
	const looks = $derived(looksOf(entry, example));
	const sizes = $derived(sizesOf(entry, phone));
</script>

{#each looks as look (look.id)}
	<section class="mb-10" data-look={look.id}>
		<h2 class="mb-3 text-sm font-medium">{look.name}</h2>
		<div class="flex flex-wrap items-start gap-6">
			{#each sizes as size (size.label)}
				{@const box = phone ? cardBox(size.mw, size.mh, true) : cardBox(size.w, size.h, false)}
				<figure class="flex flex-col gap-2" data-size={size.label}>
					<Preview {entry} {example} {live} variant={{ size, look: look.id, color, phone }} />
					<figcaption class="text-base-500 text-xs">
						{size.label} · {box.cells.w}×{box.cells.h}
					</figcaption>
				</figure>
			{/each}
		</div>
	</section>
{/each}
