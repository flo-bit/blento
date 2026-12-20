<script lang="ts">
	import {
		Button,
		Input,
		Label,
		IconButton,
		Icon,
		ToggleGroup,
		ToggleGroupItem
	} from '@atmo-dev/kit';
	import { Minus, Plus } from '@sketchyicons/svelte';
	import { getContext, onDestroy, untrack } from 'svelte';
	import { cameraKey, cameraOf } from '#lib/page/cards/atlas/snapshot.ts';
	import { MapSnapshots, type MapCapture } from '../map-snapshot.svelte.ts';
	import { SettingsToggle } from '#lib/cards/_settings/index.ts';
	import {
		invalidPlace,
		placeQuery,
		pinFrom,
		type Pin,
		type Place
	} from '#lib/page/cards/atlas/location.ts';
	let {
		initial,
		save,
		cancel,
		onpreview,
		creating = false
	}: {
		initial: Record<string, unknown>;
		save: (
			value: Pin & { linkToGoogleMaps: boolean; look?: string; mapCapture?: MapCapture }
		) => void;
		cancel: () => void;
		onpreview?: (value: Record<string, unknown> | undefined, commit?: () => void) => void;
		creating?: boolean;
	} = $props();
	const id = $props.id();
	let source = $state.raw(untrack(() => pinFrom(initial)));
	let pin = $state.raw(untrack(() => source));
	const original = untrack(() => (typeof initial.look === 'string' ? initial.look : undefined));
	const start = untrack(
		() => original ?? initial.defaultLook ?? (creating ? 'watercolor' : 'standard')
	);
	const initialStyle = start === 'watercolor' ? 'watercolor' : 'standard';
	let active = $state(initialStyle);
	function choose(value: string) {
		if (value === active || (value !== 'standard' && value !== 'watercolor')) return;
		// Recreate the canvas at the current pin, not the original search result.
		if (pin) source = { ...pin };
		active = value;
	}
	let linked = $state(untrack(() => initial.linkToGoogleMaps === true));
	const value = $derived(
		pin && {
			lat: pin.lat,
			lon: pin.lon,
			zoom: pin.zoom,
			name: pin.name,
			// Returning to the starting style preserves inheritance or the original override.
			look: active === initialStyle ? original : active,
			linkToGoogleMaps: linked
		}
	);
	const initialPin = untrack(() => value);
	const before = JSON.stringify(initialPin);
	$effect(() => {
		if (onpreview) onpreview(JSON.stringify(value) === before ? undefined : value, commit);
	});
	let query = $state('');
	let applied = $state('');
	let label = $state(untrack(() => source?.name ?? ''));
	let error = $state('');
	let pending = $state(false);
	let canvas = $state<{ zoomBy: (step: number) => void }>();
	const controller = new AbortController();
	const snapshots = getContext<MapSnapshots | undefined>(MapSnapshots) ?? new MapSnapshots();
	let submission: ReturnType<MapSnapshots['prepare']> | undefined;
	let unavailable = $state(false);
	let saving = $state(false);
	onDestroy(() => {
		controller.abort();
		// An inspector may unmount while its accepted edit is rendering. A
		// dismissed creation dialog, in contrast, has no insertion target left.
		if (creating) submission?.cancel();
		else submission?.flush();
	});
	function commit() {
		const pin = value;
		if (!pin || saving) return;
		const changed = JSON.stringify(pin) !== before;
		const linkOnly =
			changed &&
			JSON.stringify({ ...pin, linkToGoogleMaps: initialPin?.linkToGoogleMaps }) === before;
		const submit = (mapCapture?: MapCapture) => {
			saving = false;
			if (JSON.stringify(value) !== JSON.stringify(pin)) return;
			if (!creating && !mapCapture && !changed) cancel();
			else save(mapCapture ? { ...pin, mapCapture } : pin);
		};
		const camera = cameraOf({ ...pin, look: active });
		if (
			linkOnly ||
			unavailable ||
			typeof WebGL2RenderingContext === 'undefined' ||
			!camera ||
			cameraKey(camera) === initial.snapshotKey
		) {
			submit();
			return;
		}
		saving = true;
		submission = snapshots.prepare(camera, submit);
	}
	function show(place: Place) {
		source = place;
		pin = place;
		label = place.label;
	}
	async function find(event: SubmitEvent) {
		event.preventDefault();
		if (pending) return;
		error = '';
		const q = placeQuery(query);
		if (!q) {
			error = invalidPlace;
			return;
		}
		pending = true;
		try {
			const response = await fetch('/api/geocoding', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ q }),
				signal: controller.signal
			});
			if (response.status === 400) error = invalidPlace;
			else if (response.status === 429) error = 'Too many searches. Please wait and try again.';
			else if (!response.ok) throw new Error();
			else {
				const { place } = await response.json();
				if (place === null) error = 'No place found. Try adding a region or country.';
				else if (pinFrom(place) && typeof place.label === 'string') {
					show(place);
					applied = query;
					if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
				} else throw new Error();
			}
		} catch {
			error = 'Place search is unavailable. Try again later.';
		} finally {
			pending = false;
		}
	}
	function move(lat: number, lon: number, zoom: number) {
		if (!pin || saving) return;
		const decimal = (n: number, previous: string) =>
			Math.abs(n - Number(previous)) < 1e-8 ? previous : n.toFixed(7);
		pin = { ...pin, lat: decimal(lat, pin.lat), lon: decimal(lon, pin.lon), zoom };
	}
