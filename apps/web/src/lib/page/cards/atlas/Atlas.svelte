<script lang="ts">
	import { Modal } from '@atmo-dev/kit';
	import AtlasCanvas from './AtlasCanvas.svelte';
	let {
		lat,
		lon,
		zoom,
		linked,
		editing,
		name
	}: {
		lat: number;
		lon: number;
		zoom?: number;
		linked?: boolean;
		editing?: boolean;
		name?: string;
	} = $props();
	let open = $state(false);
	let trigger = $state<HTMLButtonElement>();
</script>

<div class="absolute inset-0 isolate">
	{#if !open}<AtlasCanvas {lat} {lon} {zoom} interactive={editing} credits={false} />{/if}
	{#if name}<span
			class="pointer-events-none absolute top-3 left-3 max-w-[80%] truncate rounded-full bg-white/90 px-3 py-1 text-sm font-medium text-black shadow-sm"
		>
			{name}
		</span>{/if}
	{#if !linked && !editing}<button
			bind:this={trigger}
			class="absolute inset-0"
			aria-label="Expand map"
			onclick={() => (open = true)}
		></button>{/if}
</div>
<Modal
	bind:open
	title={name || 'Map'}
	onCloseAutoFocus={(event) => {
		event.preventDefault();
		trigger?.focus({ preventScroll: true });
	}}
	class="h-[min(85dvh,48rem)] max-w-4xl overflow-hidden p-0 sm:p-0 [&>header]:absolute [&>header]:top-4 [&>header]:right-4 [&>header]:z-10 [&>header]:rounded-full [&>header]:bg-white [&>header]:text-black [&>header>div]:sr-only"
>
	{#if open}<AtlasCanvas {lat} {lon} {zoom} interactive />{/if}
</Modal>
