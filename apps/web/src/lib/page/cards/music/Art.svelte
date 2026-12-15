<script lang="ts">
	import { safeSrc } from '../../safe.ts';

	// Cover art, or a quiet note when there is none or it fails to load.
	let { url, class: className = '' }: { url?: string; class?: string } = $props();
	const src = $derived(safeSrc(url));
	let failed = $state<string>();
</script>

<span
	class={[
		'bg-base-300 dark:bg-base-800 accent:bg-accent-700/50 relative grid shrink-0 place-items-center overflow-hidden',
		className
	]}
>
	<svg aria-hidden="true" class="size-2/5 opacity-50" fill="currentColor" viewBox="0 0 20 20">
		<path
			d="M18 3a1 1 0 00-1.196-.98l-10 2A1 1 0 006 5v9.114A4.369 4.369 0 005 14c-1.657 0-3 .895-3 2s1.343 2 3 2 3-.895 3-2V7.82l8-1.6v5.894A4.37 4.37 0 0015 12c-1.657 0-3 .895-3 2s1.343 2 3 2 3-.895 3-2V3z"
		/>
	</svg>
	{#if src && failed !== src}
		{#key src}
			<img
				{src}
				alt=""
				loading="lazy"
				draggable="false"
				class="absolute inset-0 size-full object-cover"
				onerror={() => (failed = src)}
			/>
		{/key}
	{/if}
</span>
