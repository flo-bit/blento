<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Leaf } from '#lib/page/types.ts';
	import View from './View.svelte';

	let { leaf, card }: { leaf: Leaf; card?: Snippet<[Leaf]> } = $props();
</script>

<View items={[leaf]} kind="card" id={leaf.id} isMobile={false} options={{}} {card} />
