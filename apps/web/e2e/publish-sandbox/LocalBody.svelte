<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import Body from '#lib/atmo/view/Body.svelte';
	import { imageUrl } from './repo.ts';

	// Resolve drawing CIDs only for display. The owner Story still needs the ID,
	// not a private object URL, to recognize the bundled drawing.
	let { leaf, ...props }: ComponentProps<typeof Body> = $props();
	const body = $derived(leaf.body);
	const src = $derived(body.kind === 'image' && imageUrl(body.src));
</script>

<Body {...props} leaf={src && body.kind === 'image' ? { ...leaf, body: { ...body, src } } : leaf} />
