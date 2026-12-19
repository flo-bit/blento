<script lang="ts">
	// Placeholder rows or thumbnails while a picker loads.
	let {
		rows = 3,
		grid = false,
		label
	}: { rows?: number; grid?: boolean; label: string } = $props();
</script>

<div role="status" aria-label={label} class={grid ? 'grid grid-cols-3 gap-1.5' : 'grid gap-1 px-2'}>
	{#each { length: rows }, i (i)}
		{#if grid}<span
				class="bg-base-100 dark:bg-base-800 aspect-square rounded-lg motion-safe:animate-pulse"
			></span>
		{:else}<span class="flex items-center gap-3 py-1.5">
				<span
					class="bg-base-100 dark:bg-base-800 size-11 shrink-0 rounded-lg motion-safe:animate-pulse"
				></span>
				<span class="grid flex-1 gap-1.5">
					<span class="bg-base-100 dark:bg-base-800 h-3 w-3/4 rounded motion-safe:animate-pulse"
					></span>
					<span class="bg-base-100 dark:bg-base-800 h-2.5 w-1/3 rounded motion-safe:animate-pulse"
					></span>
				</span>
			</span>{/if}
	{/each}
</div>
