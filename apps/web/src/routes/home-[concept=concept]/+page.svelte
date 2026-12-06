<script lang="ts">
	import { page } from '$app/state';
	import Frame from '#lib/home/Frame.svelte';
	import HomeA from '#lib/home/HomeA.svelte';
	import HomeB from '#lib/home/HomeB.svelte';
	import HomeC from '#lib/home/HomeC.svelte';

	// The three homepage concepts side by side, until one is chosen for `/`.
	const concepts = { a: HomeA, b: HomeB, c: HomeC };
	const Concept = $derived(concepts[page.params.concept as keyof typeof concepts]);
</script>

<Frame index={false}><Concept /></Frame>
