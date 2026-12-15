<script lang="ts">
	// Only mounted while a card has no content. A slow read can still replace the fallback.
	let {
		pending,
		loading,
		unavailable
	}: { pending: boolean; loading: string; unavailable: string } = $props();
	let showLoading = $state(false);
	let timedOut = $state(false);

	$effect(() => {
		if (!pending) return;
		showLoading = timedOut = false;
		const delay = setTimeout(() => (showLoading = true), 250);
		const deadline = setTimeout(() => (timedOut = true), 12_000);
		return () => {
			clearTimeout(delay);
			clearTimeout(deadline);
		};
	});
</script>

<div
	role="status"
	class="flex h-full w-full items-center justify-center text-center text-sm opacity-75"
>
	{#if !pending || timedOut}
		{unavailable}
	{:else if showLoading}
		{loading}
	{/if}
</div>
