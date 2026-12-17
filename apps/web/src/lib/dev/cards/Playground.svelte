<script lang="ts">
	import { page } from '$app/state';
	import { goto, replaceState } from '$app/navigation';
	import { Input, Select, ToggleGroup, ToggleGroupItem } from '@atmo-dev/kit';
	import { accentNames, baseNames, presetIds, presets } from '@atmo-dev/kit/page-theme';
	import { adoptCss } from '#lib/atmo/theme.ts';
	import { entryOf } from '#lib/gallery/catalog.ts';
	import { galleryTheme } from '#lib/gallery/build.ts';
	import Gallery from '#lib/gallery/Gallery.svelte';
	import ImageViewerProvider from '#lib/components/image-viewer/ImageViewerProvider.svelte';
	import QRModalProvider from '#lib/components/qr/QRModalProvider.svelte';
	import Compare from '#lib/gallery/Compare.svelte';
	import type { Handle } from '@atcute/lexicons';
	import { resolveHandle } from '#lib/atproto/methods.ts';
	import { readPasted } from '#lib/dev/cards/input.ts';
	import { queryOf, readState, type State } from '#lib/dev/cards/state.ts';

	const ui = $derived(readState(page.url.searchParams));
	// `reset: false`: typing in a field keeps its focus while the URL follows it.
	const set = (change: Partial<State>) =>
		goto(queryOf({ ...ui, ...change }) || '?', { replace: true, reset: false });
	// Search is typed fast: the field owns it and the URL follows without a navigation, so no
	// keystroke races a pending one.
	let query = $derived(ui.q);
	function search(value: string) {
		query = value;
		replaceState(queryOf({ ...ui, q: value }) || '?', {});
	}
	const entry = $derived(entryOf(ui.card));
	const chosen = $derived(
		entry?.examples.find((example) => example.id === ui.example) ?? entry?.examples[0]
	);
	const pasted = $derived(entry && ui.input ? readPasted(entry, ui.input) : undefined);
	// A pasted handle is resolved to its DID (the public handle resolver), once per handle.
	let resolved = $state<{ handle: string; did?: string; error?: string }>();
	$effect(() => {
		const handle = pasted?.kind === 'handle' ? pasted.handle : undefined;
		if (!handle || resolved?.handle === handle) return;
		resolved = { handle };
		resolveHandle({ handle: handle as Handle }).then(
			(did) => {
				if (resolved?.handle === handle) resolved = { handle, did };
			},
			() => {
				if (resolved?.handle === handle) resolved = { handle, error: `Could not find @${handle}.` };
			}
		);
	});
	/** What the detail shows instead of cards: an error, or a handle still resolving. */
	const notice = $derived.by(() => {
		if (pasted?.kind === 'error') return pasted.error;
		if (pasted?.kind === 'handle' && resolved?.handle === pasted.handle)
			return resolved.error ?? (resolved.did ? undefined : `Looking up @${pasted.handle}…`);
		return undefined;
	});
	const example = $derived.by(() => {
		if (!pasted) return chosen;
		if (pasted.kind === 'example') return pasted.example;
		if (pasted.kind === 'handle' && resolved?.handle === pasted.handle && resolved.did)
			return { ...pasted.example, owner: { did: resolved.did, handle: pasted.handle } };
		return undefined;
	});
	const theme = $derived(galleryTheme(ui));
	$effect(() => adoptCss(theme.css));
	const phone = $derived(ui.view === 'mobile');
	const live = $derived(!!example?.live && ui.source === 'live');
	let input = $derived(ui.input);
</script>

<svelte:head><title>{entry ? `${entry.name} · ` : ''}Cards</title></svelte:head>