</script>

<div class="grid min-w-0 gap-2.5">
	<div class="contents" inert={saving}>
		<form class="grid gap-1.5" onsubmit={find}>
			<Label class="sr-only" for={id}>City or public place</Label>
			<div class="flex gap-2">
				<Input
					{id}
					bind:value={query}
					autocomplete="off"
					maxlength={120}
					class="min-w-0 flex-1"
					disabled={pending}
					placeholder="City or place"
					oninput={() => (error = '')}
				/>
				<Button type="submit" variant="secondary" class="w-16" loading={pending} aria-label="Find">
					{#if !pending}Find{/if}
				</Button>
			</div>
			{#if error}<p role="alert" class="text-sm text-red-600 dark:text-red-400">{error}</p>{/if}
		</form>
		{#if source && pin}
			{#if label}<p class="text-sm font-medium wrap-anywhere" role="status">{label}</p>{/if}
			<ToggleGroup
				aria-label="Map style"
				class="grid w-full grid-cols-2"
				bind:value={() => active, choose}
			>
				{#each ['watercolor', 'standard'] as style (style)}
					{@const painted = style === 'watercolor'}
					<ToggleGroupItem
						value={style}
						class="flex h-9 min-w-0 items-center justify-center gap-1.5 px-1 text-xs"
					>
						<svg aria-hidden="true" viewBox="0 0 32 28" class="w-6 shrink-0 rounded">
							<rect width="32" height="28" fill={painted ? '#f5e3b8' : '#f1ede5'} />
							<path d="M0 2L14 0L9 12L0 15Z" fill={painted ? '#bcb779' : '#b6d69d'} />
							<path
								d="M-2 17Q9 11 15 18T35 17"
								fill="none"
								stroke={painted ? '#6aa7c2' : '#99cffa'}
								stroke-width={painted ? 6 : 4}
							/>
							<path
								d="M2 28L22 0M0 5L32 14M25 29L17 7"
								fill="none"
								stroke={painted ? '#bc7945' : '#fff'}
								stroke-width="2"
							/>
							{#if !painted}<path d="M0 5L32 14" stroke="#e8ae4f" stroke-width="1.5" />{/if}
						</svg>
						{painted ? 'Watercolor' : 'Standard'}
					</ToggleGroupItem>
				{/each}
			</ToggleGroup>
			<div
				role="group"
				aria-label="Map preview"
				aria-describedby="{id}-help"
				class={[
					'bg-base-200 relative isolate h-[clamp(9rem,min(36dvh,100dvh-26.5rem),20rem)] overflow-hidden rounded-xl',
					!creating && 'md:max-h-56'
				]}
				data-pin-preview={active}
			>
				<svelte:boundary onerror={() => (unavailable = true)}>
					{#key source}
						{#await import('#lib/page/cards/atlas/AtlasCanvas.svelte') then atlas}
							<atlas.default
								bind:this={canvas}
								lat={Number(source.lat)}
								lon={Number(source.lon)}
								zoom={source.zoom}
								watercolor={active === 'watercolor'}
								interactive
								onpick={move}
							/>
							<span
								aria-hidden="true"
								class="bg-accent-500 pointer-events-none absolute top-1/2 left-1/2 size-4 -translate-1/2 rounded-full shadow-md ring-2 ring-white"
							></span>
						{/await}
					{/key}
					{#snippet failed()}<p role="alert" class="p-3 text-sm text-black">
							Map preview unavailable.
						</p>{/snippet}
				</svelte:boundary>
				<div
					class="bg-base-50 dark:bg-base-900 absolute top-2 right-2 z-10 grid rounded-xl shadow-md"
				>
					<IconButton
						label="Zoom in"
						disabled={!canvas || pin.zoom === 22}
						onclick={() => canvas?.zoomBy(1)}
					>
						<Icon img={Plus} size={18} />
					</IconButton>
					<IconButton
						label="Zoom out"
						disabled={!canvas || pin.zoom === 0}
						onclick={() => canvas?.zoomBy(-1)}
					>
						<Icon img={Minus} size={18} />
					</IconButton>
				</div>
				<output aria-label="Pin position" class="sr-only">
					{Number(pin.lat).toFixed(5)}, {Number(pin.lon).toFixed(5)}<br />Zoom {pin.zoom}
				</output>
			</div>
			<p id="{id}-help" class="sr-only">Drag, tap or use arrow keys to move the pin.</p>
			<SettingsToggle label="Link to Google Maps" bind:checked={linked} />
		{/if}
	</div>
	<div class="flex justify-end gap-2">
		<Button
			variant="ghost"
			onclick={() => {
				submission?.cancel();
				controller.abort();
				cancel();
			}}
		>
			Cancel
		</Button>
		{#if value}<Button
				disabled={pending || !!error || query !== applied}
				loading={saving}
				onclick={commit}
			>
				{creating ? 'Add map' : onpreview ? 'Done' : 'Save location'}
			</Button>{/if}
	</div>
	<p class="text-base-600 dark:text-base-400 text-xs">
		Searches go to <a
			class="underline"
			href="https://nominatim.openstreetmap.org/"
			target="_blank"
			rel="noopener noreferrer"
		>
			Nominatim
		</a>. Don’t enter private addresses. ©
		<a
			class="underline"
			href="https://www.openstreetmap.org/copyright"
			target="_blank"
			rel="noopener noreferrer"
		>
			OpenStreetMap contributors
		</a>
	</p>
</div>
