<script lang="ts">
	// One card at its real size on a published page, drawn by the published renderer
	// (`GridBaseCard` and `Body`, as `atmo/view/Section.svelte` draws a grid cell).
	import type { Did, Handle } from '@atcute/lexicons';
	import GridBaseCard from '#lib/cards/_base/BaseCard/GridBaseCard.svelte';
	import Body from '#lib/atmo/view/Body.svelte';
	import { setPageHost } from '#lib/page/context.ts';
	import type { Leaf } from '#lib/page/types.ts';
	import {
		setAdditionalUserData,
		setCanEdit,
		setDidContext,
		setHandleContext
	} from '#lib/website/data/context.ts';
	import { blentoPageHost } from '#lib/website/view/pageHost.ts';
	import { liveReader } from './live.ts';
	import { cardBox } from './measure.ts';

	let {
		leaf,
		data,
		did,
		handle,
		phone,
		live
	}: {
		leaf: Leaf;
		data: Record<string, unknown>;
		did: string;
		handle: string;
		phone: boolean;
		/** Read in the browser when nothing was loaded; off: the saved data only. */
		live: boolean;
	} = $props();

	// svelte-ignore state_referenced_locally
	setAdditionalUserData(data);
	setCanEdit(() => false);
	// svelte-ignore state_referenced_locally
	setDidContext(did as Did);
	// svelte-ignore state_referenced_locally
	setHandleContext(handle as Handle);
	// svelte-ignore state_referenced_locally
	const host = blentoPageHost(did, data, () => false, handle);
	// svelte-ignore state_referenced_locally
	setPageHost({ ...host, liveSources: live ? () => liveReader(did) : undefined });

	const box = $derived(
		phone
			? cardBox(leaf.item.mobileW, leaf.item.mobileH, true)
			: cardBox(leaf.item.w, leaf.item.h, false)
	);
</script>

<!-- The card's box on the page; inside, the grid's full width, so `cqw` sizes and the 42rem
     breakpoint are the page's. -->
<div class="relative shrink-0" style:width="{box.width}px" style:height="{box.height}px">
	<div class="@container/grid absolute inset-y-0 left-0" style:width="{phone ? 374 : 832}px">
		<GridBaseCard item={leaf.item} style={leaf.style}>
			<Body {leaf} section={{ kind: 'grid' }} />
		</GridBaseCard>
	</div>
</div>
