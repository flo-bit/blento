<script lang="ts">
	import { Modal } from '@atmo-dev/kit';
	import { getPageHost, noAction } from '../../context.ts';
	import { imageSrc, safeHref } from '../../safe.ts';
	import type { ViewProps } from '../views.ts';
	import { cameraKey, cameraOf } from './snapshot.ts';
	import MapCredits from './MapCredits.svelte';

	let { data, editing }: ViewProps = $props();
	const host = getPageHost();
	const qrOverlay = host.qr ?? noAction;
	const settings = $derived(data?.settings ?? {});
	const camera = $derived(cameraOf(settings));
	const name = $derived(String(settings.name || ''));
	const caption = $derived(String(settings.label || name));
	const link = $derived(
		safeHref(
			camera && settings.linkToGoogleMaps
				? 'https://maps.google.com/maps?q=' + encodeURIComponent(`${camera.lat},${camera.lon}`)
				: undefined
		)
	);
	// Always check the effective style, including inherited changes and the
	// editor's transient picker preview. The image is never the source of truth.
	const src = $derived(
		imageSrc(
			camera && settings.mapSnapshot?.key === cameraKey(camera)
				? settings.mapSnapshot.image
				: undefined,
			host
		)
	);
	let failed = $state<string>();
	let activated = $state(false);
	let open = $state(false);
	let trigger = $state<HTMLButtonElement>();
	function checkImage(image: HTMLImageElement) {
		// The initial HTML may have finished loading before hydration.
		if (image.complete && !image.naturalWidth) failed = image.getAttribute('src') ?? undefined;
	}
</script>

{#snippet live(interactive: boolean)}
	{#if camera}
		<svelte:boundary>
			{#key camera.watercolor}
				{#await import('./AtlasCanvas.svelte') then atlas}
					<atlas.default
						lat={Number(camera.lat)}
						lon={Number(camera.lon)}
						zoom={camera.zoom}
						watercolor={camera.watercolor}
						{interactive}
						marker={interactive}
						credits={interactive}
						captioned={!interactive && !!caption}
					/>
				{:catch}<p class="p-4 text-sm">Map unavailable</p>{/await}
			{/key}
			{#snippet failed()}<p class="p-4 text-sm">Map unavailable</p>{/snippet}
		</svelte:boundary>
	{/if}
{/snippet}

{#if camera}
	<div class="absolute inset-0 isolate">
		{#if src && src !== failed}
			{#key src}
				<img
					use:checkImage
					data-map-snapshot
					class="absolute inset-0 size-full object-cover object-center"
					{src}
					alt=""
					onerror={(event) => (failed = event.currentTarget.getAttribute('src') ?? undefined)}
				/>
			{/key}
		{:else if !open}
			<!-- Old maps and failed captures keep a non-interactive live map. -->
			<div inert class="pointer-events-none absolute inset-0">{@render live(false)}</div>
		{/if}
		<span
			aria-hidden="true"
			class={[
				'pointer-events-none absolute top-1/2 left-1/2 grid size-10 -translate-1/2 place-items-center',
				!camera.watercolor && 'from-accent-400 bg-radial via-transparent'
			]}
		>
			<span class="bg-accent-500 size-4 rounded-full ring-2 ring-white"></span>
		</span>
		{#if !editing && !link}
			<button
				type="button"
				bind:this={trigger}
				class="absolute inset-0 cursor-pointer rounded-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-4"
				aria-label="Expand map"
				onclick={() => {
					activated = true;
					open = true;
				}}
			></button>
		{/if}
	</div>
	{#if !editing && !settings.label && name}
		<span
			class="pointer-events-none absolute top-3 left-3 max-w-[calc(100%-1.5rem)] truncate rounded-full bg-white/90 px-3 py-1 text-sm font-medium text-black shadow-sm"
		>
			{name}
		</span>
	{/if}
	{#if !editing && link}
		<a
			class="absolute inset-0 z-100 rounded-[inherit] focus-visible:outline-2 focus-visible:-outline-offset-4"
			target="_blank"
			rel="noopener noreferrer"
			href={link}
			use:qrOverlay={{ context: { title: 'Google Maps' } }}
		>
			<span class="sr-only">open map</span>
		</a>
	{/if}
	<MapCredits class="z-[101]" />
	{#if activated && !link && !editing}
		<Modal
			bind:open
			title={caption || 'Map'}
			onCloseAutoFocus={(event) => {
				event.preventDefault();
				trigger?.focus({ preventScroll: true });
			}}
			class="h-[min(85dvh,48rem)] max-w-4xl overflow-hidden p-0 sm:p-0 [&>header]:absolute [&>header]:top-4 [&>header]:right-4 [&>header]:z-10 [&>header]:rounded-full [&>header]:bg-white [&>header]:text-black [&>header>div]:sr-only"
		>
			{#if open}{@render live(true)}{/if}
		</Modal>
	{/if}
{:else}
	<p class="p-4 text-sm">Map unavailable</p>
{/if}
