<script lang="ts">
	import type { CardViewProps } from '@atmo-dev/kit/page';
	import type { BridgeData } from '#lib/page/bridge/cards.ts';
	import Body from './Body.svelte';

	// A bridged card type's view (`#lib/page/bridge/cards.ts`): the leaf `readNode` built, drawn
	// with the existing card components. Section.svelte draws the same `Body` directly until a type
	// has its own view (step 4c).
	let { data }: CardViewProps<BridgeData> = $props();
</script>

{#if data}
	<Body leaf={data} />
{/if}
