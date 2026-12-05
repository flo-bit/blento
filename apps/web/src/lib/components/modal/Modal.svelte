<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Modal } from '@atmo-dev/kit';

	// Kit's dialog for the app's own forms. Rendered inside an {#if}, it opens at once; closing
	// it (Escape, the backdrop, the close button) calls `onclose`, so the parent can remove it.
	let {
		open = $bindable(true),
		title,
		description,
		onclose,
		class: className,
		children
	}: {
		open?: boolean;
		title: string;
		description?: string;
		onclose?: () => void;
		class?: string;
		children?: Snippet;
	} = $props();
</script>

<Modal
	bind:open={
		() => open,
		(next) => {
			open = next;
			if (!next) onclose?.();
		}
	}
	{title}
	{description}
	class={className}
>
	{@render children?.()}
</Modal>
