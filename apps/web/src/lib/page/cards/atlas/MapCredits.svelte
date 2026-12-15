<script lang="ts">
	// Map credits: a small OpenStreetMap notice that opens to the full list. Every map draws
	// OpenFreeMap tiles (with Natural Earth relief) in a Liberty-derived style, so both looks share it.
	let { class: className = '' }: { class?: string } = $props();
	const id = $props.id();
	let open = $state(false);
	let toggle = $state<HTMLButtonElement>();
	const link =
		'underline-offset-2 hover:underline focus-visible:underline focus-visible:outline-none';
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
	data-map-credits={open ? 'open' : 'closed'}
	class={[
		'pointer-events-auto absolute right-1.5 bottom-1.5 flex max-w-[calc(100%-0.75rem)] items-start gap-1 rounded-lg bg-white/70 py-0.5 pr-0.5 pl-1.5 text-[10px] leading-4 text-black/75 backdrop-blur-sm',
		className
	]}
	onclick={(event) => event.stopPropagation()}
	onpointerdown={(event) => event.stopPropagation()}
	onkeydown={(event) => {
		if (event.key !== 'Escape' || !open) return;
		event.stopPropagation();
		open = false;
		toggle?.focus();
	}}
>
	{#if open}
		<ul id="{id}-list" class="flex min-w-0 flex-wrap gap-x-2">
			<li>
				<a href="https://openfreemap.org/" target="_blank" rel="noopener noreferrer" class={link}>
					OpenFreeMap
				</a>
			</li>
			<li>
				<a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer" class={link}>
					© OpenMapTiles
				</a>
			</li>
			<li>
				<a
					href="https://www.openstreetmap.org/copyright"
					target="_blank"
					rel="noopener noreferrer"
					class={link}
				>
					© OpenStreetMap contributors
				</a>
			</li>
			<li>
				<a
					href="https://www.naturalearthdata.com/"
					target="_blank"
					rel="noopener noreferrer"
					class={link}
				>
					Natural Earth
				</a>
			</li>
			<li>
				<a href="/licenses/osm-liberty.md" target="_blank" rel="noopener noreferrer" class={link}>
					Liberty
				</a>
			</li>
			<li>
				<a
					href="/licenses/mapbox-open-styles.md"
					target="_blank"
					rel="noopener noreferrer"
					class={link}
				>
					Mapbox
				</a>
			</li>
		</ul>
	{:else}
		<a
			href="https://www.openstreetmap.org/copyright"
			target="_blank"
			rel="noopener noreferrer"
			class={[link, 'truncate']}
		>
			© OpenStreetMap
		</a>
	{/if}
	<button
		bind:this={toggle}
		type="button"
		aria-expanded={open}
		aria-controls={open ? `${id}-list` : undefined}
		aria-label={open ? 'Hide map credits' : 'Show all map credits'}
		class="relative grid size-4 shrink-0 cursor-pointer place-items-center rounded-full text-black/60 after:absolute after:-inset-2 hover:bg-black/10 hover:text-black focus-visible:ring-2 focus-visible:ring-black/50 focus-visible:outline-none"
		onclick={() => (open = !open)}
	>
		<svg viewBox="0 0 16 16" class="size-3" fill="currentColor" aria-hidden="true">
			{#if open}<path
					d="M4.3 3.3a.7.7 0 0 0-1 1L6.9 8l-3.6 3.7a.7.7 0 1 0 1 1L8 9l3.7 3.7a.7.7 0 0 0 1-1L9 8l3.7-3.7a.7.7 0 0 0-1-1L8 7z"
				/>{:else}<path
					d="M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1m0 1.4a5.6 5.6 0 1 1 0 11.2A5.6 5.6 0 0 1 8 2.4M8 4.3a.9.9 0 1 0 0 1.8.9.9 0 0 0 0-1.8m-.7 2.9v4.6h1.4V7.2z"
				/>{/if}
		</svg>
	</button>
</div>
