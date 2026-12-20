<script lang="ts">
	import type { Snippet } from 'svelte';

	// Decorative layout only. Keep the actual setup action and any status outside.
	let { children }: { children: Snippet } = $props();
</script>

<div
	data-card-example
	inert
	aria-hidden="true"
	class="pointer-events-none relative size-full overflow-hidden opacity-45 grayscale-75 select-none"
>
	{@render children()}
</div>
