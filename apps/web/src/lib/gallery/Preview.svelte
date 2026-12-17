<script lang="ts">
	// One variant of an example: the node built as the editor stores it, drawn as published.
	import type { Entry } from './catalog.ts';
	import type { Example } from './examples.ts';
	import { savedData, variantLeaf, type Variant } from './build.ts';
	import Card from './Card.svelte';

	let {
		entry,
		example,
		variant,
		live = false
	}: { entry: Entry; example: Example; variant: Variant; live?: boolean } = $props();

	const owner = $derived(
		example.owner ?? { did: 'did:plc:aaaaaaaaaaaaaaaaaaaaaaaa', handle: 'ada.example' }
	);
	const leaf = $derived(variantLeaf(entry, example, variant, owner.did));
	// Live: nothing saved, so the view reads its own source in the browser.
	const data = $derived(leaf && !live ? savedData(leaf, example, owner.did) : {});
</script>

{#if leaf}
	{#key `${live}:${JSON.stringify(leaf.item)}`}
		<Card {leaf} {data} did={owner.did} handle={owner.handle} phone={variant.phone} {live} />
	{/key}
{:else}
	<div class="text-base-500 p-4 text-sm">Not available for this example</div>
{/if}
