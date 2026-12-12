<script lang="ts">
	import {
		isCanonicalResourceUri,
		isCid,
		parseCanonicalResourceUri
	} from '@atcute/lexicons/syntax';
	import { Search, Upload } from '@sketchyicons/svelte';
	import { tick, untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { Button, Input, Icon } from '@atmo-dev/kit';
	const muted = 'text-base-600 dark:text-base-400';
	import type {
		StickerOption,
		StickerPickerProps,
		StickerQuery,
		StickerRendition,
		StickerSelection
	} from './types.js';

	let {
		provider,
		onselect,
		onupload,
		sources = ['saved', 'created', 'explore']
	}: StickerPickerProps = $props();
	const labels = { saved: 'Saved', created: 'Created', explore: 'Explore' };
	let chosen = $state<StickerQuery['source']>();
	let source = $derived(chosen && sources.includes(chosen) ? chosen : sources[0]);
	let search = $state('');
	let query = $derived(search.trim());
	let results = $state.raw<{ previewUrl: string; selection: StickerSelection }[]>([]);
	let loading = $state(true);
	let failed = $state(false);
	let more = $state(false);
	let grid = $state<HTMLDivElement>();
	let load: (trigger?: HTMLElement) => Promise<void>;

	function valid(image?: StickerRendition) {
		if (
			image &&
			isCid(image.cid) &&
			(image.mimeType === 'image/png' || image.mimeType === 'image/webp')
		)
			return image;
	}

	function selectOption({
		uri,
		cid,
		name,
		alt,
		sticker,
		inline
	}: StickerOption): StickerSelection | undefined {
		if (
			!isCanonicalResourceUri(uri) ||
			parseCanonicalResourceUri(uri).collection !== 'blue.moji.collection.item' ||
			!isCid(cid)
		)
			return;
		sticker = valid(sticker);
		inline = valid(inline);
		const rendition = sticker ?? inline;
		if (rendition) return { uri, cid, name, alt, sticker, inline, rendition };
	}

	$effect(() => {
		const provide = provider;
		const request = { source, query };
		results = [];
		failed = more = false;
		if (!provide || !source) return;

		const controller = new AbortController();
		const { signal } = controller;
		const seen = new SvelteSet<string>();
		let cursor: string | undefined;
		loading = true;
		load = async (trigger) => {
			if (trigger && loading) return;
			loading = true;
			try {
				const page = await provide({ ...request, cursor, signal });
				if (signal.aborted) return;
				const next = [...results];
				for (const item of page.items) {
					if (seen.has(item.uri) || !item.previewUrl) continue;
					const selection = selectOption(item);
					if (!selection) continue;
					seen.add(item.uri);
					next.push({ selection, previewUrl: item.previewUrl });
				}
				const firstNew = results.length;
				results = next;
				if (trigger && next.length > firstNew) {
					await tick();
					if (signal.aborted) return;
					if (document.activeElement === trigger) {
						(grid?.children[firstNew] as HTMLElement | undefined)?.focus();
					}
				}
				failed = false;
				more = !!page.cursor && page.cursor !== cursor;
				cursor = page.cursor;
			} catch {
				if (!signal.aborted) failed = true;
			} finally {
				if (!signal.aborted) loading = false;
			}
		};
		const timer = query ? setTimeout(load, 200) : undefined;
		if (!query) untrack(load);
		return () => {
			clearTimeout(timer);
			controller.abort();
		};
	});
</script>

<div data-slot="sticker-picker" class="flex min-w-0 flex-col gap-2 text-sm">
	{#if provider && source}
		{#if sources.length > 1}
			<div role="group" aria-label="Sticker source" class="flex gap-1">
				{#each sources as key (key)}
					<Button
						class="min-h-11 flex-1 px-1"
						variant={source === key ? 'secondary' : 'ghost'}
						aria-pressed={source === key}
						onclick={() => (chosen = key)}
					>
						{labels[key]}
					</Button>
				{/each}
			</div>
		{/if}
		<div class="flex items-center gap-2">
			<div class="relative min-w-0 flex-1">
				<Icon
					img={Search}
					size={18}
					class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 {muted}"
				/>
				<Input
					type="search"
					class="pl-10"
					placeholder="Search stickers"
					aria-label="Search stickers"
					bind:value={search}
					onkeydown={(event) => {
						if (event.key === 'Enter' && !event.isComposing) event.preventDefault();
					}}
				/>
			</div>
			{#if onupload}
				<Button
					size="icon"
					class="size-11"
					variant="secondary"
					aria-label="Upload sticker"
					title="Upload sticker"
					onclick={() => onupload?.()}
				>
					<Icon img={Upload} size={20} />
				</Button>
			{/if}
		</div>
		<div class="max-h-[min(22rem,48dvh)] overflow-y-auto overscroll-contain">
			<div bind:this={grid} class="grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-1">
				{#each results as { selection, previewUrl } (selection.uri)}
					<Button
						variant="ghost"
						class="aspect-square w-full min-w-0 p-1.5 focus-visible:-outline-offset-2"
						title={selection.name}
						aria-label={selection.alt || selection.name}
						onclick={() => onselect(selection)}
					>
						<img
							class="size-full object-contain"
							src={previewUrl}
							alt={selection.alt}
							loading="lazy"
							referrerpolicy="no-referrer"
						/>
					</Button>
				{/each}
			</div>
			<div role="status" class="text-center {muted}">
				{#if loading}<p class="py-4">Loading stickers…</p>
				{:else if failed}<p class="pt-4">Couldn’t load stickers.</p>
				{:else if !results.length && !more}<p class="py-4">
						{query ? 'No matching stickers.' : 'No stickers yet.'}
					</p>{/if}
			</div>
			{#if failed || more}
				<Button
					variant="ghost"
					class="min-h-11 w-full focus-visible:-outline-offset-2"
					aria-disabled={loading}
					onclick={(event) => load(event.currentTarget)}
				>
					{failed ? 'Retry' : 'Load more'}
				</Button>
			{/if}
		</div>
	{:else if onupload}
		<Button variant="secondary" class="min-h-11" onclick={() => onupload?.()}>
			<Icon img={Upload} size={18} />Upload sticker
		</Button>
	{:else}
		<p role="status" class="py-4 text-center {muted}">No stickers available.</p>
	{/if}
</div>
