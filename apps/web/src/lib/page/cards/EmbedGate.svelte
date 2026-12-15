<script lang="ts">
	import type { Snippet } from 'svelte';
	let { provider, editing, children }: { provider: string; editing?: boolean; children: Snippet } =
		$props();
	let loaded = $state(false);
</script>

{#if loaded && !editing}
	{@render children()}
{:else}
	<button
		class="flex size-full flex-col items-center justify-center gap-2 p-2 text-center"
		disabled={editing}
		onclick={() => (loaded = true)}
	>
		<strong class="text-lg">{provider}</strong>
		{#if !editing}<span class="rounded-full bg-current/10 px-4 py-2 text-sm">Load player</span>{/if}
	</button>
{/if}