<!-- What the published site mounts for cards that open an image or a QR code. -->
<ImageViewerProvider />
<QRModalProvider />
<div class="flex min-h-dvh flex-col">
	<header
		class="border-base-200 dark:border-base-800 bg-base-50/90 dark:bg-base-950/90 sticky top-0 z-50 flex flex-wrap items-center gap-2 border-b p-2 text-sm backdrop-blur"
	>
		{#if entry}
			<a
				href={`?${new URLSearchParams(queryOf({ ...ui, card: '', example: '', input: '' }).slice(1))}`}
				class="px-2 font-medium"
			>
				← Cards
			</a>
			<span class="font-semibold">{entry.name}</span>
			{#if entry.examples.length > 1}
				<Select
					aria-label="Example"
					value={chosen?.id}
					onchange={(e) => set({ example: e.currentTarget.value, input: '' })}
				>
					{#each entry.examples as option (option.id)}<option value={option.id}>
							{option.name}
						</option>{/each}
				</Select>
			{/if}
			<form
				class="contents"
				onsubmit={(e) => {
					e.preventDefault();
					set({ input: input.trim(), ...(input.trim() && { source: 'live' }) });
				}}
			>
				<Input
					aria-label="Your link, handle or AT URI"
					placeholder="Paste a link, handle or AT URI"
					class="w-64"
					bind:value={input}
				/>
			</form>
			{#if example?.live}
				<ToggleGroup
					aria-label="Data"
					size="sm"
					value={ui.source}
					onValueChange={(v) => v && set({ source: v as State['source'] })}
				>
					<ToggleGroupItem value="saved">Saved</ToggleGroupItem>
					<ToggleGroupItem value="live">Live</ToggleGroupItem>
				</ToggleGroup>
			{/if}
		{:else}
			<Input
				aria-label="Search cards"
				placeholder="Search cards"
				class="w-56"
				value={query}
				oninput={(e) => search(e.currentTarget.value)}
			/>
		{/if}
		<div class="ml-auto flex flex-wrap items-center gap-2">
			<ToggleGroup
				aria-label="Viewport"
				size="sm"
				value={ui.view}
				onValueChange={(v) => v && set({ view: v as State['view'] })}
			>
				<ToggleGroupItem value="desktop">Desktop</ToggleGroupItem>
				<ToggleGroupItem value="mobile">Mobile</ToggleGroupItem>
			</ToggleGroup>
			<ToggleGroup
				aria-label="Scheme"
				size="sm"
				value={ui.scheme}
				onValueChange={(v) => v && set({ scheme: v as State['scheme'] })}
			>
				<ToggleGroupItem value="light">Light</ToggleGroupItem>
				<ToggleGroupItem value="dark">Dark</ToggleGroupItem>
			</ToggleGroup>
			<Select
				aria-label="Theme"
				value={ui.preset}
				onchange={(e) => set({ preset: e.currentTarget.value as State['preset'] })}
			>
				{#each presetIds as id (id)}<option value={id}>{presets[id].name}</option>{/each}
			</Select>
			<Select
				aria-label="Accent"
				value={ui.accent}
				onchange={(e) => set({ accent: e.currentTarget.value })}
			>
				{#each accentNames as name (name)}<option value={name}>{name}</option>{/each}
			</Select>
			<Select
				aria-label="Base"
				value={ui.base}
				onchange={(e) => set({ base: e.currentTarget.value })}
			>
				{#each baseNames as name (name)}<option value={name}>{name}</option>{/each}
			</Select>
			{#if entry}
				<Select
					aria-label="Card color"
					value={ui.color}
					onchange={(e) => set({ color: e.currentTarget.value as State['color'] })}
				>
					<option value="default">Card default</option>
					<option value="base">Plain</option>
					<option value="accent">Accent</option>
					<option value="transparent">None</option>
				</Select>
			{/if}
		</div>
	</header>

	<main
		data-atmo-site="gallery"
		class={['min-h-0 flex-1 overflow-x-auto p-4 sm:p-8', theme.scheme]}
		style:background-color="var(--theme-page-bg)"
		style:color="var(--theme-text)"
		{...theme.attributes}
	>
		{#if entry && notice}
			<p class="mb-6 text-sm" role="status" data-notice>{notice}</p>
		{:else if entry && example}
			<p class="text-base-500 mb-6 text-xs" data-source={live ? 'live' : 'saved'}>
				{#if live}
					Live{example.owner ? ` from @${example.owner.handle}` : ''}
				{:else if example.id === 'pasted'}
					Saved: nothing is saved for a pasted address
				{:else}
					Saved example
				{/if}
			</p>
			{#key `${entry.id}:${example.id}:${example.name}:${example.owner?.did}:${live}`}
				<Compare
					{entry}
					{example}
					{phone}
					{live}
					color={ui.color === 'default' ? undefined : ui.color}
				/>
			{/key}
		{:else if !entry}
			<Gallery
				{query}
				{phone}
				href={(item) =>
					`?${new URLSearchParams(queryOf({ ...ui, q: '', card: item.id }).slice(1))}`}
			/>
		{/if}
	</main>
</div>
